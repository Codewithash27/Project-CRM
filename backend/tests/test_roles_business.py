"""Custom roles belong to one business: isolation, no escalation, platform limits."""

import uuid
from datetime import UTC, datetime

from app.audit.models import AuditLog
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.roles.models import Role, UserRole
from app.users.models import User
from sqlalchemy import select

from tests.helpers import VALID_PASSWORD, csrf_headers, login
from tests.test_kpis import _add_company, _add_member, _add_project

HR_PERMISSIONS = [
    "roles.read", "roles.create", "roles.update", "roles.assign",
    "users.read", "users.create", "users.update", "leads.read",
]


async def _as(client, email: str) -> None:
    assert (await login(client, email=email)).status_code == 200


async def _create_role(client, *, name: str, permissions: list[str], company_id=None, data_scope: str = "own"):
    body = {"name": name, "permissions": permissions, "data_scope": data_scope}
    if company_id is not None:
        body["company_id"] = str(company_id)
    return await client.post("/api/v1/roles", json=body, headers=await csrf_headers(client))


def _add_user_with_role(email: str, role_id: str, company_id: uuid.UUID) -> uuid.UUID:
    db = SessionLocal()
    try:
        role = db.get(Role, uuid.UUID(role_id))
        assert role is not None
        now = datetime.now(UTC)
        user = User(
            email=email,
            password_hash=hash_password(VALID_PASSWORD),
            full_name=email.split("@", 1)[0],
            preferred_language="en",
            is_active=True,
            email_verified=True,
            session_version=1,
            company_id=company_id,
            created_at=now,
            updated_at=now,
        )
        user.user_roles.append(UserRole(role=role, created_at=now))
        db.add(user)
        db.commit()
        return user.id
    finally:
        db.close()


async def _two_businesses(client):
    """Platform admin, business A with an HR admin (custom role), business B."""
    company_a = _add_company("Roles A")
    company_b = _add_company("Roles B")
    _add_member("roles-admin@example.com", "SUPER_ADMIN")
    await _as(client, "roles-admin@example.com")
    hr_role = await _create_role(client, name="HR Admin", permissions=HR_PERMISSIONS, company_id=company_a, data_scope="all")
    assert hr_role.status_code == 201, hr_role.text
    b_role = await _create_role(client, name="Telecaller", permissions=["leads.read"], company_id=company_b)
    assert b_role.status_code == 201, b_role.text
    _add_user_with_role("roles-hr@example.com", hr_role.json()["data"]["id"], company_a)
    return company_a, company_b, hr_role.json()["data"], b_role.json()["data"]


async def test_platform_admin_must_pick_a_business_and_change_is_audited(client):
    company = _add_company("Audit Co")
    _add_member("roles-admin@example.com", "SUPER_ADMIN")
    await _as(client, "roles-admin@example.com")

    missing = await _create_role(client, name="Telecaller", permissions=["leads.read"])
    assert missing.status_code == 422
    assert missing.json()["error"]["details"][0]["code"] == "REQUIRED"

    created = await _create_role(client, name="Telecaller", permissions=["leads.read"], company_id=company)
    assert created.status_code == 201, created.text
    body = created.json()["data"]
    assert body["company_id"] == str(company)
    assert body["data_scope"] == "own"
    assert body["is_system"] is False

    # The same name may exist in another business, not twice in one.
    again = await _create_role(client, name="Telecaller", permissions=["leads.read"], company_id=company)
    assert again.status_code == 409

    db = SessionLocal()
    try:
        audit = db.scalar(select(AuditLog).where(AuditLog.action == "role_created"))
        assert audit is not None and audit.context["company_id"] == str(company)
    finally:
        db.close()


async def test_built_in_names_and_platform_permissions_are_blocked(client):
    company = _add_company("Blocked Co")
    _add_member("roles-admin@example.com", "SUPER_ADMIN")
    await _as(client, "roles-admin@example.com")

    reserved = await _create_role(client, name="Salesperson", permissions=["leads.read"], company_id=company)
    assert reserved.status_code == 422
    assert reserved.json()["error"]["details"][0]["code"] == "RESERVED_NAME"

    platform = await _create_role(client, name="Shadow Admin", permissions=["businesses.manage"], company_id=company)
    assert platform.status_code == 422
    assert platform.json()["error"]["details"][0]["code"] == "PLATFORM_PERMISSION"


async def test_business_user_sees_and_edits_only_own_business_roles(client):
    company_a, _company_b, hr_role, b_role = await _two_businesses(client)
    await _as(client, "roles-hr@example.com")

    listed = await client.get("/api/v1/roles")
    assert listed.status_code == 200
    names = {(role["name"], role["company_id"]) for role in listed.json()["data"]}
    assert ("HR_ADMIN", str(company_a)) in names
    assert ("SALESPERSON", None) in names
    assert all(role["id"] != b_role["id"] for role in listed.json()["data"])

    headers = await csrf_headers(client)
    other = await client.patch(f"/api/v1/roles/{b_role['id']}/permissions", json={"permissions": ["leads.read"]}, headers=headers)
    assert other.status_code == 404
    assert (await client.delete(f"/api/v1/roles/{b_role['id']}", headers=headers)).status_code == 404

    roles = {role["name"]: role for role in listed.json()["data"]}
    built_in = await client.patch(
        f"/api/v1/roles/{roles['SALESPERSON']['id']}/permissions", json={"permissions": ["leads.read"]}, headers=headers
    )
    assert built_in.status_code == 403


async def test_business_user_cannot_grant_more_than_they_have(client):
    company_a, company_b, _hr_role, _b_role = await _two_businesses(client)
    await _as(client, "roles-hr@example.com")

    escalate = await _create_role(client, name="Reporter", permissions=["reports.read"])
    assert escalate.status_code == 403

    other_business = await _create_role(client, name="Reader", permissions=["leads.read"], company_id=company_b)
    assert other_business.status_code == 403

    allowed = await _create_role(client, name="Reader", permissions=["leads.read"])
    assert allowed.status_code == 201, allowed.text
    assert allowed.json()["data"]["company_id"] == str(company_a)


async def test_wider_data_scope_than_own_is_blocked(client):
    company = _add_company("Scope Co")
    _add_member("roles-admin@example.com", "SUPER_ADMIN")
    await _as(client, "roles-admin@example.com")
    narrow = await _create_role(client, name="Own Designer", permissions=HR_PERMISSIONS, company_id=company, data_scope="own")
    assert narrow.status_code == 201
    _add_user_with_role("roles-narrow@example.com", narrow.json()["data"]["id"], company)

    await _as(client, "roles-narrow@example.com")
    wide = await _create_role(client, name="Everything", permissions=["leads.read"], data_scope="all")
    assert wide.status_code == 403
    assert (await _create_role(client, name="Own Only", permissions=["leads.read"])).status_code == 201


async def test_roles_are_assigned_only_inside_the_business(client):
    company_a, _company_b, _hr_role, _b_role = await _two_businesses(client)
    await _as(client, "roles-hr@example.com")

    def new_user(email: str, role: str) -> dict:
        return {"full_name": "New Person", "email": email, "password": VALID_PASSWORD, "role": role,
                "company_id": str(company_a)}

    # Telecaller exists only in business B, so it is unknown for business A.
    other = await client.post("/api/v1/users", json=new_user("roles-x@example.com", "TELECALLER"), headers=await csrf_headers(client))
    assert other.status_code == 422, other.text

    # Only the platform admin gives the Business Owner role (decision 1).
    owner = await client.post("/api/v1/users", json=new_user("roles-y@example.com", "BUSINESS_OWNER"), headers=await csrf_headers(client))
    assert owner.status_code == 403, owner.text

    reader = await _create_role(client, name="Reader", permissions=["leads.read"])
    assert reader.status_code == 201
    made = await client.post("/api/v1/users", json=new_user("roles-z@example.com", "READER"), headers=await csrf_headers(client))
    assert made.status_code == 201, made.text
    assert made.json()["data"]["roles"] == ["READER"]


async def test_custom_role_works_from_its_permissions(client):
    company = _add_company("Custom Co")
    _add_member("roles-admin@example.com", "SUPER_ADMIN")
    await _as(client, "roles-admin@example.com")
    lead_role = await _create_role(
        client,
        name="Telecaller",
        permissions=["leads.read", "leads.create", "leads.update", "leads.work", "projects.read", "pipeline.read"],
        company_id=company,
    )
    assert lead_role.status_code == 201, lead_role.text
    caller = _add_user_with_role("roles-caller@example.com", lead_role.json()["data"]["id"], company)
    project = _add_project(company, [caller])

    await _as(client, "roles-caller@example.com")
    projects = await client.get("/api/v1/projects")
    assert projects.status_code == 200
    assert len(projects.json()["data"]["items"]) == 1
    stages = await client.get(f"/api/v1/pipeline-stages?project_id={project}")
    assert stages.status_code == 200
    created = await client.post(
        "/api/v1/leads",
        json={"full_name": "Custom Lead", "mobile": "9876501234", "project_id": str(project), "lead_source": "Website"},
        headers=await csrf_headers(client),
    )
    assert created.status_code == 201, created.text
    # Not granted, so not allowed.
    assert (await client.get("/api/v1/team")).status_code == 403
    assert (await client.get("/api/v1/reports")).status_code == 403
