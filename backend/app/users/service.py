"""Access-management use cases. These never trust a caller-supplied role for self-service."""

import logging
import re
import uuid
from datetime import UTC, datetime

from email_validator import EmailNotValidError, validate_email
from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.access.rbac import has_permission, is_platform_role, users_with_permission
from app.access.rbac import is_platform_admin as _is_platform_admin
from app.audit.service import record_audit
from app.auth.tokens import revoke_all_refresh_tokens
from app.common.exceptions import AppError, ErrorCode
from app.core.logging import log_event
from app.core.password_policy import password_rule_failures
from app.core.security import hash_password
from app.organization.models import ACTIVE, Company, Project, ProjectMember, Team
from app.permissions.service import get_permission_keys
from app.roles.models import Role, UserRole
from app.roles.service import RoleName, find_assignable_role, get_role_by_name
from app.users.models import User
from app.users.schemas import CreateUserRequest, UpdateManagedUserRequest

logger = logging.getLogger("app.users")
_ROLE_NAME = re.compile(r"^[A-Z][A-Z0-9_]{1,49}$")


def list_users(
    db: Session,
    *,
    limit: int,
    offset: int,
    company_id: uuid.UUID | None = None,
    company_scoped: bool = False,
) -> tuple[list[User], int]:
    """List accounts. company_scoped limits the result to one company.

    A scoped caller with no company sees no accounts. Platform administrators
    keep the unscoped list.
    """

    if company_scoped and company_id is None:
        return [], 0
    filters = [User.company_id == company_id] if company_scoped else []
    total = int(db.scalar(select(func.count()).select_from(User).where(*filters)) or 0)
    stmt = select(User).where(*filters).order_by(User.full_name, User.email).limit(limit).offset(offset)
    return list(db.scalars(stmt).all()), total


def company_names_for_users(db: Session, users: list[User]) -> dict[uuid.UUID, str]:
    ids = {user.company_id for user in users if user.company_id is not None}
    if not ids:
        return {}
    rows = db.scalars(select(Company).where(Company.id.in_(ids))).all()
    return {company.id: company.name for company in rows}


def list_active_companies(db: Session) -> list[Company]:
    return list(db.scalars(select(Company).where(Company.status == ACTIVE).order_by(Company.name)).all())


def is_platform_admin(user: User) -> bool:
    return _is_platform_admin(user)


def _active_admin_count(db: Session) -> int:
    stmt = (
        select(func.count(User.id))
        .join(UserRole, UserRole.user_id == User.id)
        .join(Role, Role.id == UserRole.role_id)
        .where(Role.name == RoleName.SUPER_ADMIN, Role.company_id.is_(None), User.is_active.is_(True))
    )
    return int(db.scalar(stmt) or 0)


def _is_active_admin(user: User) -> bool:
    return user.is_active and _is_platform_admin(user)


def _reject_self(actor: User, target: User) -> None:
    if actor.id == target.id:
        raise AppError(
            ErrorCode.CANNOT_MODIFY_OWN_ACCESS,
            "You cannot change your own access.",
            403,
        )


def _runs_business(user: User) -> bool:
    """A Business Owner (or a custom role that runs the team), not the platform admin."""
    return user.company_id is not None and has_permission(user, "team.manage") and not _is_platform_admin(user)


def _other_owners(db: Session, target: User) -> list[User]:
    return [
        user
        for user in users_with_permission(db, "team.manage", target.company_id)
        if user.id != target.id and not _is_platform_admin(user)
    ]


def _guard_last_owner(db: Session, target: User) -> None:
    """A business always keeps at least one active owner."""
    if target.is_active and _runs_business(target) and not _other_owners(db, target):
        raise AppError(
            ErrorCode.LAST_OWNER,
            "This is the only owner of this business. Make someone else the owner first, then try again.",
            409,
        )


def change_user_role(
    db: Session,
    *,
    actor: User,
    target_id: uuid.UUID,
    role_name: str,
    ip_address: str | None,
) -> User:
    normalized = role_name.strip().upper()
    if _ROLE_NAME.fullmatch(normalized) is None:
        raise AppError(
            ErrorCode.VALIDATION_ERROR,
            "Unknown role.",
            422,
            details=[{"field": "role", "code": "UNKNOWN_ROLE", "message": "Unknown role."}],
        )
    target = db.get(User, target_id)
    if target is None:
        raise AppError(ErrorCode.NOT_FOUND, "User not found.", 404)
    _reject_self(actor, target)
    role = find_assignable_role(db, normalized, target.company_id)
    if role is None:
        raise AppError(
            ErrorCode.VALIDATION_ERROR,
            "Unknown role.",
            422,
            details=[{"field": "role", "code": "UNKNOWN_ROLE", "message": "Unknown role."}],
        )
    if _platform_only_role(role) and not _is_platform_admin(actor):
        raise AppError(
            ErrorCode.FORBIDDEN,
            "You do not have permission to perform this action.",
            403,
        )
    if _is_active_admin(target) and not is_platform_role(role) and _active_admin_count(db) <= 1:
        raise AppError(
            ErrorCode.LAST_ADMIN,
            "The last active administrator cannot be changed.",
            409,
        )
    if not any(grant.permission.key == "team.manage" for grant in role.role_permissions):
        _guard_last_owner(db, target)
    previous = sorted(link.role.name for link in target.user_roles)
    now = datetime.now(UTC)
    db.execute(delete(UserRole).where(UserRole.user_id == target.id))
    db.add(UserRole(user_id=target.id, role_id=role.id, created_at=now))
    target.updated_at = now
    record_audit(
        db,
        action="role_changed",
        actor_id=actor.id,
        target_type="user",
        target_id=target.id,
        context={"from": previous, "to": [role.name]},
        ip_address=ip_address,
    )
    db.commit()
    db.expire(target, ["user_roles"])
    log_event(logger, "role_changed", actor_id=str(actor.id), target_id=str(target.id), role=role.name)
    return target


def set_user_active(
    db: Session,
    *,
    actor: User,
    target_id: uuid.UUID,
    is_active: bool,
    ip_address: str | None,
) -> User:
    target = db.get(User, target_id)
    if target is None:
        raise AppError(ErrorCode.NOT_FOUND, "User not found.", 404)
    _reject_self(actor, target)
    if (
        not is_active
        and _is_active_admin(target)
        and _active_admin_count(db) <= 1
    ):
        raise AppError(
            ErrorCode.LAST_ADMIN,
            "The last active administrator cannot be changed.",
            409,
        )
    if not is_active:
        _guard_last_owner(db, target)
    now = datetime.now(UTC)
    target.is_active = is_active
    target.updated_at = now
    if not is_active:
        target.session_version += 1
        revoke_all_refresh_tokens(db, target.id, now)
    action = "user_activated" if is_active else "user_deactivated"
    record_audit(
        db,
        action=action,
        actor_id=actor.id,
        target_type="user",
        target_id=target.id,
        context={"is_active": is_active},
        ip_address=ip_address,
    )
    db.commit()
    log_event(logger, action, actor_id=str(actor.id), target_id=str(target.id))
    return target


def create_initial_admin(
    db: Session,
    *,
    email: str,
    full_name: str,
    password: str,
    preferred_language: str,
) -> User:
    cleaned_name = " ".join(full_name.split())
    if len(cleaned_name) < 2:
        raise AppError(ErrorCode.VALIDATION_ERROR, "Full name must be at least 2 characters.", 422)
    try:
        normalized_email = validate_email(email, check_deliverability=False).normalized.lower()
    except EmailNotValidError:
        raise AppError(ErrorCode.VALIDATION_ERROR, "Enter a valid email address.", 422) from None
    failures = password_rule_failures(password)
    if failures:
        raise AppError(ErrorCode.VALIDATION_ERROR, failures[0].message, 422)
    if _active_admin_count(db) > 0:
        raise AppError(
            ErrorCode.CONFLICT,
            "An administrator already exists. Manage roles from the admin access screen.",
            409,
        )
    admin_role = get_role_by_name(db, RoleName.SUPER_ADMIN)
    if admin_role is None:
        raise AppError(ErrorCode.INTERNAL_ERROR, "Administrator role is not configured.", 500)
    if db.scalar(select(User).where(User.email == normalized_email)) is not None:
        raise AppError(ErrorCode.EMAIL_ALREADY_EXISTS, "An account with this email already exists.", 409)
    now = datetime.now(UTC)
    user = User(
        email=normalized_email,
        password_hash=hash_password(password),
        full_name=cleaned_name,
        preferred_language=preferred_language,
        is_active=True,
        email_verified=True,
        session_version=1,
        created_at=now,
        updated_at=now,
    )
    user.user_roles.append(UserRole(role=admin_role, created_at=now))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AppError(
            ErrorCode.EMAIL_ALREADY_EXISTS,
            "An account with this email already exists.",
            409,
        ) from None
    log_event(logger, "initial_admin_created", user_id=str(user.id))
    return user


def _validation(field: str, code: str, message: str) -> AppError:
    return AppError(
        ErrorCode.VALIDATION_ERROR,
        message,
        422,
        details=[{"field": field, "code": code, "message": message}],
    )


def _password_error(password: str) -> None:
    failures = password_rule_failures(password)
    if not failures:
        return
    raise AppError(
        ErrorCode.VALIDATION_ERROR,
        "Password does not meet the password policy.",
        422,
        details=[
            {"field": "password", "code": failure.code, "message": failure.message} for failure in failures
        ],
    )


def _platform_only_role(role: Role) -> bool:
    """Super Admin and Business Owner are given only by the platform admin (decision 1)."""
    return is_platform_role(role) or (role.company_id is None and role.name == RoleName.BUSINESS_OWNER)


def _role_or_error(db: Session, role_name: str, company_id: uuid.UUID | None) -> Role:
    """A built-in role, or a custom role of the user's own business."""
    normalized = role_name.strip().upper()
    if _ROLE_NAME.fullmatch(normalized) is None:
        raise _validation("role", "UNKNOWN_ROLE", "Unknown role.")
    role = find_assignable_role(db, normalized, company_id)
    if role is None:
        raise _validation("role", "UNKNOWN_ROLE", "Unknown role.")
    return role


def _load_company(db: Session, company_id: uuid.UUID) -> Company:
    company = db.get(Company, company_id)
    if company is None:
        raise _validation("company_id", "UNKNOWN_COMPANY", "Company not found.")
    if company.status != "active":
        raise _validation("company_id", "INACTIVE_COMPANY", "Company is not active.")
    return company


def _load_team(db: Session, team_id: uuid.UUID, company_id: uuid.UUID | None) -> Team:
    team = db.get(Team, team_id)
    if team is None:
        raise _validation("team_id", "UNKNOWN_TEAM", "Team not found.")
    if team.status != "active":
        raise _validation("team_id", "INACTIVE_TEAM", "Team is not active.")
    if company_id is not None and team.company_id != company_id:
        raise _validation("team_id", "TEAM_COMPANY_MISMATCH", "Team does not belong to this company.")
    return team


def _assert_manager(
    db: Session,
    manager_id: uuid.UUID,
    company_id: uuid.UUID | None,
    target_id: uuid.UUID | None,
) -> None:
    if target_id is not None and manager_id == target_id:
        raise _validation("manager_id", "INVALID_MANAGER", "A user cannot be their own manager.")
    manager = db.get(User, manager_id)
    if manager is None:
        raise _validation("manager_id", "UNKNOWN_MANAGER", "Manager not found.")
    if manager.company_id != company_id:
        raise _validation("manager_id", "MANAGER_COMPANY_MISMATCH", "Manager must belong to the same company.")


def _company_for_create(
    db: Session,
    actor: User,
    company_id: uuid.UUID | None,
    team_id: uuid.UUID | None,
) -> uuid.UUID | None:
    if not is_platform_admin(actor):
        if actor.company_id is None:
            raise AppError(ErrorCode.FORBIDDEN, "You do not have permission to perform this action.", 403)
        if company_id is not None and company_id != actor.company_id:
            raise AppError(ErrorCode.FORBIDDEN, "You do not have permission to perform this action.", 403)
        company_id = actor.company_id
    if team_id is not None:
        team = _load_team(db, team_id, company_id)
        if company_id is None:
            company_id = team.company_id
        _load_company(db, company_id)
        return company_id
    if company_id is not None:
        _load_company(db, company_id)
    return company_id


def _visible_to_actor(actor: User, target: User) -> bool:
    if is_platform_admin(actor):
        return True
    if actor.company_id is None or target.company_id != actor.company_id:
        return False
    return not _is_platform_admin(target)


def _managed_user(db: Session, actor: User, target_id: uuid.UUID) -> User:
    target = db.get(User, target_id)
    if target is None or not _visible_to_actor(actor, target):
        raise AppError(ErrorCode.NOT_FOUND, "User not found.", 404)
    return target


def create_managed_user(
    db: Session,
    *,
    actor: User,
    payload: CreateUserRequest,
    ip_address: str | None,
) -> User:
    _password_error(payload.password)
    company_id = _company_for_create(db, actor, payload.company_id, payload.team_id)
    role = _role_or_error(db, payload.role, company_id)
    if _platform_only_role(role) and not is_platform_admin(actor):
        raise AppError(ErrorCode.FORBIDDEN, "You do not have permission to perform this action.", 403)
    if payload.manager_id is not None:
        _assert_manager(db, payload.manager_id, company_id, None)
    if db.scalar(select(User).where(User.email == payload.email)) is not None:
        raise AppError(ErrorCode.EMAIL_ALREADY_EXISTS, "An account with this email already exists.", 409)
    now = datetime.now(UTC)
    user = User(
        email=payload.email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name,
        preferred_language=payload.preferred_language,
        is_active=payload.is_active,
        email_verified=False,
        session_version=1,
        company_id=company_id,
        team_id=payload.team_id,
        manager_id=payload.manager_id,
        mobile=payload.mobile,
        created_at=now,
        updated_at=now,
    )
    user.user_roles.append(UserRole(role=role, created_at=now))
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise AppError(
            ErrorCode.EMAIL_ALREADY_EXISTS,
            "An account with this email already exists.",
            409,
        ) from None
    record_audit(
        db,
        action="user_created",
        actor_id=actor.id,
        target_type="user",
        target_id=user.id,
        context={
            "role": role.name,
            "company_id": None if company_id is None else str(company_id),
            "team_id": None if payload.team_id is None else str(payload.team_id),
            "manager_id": None if payload.manager_id is None else str(payload.manager_id),
            "mobile": payload.mobile,
            "is_active": payload.is_active,
        },
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(user)
    log_event(logger, "user_created", actor_id=str(actor.id), target_id=str(user.id), role=role.name)
    return user


def _apply_company_change(
    db: Session,
    target: User,
    company_id: uuid.UUID | None,
    fields: set[str],
    changed: dict[str, object],
) -> uuid.UUID | None:
    """Move a user to another business, or to no business. Leads stay where they are."""

    if company_id is not None:
        _load_company(db, company_id)
    target.company_id = company_id
    changed["company_id"] = None if company_id is None else str(company_id)
    if "team_id" not in fields:
        target.team_id = None
        changed["team_id"] = None
    if "manager_id" not in fields:
        target.manager_id = None
        changed["manager_id"] = None
    report_filter = [User.manager_id == target.id, User.id != target.id]
    if company_id is None:
        db.execute(update(User).where(*report_filter).values(manager_id=None))
    else:
        db.execute(
            update(User)
            .where(*report_filter, or_(User.company_id.is_(None), User.company_id != company_id))
            .values(manager_id=None)
        )
    team_clear = update(Team).where(Team.manager_id == target.id)
    if company_id is not None:
        team_clear = team_clear.where(Team.company_id != company_id)
    db.execute(team_clear.values(manager_id=None))
    if company_id is None:
        db.execute(delete(ProjectMember).where(ProjectMember.user_id == target.id))
    else:
        stale_projects = select(Project.id).where(Project.company_id != company_id)
        db.execute(
            delete(ProjectMember).where(
                ProjectMember.user_id == target.id,
                ProjectMember.project_id.in_(stale_projects),
            )
        )
    return company_id


def update_managed_user(
    db: Session,
    *,
    actor: User,
    target_id: uuid.UUID,
    payload: UpdateManagedUserRequest,
    ip_address: str | None,
) -> User:
    fields = payload.model_fields_set
    if not fields:
        raise _validation("request", "REQUIRED", "Provide at least one field to update.")
    if "full_name" in fields and not payload.full_name:
        raise _validation("full_name", "REQUIRED", "Full name is required.")
    if "email" in fields and not payload.email:
        raise _validation("email", "REQUIRED", "Email is required.")
    if "role" in fields and not payload.role:
        raise _validation("role", "REQUIRED", "Role is required.")
    if "is_active" in fields and payload.is_active is None:
        raise _validation("is_active", "REQUIRED", "Status is required.")
    target = _managed_user(db, actor, target_id)
    _reject_self(actor, target)

    new_role: Role | None = None
    if "role" in fields:
        if "roles.assign" not in get_permission_keys(db, actor.id):
            raise AppError(ErrorCode.FORBIDDEN, "You do not have permission to perform this action.", 403)
        role_company = payload.company_id if "company_id" in fields else target.company_id
        new_role = _role_or_error(db, payload.role or "", role_company)
        if _platform_only_role(new_role) and not is_platform_admin(actor):
            raise AppError(ErrorCode.FORBIDDEN, "You do not have permission to perform this action.", 403)

    removes_last_admin = False
    if _is_active_admin(target) and _active_admin_count(db) <= 1:
        if new_role is not None and not is_platform_role(new_role):
            removes_last_admin = True
        if "is_active" in fields and payload.is_active is False:
            removes_last_admin = True
    if removes_last_admin:
        raise AppError(ErrorCode.LAST_ADMIN, "The last active administrator cannot be changed.", 409)

    now = datetime.now(UTC)
    company_id = target.company_id
    changed: dict[str, object] = {}
    if "full_name" in fields and payload.full_name and payload.full_name != target.full_name:
        target.full_name = payload.full_name
        changed["full_name"] = payload.full_name
    if "email" in fields and payload.email and payload.email != target.email:
        taken = db.scalar(select(User.id).where(User.email == payload.email, User.id != target.id))
        if taken is not None:
            raise AppError(ErrorCode.EMAIL_ALREADY_EXISTS, "An account with this email already exists.", 409)
        target.email = payload.email
        changed["email"] = payload.email
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            raise AppError(
                ErrorCode.EMAIL_ALREADY_EXISTS,
                "An account with this email already exists.",
                409,
            ) from None
    if "password" in fields and payload.password:
        _password_error(payload.password)
        target.password_hash = hash_password(payload.password)
        target.session_version += 1
        revoke_all_refresh_tokens(db, target.id, now)
        changed["password"] = True
    if "company_id" in fields and payload.company_id != target.company_id:
        if not is_platform_admin(actor):
            raise AppError(ErrorCode.FORBIDDEN, "You do not have permission to perform this action.", 403)
        company_id = _apply_company_change(db, target, payload.company_id, fields, changed)
    if "team_id" in fields:
        if payload.team_id is None:
            target.team_id = None
        else:
            team = _load_team(db, payload.team_id, company_id)
            if company_id is None:
                if not is_platform_admin(actor) and team.company_id != actor.company_id:
                    raise AppError(
                        ErrorCode.FORBIDDEN,
                        "You do not have permission to perform this action.",
                        403,
                    )
                _load_company(db, team.company_id)
                target.company_id = team.company_id
                company_id = team.company_id
            target.team_id = team.id
        changed["team_id"] = None if target.team_id is None else str(target.team_id)
    if "manager_id" in fields:
        if payload.manager_id is not None:
            _assert_manager(db, payload.manager_id, company_id, target.id)
        target.manager_id = payload.manager_id
        changed["manager_id"] = None if target.manager_id is None else str(target.manager_id)
    if "mobile" in fields and payload.mobile != target.mobile:
        target.mobile = payload.mobile
        changed["mobile"] = payload.mobile
    if new_role is not None:
        db.execute(delete(UserRole).where(UserRole.user_id == target.id))
        db.add(UserRole(user_id=target.id, role_id=new_role.id, created_at=now))
        changed["role"] = new_role.name
    if "is_active" in fields and payload.is_active is not None:
        if payload.is_active is False and target.is_active:
            target.session_version += 1
            revoke_all_refresh_tokens(db, target.id, now)
        target.is_active = payload.is_active
        changed["is_active"] = payload.is_active
    target.updated_at = now
    record_audit(
        db,
        action="user_updated",
        actor_id=actor.id,
        target_type="user",
        target_id=target.id,
        context=changed,
        ip_address=ip_address,
    )
    db.commit()
    db.expire(target, ["user_roles"])
    log_event(logger, "user_updated", actor_id=str(actor.id), target_id=str(target.id))
    return target


def deactivate_managed_user(
    db: Session,
    *,
    actor: User,
    target_id: uuid.UUID,
    ip_address: str | None,
) -> User:
    target = _managed_user(db, actor, target_id)
    return set_user_active(
        db,
        actor=actor,
        target_id=target.id,
        is_active=False,
        ip_address=ip_address,
    )


def _lead_heir(db: Session, actor: User, target: User) -> uuid.UUID:
    """Who keeps a deleted person's leads: someone in the same business, never the platform admin."""
    if target.company_id is None or (actor.company_id == target.company_id and not _is_platform_admin(actor)):
        return actor.id
    managers = _other_owners(db, target)
    return managers[0].id if managers else actor.id


def _hand_over_projects(db: Session, target: User, heir_id: uuid.UUID, now: datetime) -> None:
    """A departing owner's projects go to the owner who takes over, so no project is left unmanaged."""
    project_ids = set(db.scalars(select(ProjectMember.project_id).where(ProjectMember.user_id == target.id)).all())
    held = set(db.scalars(select(ProjectMember.project_id).where(ProjectMember.user_id == heir_id)).all())
    for project_id in project_ids - held:
        db.add(ProjectMember(project_id=project_id, user_id=heir_id, assigned_by_id=None, created_at=now))
    db.flush()


def delete_managed_user(
    db: Session,
    *,
    actor: User,
    target_id: uuid.UUID,
    ip_address: str | None,
) -> User:
    """Remove the account so it disappears from the user list.

    Leads they own stay inside their business: they go to the person deleting them when that person
    runs the same business, otherwise to the business's team manager (Business Owner). From there the
    next project assignment hands them on to a salesperson. The account row is not kept.
    """

    from app.leads.models import Lead

    target = _managed_user(db, actor, target_id)
    _reject_self(actor, target)
    if _is_active_admin(target) and _active_admin_count(db) <= 1:
        raise AppError(
            ErrorCode.LAST_ADMIN,
            "The last active administrator cannot be changed.",
            409,
        )
    _guard_last_owner(db, target)
    now = datetime.now(UTC)
    heir = _lead_heir(db, actor, target)
    if _runs_business(target):
        _hand_over_projects(db, target, _other_owners(db, target)[0].id, now)
    db.execute(
        update(Lead)
        .where(Lead.owner_id == target.id)
        .values(owner_id=heir, updated_at=now)
    )
    db.execute(
        update(Lead)
        .where(Lead.created_by_id == target.id)
        .values(created_by_id=actor.id, updated_at=now)
    )
    db.execute(update(User).where(User.manager_id == target.id).values(manager_id=None))
    revoke_all_refresh_tokens(db, target.id, now)
    record_audit(
        db,
        action="user_deleted",
        actor_id=actor.id,
        target_type="user",
        target_id=target.id,
        context={"email": target.email, "full_name": target.full_name},
        ip_address=ip_address,
    )
    db.delete(target)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise AppError(
            ErrorCode.CONFLICT,
            "This user could not be deleted because other records still use the account.",
            409,
        ) from exc
    log_event(logger, "user_deleted", actor_id=str(actor.id), target_id=str(target_id))
    return target
