"""Phase 2: a Business Owner manages their own business's custom roles."""

from tests.helpers import csrf_headers
from tests.test_kpis import _add_company, _add_member
from tests.test_roles_business import _as, _create_role

SALES_ROLE = ["leads.read", "leads.create", "leads.update", "leads.work", "reminders.read", "followups.read"]


async def _owner_world(client):
    company_a = _add_company("Owner A")
    company_b = _add_company("Owner B")
    _add_member("owner-a@example.com", "BUSINESS_OWNER", company_a)
    _add_member("owner-b@example.com", "BUSINESS_OWNER", company_b)
    return company_a, company_b


async def test_owner_builds_a_sales_role_for_own_business(client):
    company_a, company_b = await _owner_world(client)
    await _as(client, "owner-a@example.com")

    # The owner may give Salesperson permissions even though they do not hold them all.
    foreign = await _create_role(client, name="Telecaller", permissions=SALES_ROLE, company_id=company_b)
    assert foreign.status_code == 403

    created = await _create_role(client, name="Telecaller", permissions=SALES_ROLE)
    assert created.status_code == 201, created.text
    body = created.json()["data"]
    assert body["company_id"] == str(company_a), "owner roles always land in the owner's business"
    assert {item["key"] for item in body["permissions"]} == set(SALES_ROLE)

    grantable = (await client.get("/api/v1/roles/grantable")).json()["data"]
    assert "leads.work" in grantable and "team.manage" in grantable
    assert "businesses.read" not in grantable and "users.create" not in grantable

    edited = await client.patch(
        f"/api/v1/roles/{body['id']}/permissions",
        json={"permissions": ["leads.read"], "data_scope": "all"},
        headers=await csrf_headers(client),
    )
    assert edited.status_code == 200, edited.text
    assert edited.json()["data"]["data_scope"] == "all"

    deleted = await client.delete(f"/api/v1/roles/{body['id']}", headers=await csrf_headers(client))
    assert deleted.status_code == 200, deleted.text


async def test_owner_cannot_escalate_or_touch_others(client):
    _, company_b = await _owner_world(client)
    await _as(client, "owner-b@example.com")
    b_role = (await _create_role(client, name="B Only", permissions=["leads.read"])).json()["data"]

    await _as(client, "owner-a@example.com")
    for blocked in (["businesses.read"], ["users.create"], ["projects.create"]):
        response = await _create_role(client, name="Bad", permissions=blocked)
        assert response.status_code in (403, 422), (blocked, response.text)

    roles = (await client.get("/api/v1/roles")).json()["data"]
    assert b_role["id"] not in {role["id"] for role in roles}

    other = await client.patch(
        f"/api/v1/roles/{b_role['id']}/permissions",
        json={"permissions": ["leads.read"]},
        headers=await csrf_headers(client),
    )
    assert other.status_code == 404

    salesperson = next(role for role in roles if role["name"] == "SALESPERSON")
    builtin = await client.patch(
        f"/api/v1/roles/{salesperson['id']}/permissions",
        json={"permissions": ["leads.read"]},
        headers=await csrf_headers(client),
    )
    assert builtin.status_code == 403
