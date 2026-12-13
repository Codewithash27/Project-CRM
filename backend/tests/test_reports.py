"""Owner report: counts and revenue for a date range, from leads and their status history."""

from datetime import datetime
from zoneinfo import ZoneInfo

from tests.helpers import csrf_headers, login
from tests.test_kpis import _add_company, _add_member, _add_project

IST = ZoneInfo("Asia/Kolkata")


async def _lead(client, project_id, name: str, mobile: str, value: str | None = None) -> str:
    body = {"full_name": name, "mobile": mobile, "project_id": str(project_id), "lead_source": "Website"}
    if value is not None:
        body["expected_value"] = value
    created = await client.post("/api/v1/leads", json=body, headers=await csrf_headers(client))
    assert created.status_code == 201, created.text
    return created.json()["data"]["id"]


async def _move(client, lead_id: str, status: str) -> None:
    moved = await client.patch(f"/api/v1/leads/{lead_id}", json={"status": status}, headers=await csrf_headers(client))
    assert moved.status_code == 200, moved.text


async def test_report_counts_leads_qualified_converted_and_revenue(client):
    company_id = _add_company("Report Co")
    owner_id = _add_member("report-owner@example.com", "BUSINESS_OWNER", company_id)
    rep_id = _add_member("report-rep@example.com", "SALESPERSON", company_id)
    project_id = _add_project(company_id, [owner_id, rep_id])

    assert (await login(client, email="report-rep@example.com")).status_code == 200
    await _lead(client, project_id, "Open Lead", "9876500001")
    qualified = await _lead(client, project_id, "Qualified Lead", "9876500002")
    won = await _lead(client, project_id, "Won Lead", "9876500003", value="25000.00")
    await _move(client, qualified, "qualified")
    await _move(client, won, "won")

    # A salesperson cannot open the business report.
    denied = await client.get("/api/v1/reports")
    assert denied.status_code == 403

    assert (await login(client, email="report-owner@example.com")).status_code == 200
    today = datetime.now(IST).date().isoformat()
    report = await client.get(f"/api/v1/reports?date_from={today}&date_to={today}")
    assert report.status_code == 200, report.text
    body = report.json()["data"]

    assert body["company_name"] == "Report Co"
    assert body["totals"]["leads"] == 3
    assert body["totals"]["qualified"] == 2  # qualified + won both reached Qualified or better
    assert body["totals"]["converted"] == 1
    assert body["totals"]["revenue"] == 25000.0
    assert body["totals"]["avg_deal"] == 25000.0
    assert body["totals"]["conversion"] == 33.3

    assert body["previous"]["leads"] == 0
    assert [row["name"] for row in body["projects"]] == ["Hiring"]
    assert body["projects"][0]["converted"] == 1
    assert body["people"][0]["name"] == "report-rep"
    assert body["people"][0]["revenue"] == 25000.0
    assert sum(point["revenue"] for point in body["trend"]) == 25000.0

    # A period with no activity is empty.
    empty = await client.get("/api/v1/reports?date_from=2020-01-01&date_to=2020-01-31")
    assert empty.status_code == 200, empty.text
    assert empty.json()["data"]["totals"]["leads"] == 0
