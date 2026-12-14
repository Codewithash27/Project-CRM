"""Role queries and role design.

System roles (company_id empty) are shared by every business. Custom roles belong
to one business. Rules for designing roles:

- The platform admin can see and edit every role (support), always audited.
- A business user only sees system roles and their own business's custom roles,
  and only edits their own business's custom roles.
- Nobody grants a permission they do not hold (the platform admin may grant any
  business permission). Platform permissions never go on a business role.
- Nobody gives a role a wider data scope than their own.
"""

import logging
import uuid

from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.audit.service import record_audit
from app.common.exceptions import AppError, ErrorCode
from app.core.logging import log_event
from app.permissions.models import Permission, RolePermission
from app.roles.models import Role, UserRole
from app.roles.schemas import SYSTEM_ROLES, CreateRoleRequest
from app.users.models import User

logger = logging.getLogger("app.roles")

PLATFORM_PERMISSIONS = frozenset({"businesses.read", "businesses.manage"})
_SCOPE_RANK = {"own": 0, "team": 1, "all": 2}


class RoleName:
    SUPER_ADMIN = "SUPER_ADMIN"
    BUSINESS_OWNER = "BUSINESS_OWNER"
    SALESPERSON = "SALESPERSON"


def _with_permissions(stmt):
    return stmt.options(selectinload(Role.role_permissions).selectinload(RolePermission.permission))


def get_role_by_name(db: Session, name: str, company_id: uuid.UUID | None = None) -> Role | None:
    """A system role (company_id None) or one business's custom role, by exact name."""

    company_filter = Role.company_id.is_(None) if company_id is None else Role.company_id == company_id
    return db.scalar(_with_permissions(select(Role).where(Role.name == name, company_filter)))


def find_assignable_role(db: Session, name: str, company_id: uuid.UUID | None) -> Role | None:
    """The role a user of ``company_id`` may hold: their business's custom role, else a system role."""

    if company_id is not None:
        custom = get_role_by_name(db, name, company_id)
        if custom is not None:
            return custom
    return get_role_by_name(db, name)


def get_role_by_id(db: Session, role_id: uuid.UUID) -> Role | None:
    return db.scalar(_with_permissions(select(Role).where(Role.id == role_id)))


# --- actor helpers (kept local to avoid an import cycle with app.access.rbac) ---


def _is_platform(actor: User) -> bool:
    return any(link.role.name == RoleName.SUPER_ADMIN and link.role.company_id is None for link in actor.user_roles)


def _actor_keys(actor: User) -> set[str]:
    return {grant.permission.key for link in actor.user_roles for grant in link.role.role_permissions}


def _actor_scope_rank(actor: User) -> int:
    return max((_SCOPE_RANK.get(link.role.data_scope, 0) for link in actor.user_roles), default=0)


def _forbidden() -> AppError:
    return AppError(ErrorCode.FORBIDDEN, "You do not have permission to perform this action.", 403)


def _validation(field: str, code: str, message: str) -> AppError:
    return AppError(
        ErrorCode.VALIDATION_ERROR,
        message,
        422,
        details=[{"field": field, "code": code, "message": message}],
    )


def _not_found() -> AppError:
    return AppError(ErrorCode.NOT_FOUND, "Role not found.", 404)


def _can_see(actor: User, role: Role) -> bool:
    return _is_platform(actor) or role.company_id is None or role.company_id == actor.company_id


def _can_edit(actor: User, role: Role) -> bool:
    if _is_platform(actor):
        return True
    return role.company_id is not None and role.company_id == actor.company_id


def grantable_keys(db: Session, actor: User) -> set[str]:
    """Permissions this actor may put into a business role.

    The platform admin may grant anything except platform permissions. A business user may grant
    what they hold plus what the built-in Salesperson holds, so an owner can build sales roles
    without holding every lead permission themselves. Platform permissions are never grantable.
    """
    if _is_platform(actor):
        everything = set(db.scalars(select(Permission.key)).all())
        return everything - PLATFORM_PERMISSIONS
    salesperson = get_role_by_name(db, RoleName.SALESPERSON)
    base = {link.permission.key for link in salesperson.role_permissions} if salesperson else set()
    return (_actor_keys(actor) | base) - PLATFORM_PERMISSIONS


def _check_grants(db: Session, actor: User, keys: list[str], *, business_role: bool) -> None:
    if business_role:
        blocked = [key for key in keys if key in PLATFORM_PERMISSIONS]
        if blocked:
            raise _validation("permissions", "PLATFORM_PERMISSION", f"{blocked[0]} cannot be given to a business role.")
    if _is_platform(actor):
        return
    held = grantable_keys(db, actor)
    missing = [key for key in keys if key not in held]
    if missing:
        raise AppError(ErrorCode.FORBIDDEN, f"You cannot grant a permission you do not have: {missing[0]}", 403)


def _check_scope(actor: User, scope: str) -> None:
    if not _is_platform(actor) and _SCOPE_RANK[scope] > _actor_scope_rank(actor):
        raise AppError(ErrorCode.FORBIDDEN, "You cannot give a role a wider data scope than your own.", 403)


def _permissions_by_keys(db: Session, keys: list[str]) -> list[Permission]:
    rows = list(db.scalars(select(Permission).where(Permission.key.in_(keys))).all())
    found = {permission.key: permission for permission in rows}
    missing = [key for key in keys if key not in found]
    if missing:
        raise _validation("permissions", "UNKNOWN_PERMISSION", f"Unknown permission: {missing[0]}")
    return [found[key] for key in keys]


def _replace_permissions(db: Session, role: Role, keys: list[str]) -> None:
    permissions = _permissions_by_keys(db, keys)
    role.role_permissions.clear()
    db.flush()
    for permission in permissions:
        role.role_permissions.append(RolePermission(permission_id=permission.id))


# --- queries and commands ---


def list_roles(db: Session, actor: User, company_id: uuid.UUID | None = None) -> list[Role]:
    stmt = select(Role).order_by(Role.company_id.is_not(None), Role.name)
    if _is_platform(actor):
        if company_id is not None:
            stmt = stmt.where(or_(Role.company_id.is_(None), Role.company_id == company_id))
    else:
        own = Role.company_id == actor.company_id if actor.company_id is not None else Role.company_id.is_(None)
        stmt = stmt.where(or_(Role.company_id.is_(None), own))
    return list(db.scalars(_with_permissions(stmt)).all())


def create_role(
    db: Session,
    *,
    actor: User,
    payload: CreateRoleRequest,
    ip_address: str | None,
) -> Role:
    if _is_platform(actor):
        company_id = payload.company_id
        if company_id is None:
            raise _validation("company_id", "REQUIRED", "Choose the business this role belongs to.")
        from app.organization.models import Company

        if db.get(Company, company_id) is None:
            raise _validation("company_id", "UNKNOWN_COMPANY", "Choose a business.")
    else:
        if actor.company_id is None or (payload.company_id is not None and payload.company_id != actor.company_id):
            raise _forbidden()
        company_id = actor.company_id
    if payload.name in SYSTEM_ROLES:
        raise _validation("name", "RESERVED_NAME", "This name is reserved for a built-in role.")
    _check_grants(db, actor, payload.permissions, business_role=True)
    _check_scope(actor, payload.data_scope)
    if get_role_by_name(db, payload.name, company_id) is not None:
        raise AppError(ErrorCode.CONFLICT, "A role with this name already exists.", 409)

    role = Role(
        name=payload.name,
        description=payload.description or payload.name,
        company_id=company_id,
        data_scope=payload.data_scope,
    )
    db.add(role)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise AppError(ErrorCode.CONFLICT, "A role with this name already exists.", 409) from None
    _replace_permissions(db, role, payload.permissions)
    record_audit(
        db,
        action="role_created",
        actor_id=actor.id,
        target_type="role",
        target_id=role.id,
        context={
            "name": role.name,
            "company_id": str(company_id),
            "data_scope": role.data_scope,
            "permissions": payload.permissions,
        },
        ip_address=ip_address,
    )
    db.commit()
    created = get_role_by_id(db, role.id)
    assert created is not None
    log_event(logger, "role_created", actor_id=str(actor.id), role=role.name)
    return created


def update_role_permissions(
    db: Session,
    *,
    actor: User,
    role_id: uuid.UUID,
    permission_keys: list[str],
    data_scope: str | None = None,
    ip_address: str | None,
) -> Role:
    role = get_role_by_id(db, role_id)
    if role is None or not _can_see(actor, role):
        raise _not_found()
    if not _can_edit(actor, role):
        raise AppError(ErrorCode.FORBIDDEN, "Built-in roles can only be changed by the platform admin.", 403)
    if role.name == RoleName.SUPER_ADMIN and role.company_id is None and "roles.update" not in permission_keys:
        raise _validation(
            "permissions",
            "REQUIRED",
            "Super Admin must keep roles.update so the permission map can still be edited.",
        )
    _check_grants(db, actor, permission_keys, business_role=role.company_id is not None)
    if data_scope is not None:
        _check_scope(actor, data_scope)
        role.data_scope = data_scope
    _replace_permissions(db, role, permission_keys)
    record_audit(
        db,
        action="role_permissions_updated",
        actor_id=actor.id,
        target_type="role",
        target_id=role.id,
        context={
            "name": role.name,
            "company_id": None if role.company_id is None else str(role.company_id),
            "data_scope": role.data_scope,
            "permissions": permission_keys,
        },
        ip_address=ip_address,
    )
    db.commit()
    updated = get_role_by_id(db, role.id)
    assert updated is not None
    log_event(logger, "role_permissions_updated", actor_id=str(actor.id), role=role.name)
    return updated


def delete_role(
    db: Session,
    *,
    actor: User,
    role_id: uuid.UUID,
    ip_address: str | None,
):
    role = get_role_by_id(db, role_id)
    if role is None or not _can_see(actor, role):
        raise _not_found()
    if role.company_id is None and role.name in SYSTEM_ROLES:
        raise AppError(ErrorCode.FORBIDDEN, "System roles cannot be deleted.", 403)
    if not _can_edit(actor, role):
        raise _forbidden()
    in_use = db.scalar(select(UserRole.user_id).where(UserRole.role_id == role.id).limit(1)) is not None
    if in_use:
        raise AppError(
            ErrorCode.CONFLICT,
            "This role is assigned to one or more users. Change those users first.",
            409,
        )
    from app.roles.schemas import to_role_public

    public = to_role_public(role)
    record_audit(
        db,
        action="role_deleted",
        actor_id=actor.id,
        target_type="role",
        target_id=role.id,
        context={"name": role.name, "company_id": None if role.company_id is None else str(role.company_id)},
        ip_address=ip_address,
    )
    db.delete(role)
    db.commit()
    log_event(logger, "role_deleted", actor_id=str(actor.id), role=public.name)
    return public
