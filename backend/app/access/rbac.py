"""Permission, data-scope and platform checks used by every module.

Access is decided by permission keys, never by role names. The one exception is
the platform boundary (the CRM seller vs a customer business), which lives here
in ``is_platform_admin`` / ``is_platform_role`` and nowhere else.
"""

import uuid
from typing import Literal

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.common.exceptions import AppError, ErrorCode
from app.permissions.models import Permission, RolePermission
from app.roles.models import Role, UserRole
from app.users.models import User

PLATFORM_ROLE = "SUPER_ADMIN"
SYSTEM_ROLE_NAMES = frozenset({"SUPER_ADMIN", "BUSINESS_OWNER", "SALESPERSON"})

DataScope = Literal["all", "team", "own"]
_SCOPE_RANK: dict[str, int] = {"own": 0, "team": 1, "all": 2}


def is_platform_role(role: Role) -> bool:
    """The Super Admin system role. Only it may ever carry platform powers."""

    return role.name == PLATFORM_ROLE and role.company_id is None


def is_platform_admin(user: User) -> bool:
    """The CRM seller: holds the Super Admin system role."""

    return any(is_platform_role(link.role) for link in user.user_roles)


def permission_keys(user: User) -> set[str]:
    """Every permission granted through the user's roles (from loaded relations)."""

    return {
        grant.permission.key
        for link in user.user_roles
        for grant in link.role.role_permissions
    }


def has_permission(user: User, key: str) -> bool:
    return key in permission_keys(user)


def require_permission_for(user: User, key: str) -> None:
    if not has_permission(user, key):
        raise AppError(ErrorCode.FORBIDDEN, "You do not have permission to perform this action.", 403)


def data_scope(user: User) -> DataScope:
    """The widest record scope among the user's roles."""

    best: DataScope = "own"
    for link in user.user_roles:
        scope = link.role.data_scope or "own"
        if _SCOPE_RANK.get(scope, 0) > _SCOPE_RANK[best]:
            best = scope  # type: ignore[assignment]
    return best


def sees_whole_business(user: User) -> bool:
    """True when the user sees every record and project in their business."""

    return data_scope(user) == "all"


def users_with_permission(db: Session, key: str, company_id: uuid.UUID | None = None) -> list[User]:
    """Active users whose roles grant ``key``, optionally inside one business."""

    stmt = (
        select(User)
        .join(UserRole, UserRole.user_id == User.id)
        .join(RolePermission, RolePermission.role_id == UserRole.role_id)
        .join(Permission, Permission.id == RolePermission.permission_id)
        .where(User.is_active.is_(True), Permission.key == key)
        .options(selectinload(User.user_roles).selectinload(UserRole.role))
        .order_by(User.full_name)
    )
    if company_id is not None:
        stmt = stmt.where(User.company_id == company_id)
    return list(db.scalars(stmt).unique().all())
