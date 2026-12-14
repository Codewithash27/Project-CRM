"""Phase 2: the owner adds people with any business role and can change a person's role."""

from app.core.database import SessionLocal
from app.leads.models import Lead

from tests.helpers import VALID_PASSWORD, csrf_headers, login
from tests.test_roles_business import _create_role
from tests.test_team import _add_company, _add_member, _now

TELECALLER = ["leads.read", "leads.create", "leads.update", "leads.work", "followups.read"]


async def _owner(client, company_id):
    _add_member("tr-owner@example.com", "BUSINESS_OWNER", company_id)
    assert (await login(client, email="tr-owner@example.com")).status_code == 200


async def test_owner_adds_person_with_custom_role_and_menu_follows_it(client):
    company_id = _add_company("Team Roles")
    await _owner(client, company_id)
    role = (await _create_role(client, name="Telecaller", permissions=TELECALLER)).json()["data"]

    board = (await client.get("/api/v1/team")).json()["data"]
    names = {option["name"] for option in board["roles"]}
    assert names == {"SALESPERSON", "TELECALLER"}

    created = await client.post(
        "/api/v1/team/salespeople",
        json={
            "full_name": "Tele One",
            "email": "tele-one@example.com",
            "password": VALID_PASSWORD,
            "mobile": "9876501111",
            "role_id": role["id"],
        },
        headers=await csrf_headers(client),
    )
    assert created.status_code in (200, 201), created.text
    person = next(p for p in created.json()["data"]["people"] if p["email"] == "tele-one@example.com")
    assert person["role_id"] == role["id"]
    assert person["works_leads"] is True

    assert (await login(client, email="tele-one@example.com")).status_code == 200
    me = (await client.get("/api/v1/auth/me")).json()["data"]
    assert set(me["permissions"]) == set(TELECALLER)
    assert me["data_scope"] == "own"


async def test_owner_changes_role_but_not_to_foreign_or_platform_roles(client):
    company_id = _add_company("Team Roles 2")
    other_company = _add_company("Team Roles Other")
    rep_id = _add_member("tr-rep@example.com", "SALESPERSON", company_id)
    await _owner(client, company_id)
    viewer = (await _create_role(client, name="Viewer", permissions=["leads.read"])).json()["data"]

    _add_member("tr-other@example.com", "BUSINESS_OWNER", other_company)
    assert (await login(client, email="tr-other@example.com")).status_code == 200
    foreign = (await _create_role(client, name="Foreign", permissions=["leads.read"])).json()["data"]
    assert (await login(client, email="tr-owner@example.com")).status_code == 200

    async def change(role_id):
        return await client.patch(
            f"/api/v1/team/salespeople/{rep_id}",
            json={"full_name": "Tr Rep", "mobile": "9876502222", "role_id": role_id},
            headers=await csrf_headers(client),
        )

    assert (await change(foreign["id"])).status_code == 422
    board = (await client.get("/api/v1/team")).json()["data"]
    owner_role = next(r for r in (await client.get("/api/v1/roles")).json()["data"] if r["name"] == "BUSINESS_OWNER")
    assert owner_role["id"] not in {option["id"] for option in board["roles"]}
    assert (await change(owner_role["id"])).status_code == 422

    # A person who owns leads cannot move to a role that cannot own leads.
    db = SessionLocal()
    try:
        now = _now()
        db.add(
            Lead(
                company_id=company_id, lead_number="TR-0001", full_name="Kept Lead", mobile="9000000077",
                owner_id=rep_id, created_by_id=rep_id, status="new", priority="medium", plan_step="Day 1",
                is_deleted=False, created_at=now, updated_at=now,
            )
        )
        db.commit()
    finally:
        db.close()
    assert (await change(viewer["id"])).status_code == 409

    db = SessionLocal()
    try:
        db.query(Lead).filter(Lead.owner_id == rep_id).delete()
        db.commit()
    finally:
        db.close()
    moved = await change(viewer["id"])
    assert moved.status_code == 200, moved.text
    person = next(p for p in moved.json()["data"]["people"] if p["id"] == str(rep_id))
    assert person["role_id"] == viewer["id"]
    assert person["works_leads"] is False
