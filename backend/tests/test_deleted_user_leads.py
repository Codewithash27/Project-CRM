"""Leads of a deleted salesperson must not get stuck: they go to the business and follow the next assignment."""

import uuid

from app.core.database import SessionLocal
from app.leads.models import Lead

from tests.helpers import csrf_headers, login
from tests.test_team import _add_company, _add_member


async def _assign(client, project_id: str, user_id: uuid.UUID, assigned: bool = True):
    response = await client.patch(
        "/api/v1/team/assignments",
        json={"project_id": project_id, "user_id": str(user_id), "assigned": assigned},
        headers=await csrf_headers(client),
    )
    assert response.status_code == 200, response.text
    return response


def _owner_of(lead_id: str) -> uuid.UUID:
    db = SessionLocal()
    try:
        lead = db.get(Lead, uuid.UUID(lead_id))
        assert lead is not None
        return lead.owner_id
    finally:
        db.close()


async def test_super_admin_deletes_rep_and_next_rep_gets_the_leads(client):
    company_id = _add_company("Stuck Leads")
    _add_member("sl-root@example.com", "SUPER_ADMIN")
    owner_id = _add_member("sl-owner@example.com", "BUSINESS_OWNER", company_id)
    old_rep = _add_member("sl-old@example.com", "SALESPERSON", company_id)
    new_rep = _add_member("sl-new@example.com", "SALESPERSON", company_id)

    assert (await login(client, email="sl-root@example.com")).status_code == 200
    created = await client.post(
        "/api/v1/projects",
        json={"name": "Stuck", "code": "STUCK", "company_id": str(company_id), "template": "PRESCHOOL"},
        headers=await csrf_headers(client),
    )
    project_id = next(item["id"] for item in created.json()["data"]["items"] if item["code"] == "STUCK")

    assert (await login(client, email="sl-owner@example.com")).status_code == 200
    await _assign(client, project_id, old_rep)

    assert (await login(client, email="sl-old@example.com")).status_code == 200
    lead = await client.post(
        "/api/v1/leads",
        json={"full_name": "Kept Lead", "mobile": "9000000123", "status": "new", "priority": "medium",
              "project_id": project_id},
        headers=await csrf_headers(client),
    )
    assert lead.status_code == 201, lead.text
    lead_id = lead.json()["data"]["id"]

    # Super Admin deletes the rep: the lead stays inside the business (with its owner), not with the platform admin.
    assert (await login(client, email="sl-root@example.com")).status_code == 200
    deleted = await client.delete(f"/api/v1/users/{old_rep}", headers=await csrf_headers(client))
    assert deleted.status_code == 200, deleted.text
    assert _owner_of(lead_id) == owner_id

    # The owner gives the project to a new rep: the parked lead follows.
    assert (await login(client, email="sl-owner@example.com")).status_code == 200
    moved = await _assign(client, project_id, new_rep)
    assert _owner_of(lead_id) == new_rep

    assert (await login(client, email="sl-new@example.com")).status_code == 200
    listed = (await client.get("/api/v1/leads")).json()["data"]["items"]
    assert any(item["id"] == lead_id for item in listed)
    assert moved.status_code == 200


async def test_leads_already_parked_with_platform_admin_move_on_next_assignment(client):
    """Data from before the fix: a lead owned by the platform admin still follows the next rep."""
    company_id = _add_company("Parked Leads")
    root_id = _add_member("pl-root@example.com", "SUPER_ADMIN")
    _add_member("pl-owner@example.com", "BUSINESS_OWNER", company_id)
    rep = _add_member("pl-rep@example.com", "SALESPERSON", company_id)

    assert (await login(client, email="pl-root@example.com")).status_code == 200
    created = await client.post(
        "/api/v1/projects",
        json={"name": "Parked", "code": "PARKED", "company_id": str(company_id), "template": "PRESCHOOL"},
        headers=await csrf_headers(client),
    )
    project_id = next(item["id"] for item in created.json()["data"]["items"] if item["code"] == "PARKED")

    from datetime import UTC, datetime

    db = SessionLocal()
    try:
        now = datetime.now(UTC)
        parked = Lead(
            company_id=company_id, project_id=uuid.UUID(project_id), lead_number="PARK-0001", full_name="Parked Lead",
            mobile="9000000124", owner_id=root_id, created_by_id=root_id, status="new", priority="medium",
            plan_step="Day 1", is_deleted=False, created_at=now, updated_at=now,
        )
        db.add(parked)
        db.commit()
        lead_id = str(parked.id)
    finally:
        db.close()

    assert (await login(client, email="pl-owner@example.com")).status_code == 200
    await _assign(client, project_id, rep)
    assert _owner_of(lead_id) == rep


async def test_last_owner_cannot_be_deleted_deactivated_or_demoted(client):
    company_id = _add_company("One Owner")
    _add_member("lo-root@example.com", "SUPER_ADMIN")
    owner_id = _add_member("lo-owner@example.com", "BUSINESS_OWNER", company_id)

    assert (await login(client, email="lo-root@example.com")).status_code == 200
    deleted = await client.delete(f"/api/v1/users/{owner_id}", headers=await csrf_headers(client))
    assert deleted.status_code == 409
    assert deleted.json()["error"]["code"] == "LAST_OWNER"

    deactivated = await client.patch(
        f"/api/v1/users/{owner_id}/status", json={"is_active": False}, headers=await csrf_headers(client)
    )
    assert deactivated.status_code == 409, deactivated.text
    assert deactivated.json()["error"]["code"] == "LAST_OWNER"

    demoted = await client.patch(
        f"/api/v1/users/{owner_id}/role", json={"role": "SALESPERSON"}, headers=await csrf_headers(client)
    )
    assert demoted.status_code == 409, demoted.text
    assert demoted.json()["error"]["code"] == "LAST_OWNER"


async def test_owner_deleted_when_another_owner_takes_over_leads_and_projects(client):
    company_id = _add_company("Two Owners")
    _add_member("to-root@example.com", "SUPER_ADMIN")
    old_owner = _add_member("to-old@example.com", "BUSINESS_OWNER", company_id)
    new_owner = _add_member("to-new@example.com", "BUSINESS_OWNER", company_id)

    assert (await login(client, email="to-root@example.com")).status_code == 200
    created = await client.post(
        "/api/v1/projects",
        json={"name": "Handover", "code": "HANDOVER", "company_id": str(company_id), "template": "PRESCHOOL"},
        headers=await csrf_headers(client),
    )
    project_id = next(item["id"] for item in created.json()["data"]["items"] if item["code"] == "HANDOVER")
    await _assign(client, project_id, old_owner)

    deleted = await client.delete(f"/api/v1/users/{old_owner}", headers=await csrf_headers(client))
    assert deleted.status_code == 200, deleted.text

    from app.organization.models import ProjectMember

    db = SessionLocal()
    try:
        assert db.get(ProjectMember, (uuid.UUID(project_id), new_owner)) is not None
    finally:
        db.close()
