"""AI assistant: the data tools follow the same visibility rules as the Leads page,
and the ask loop runs tools as the logged-in user."""

import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from app.assistant import service
from app.assistant.tools import run_tool, tool_specs
from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.leads.models import Lead, LeadCall
from app.organization.models import ACTIVE, Company, Project, ProjectMember
from app.roles.models import UserRole
from app.roles.service import get_role_by_name
from app.users.models import User

from tests.helpers import VALID_PASSWORD, csrf_headers, login


def _now() -> datetime:
    return datetime.now(UTC)


def _company(name: str) -> uuid.UUID:
    with SessionLocal() as db:
        c = Company(name=name, status=ACTIVE, created_at=_now(), updated_at=_now())
        db.add(c)
        db.commit()
        return c.id


def _user(email: str, role: str, company_id: uuid.UUID | None) -> uuid.UUID:
    with SessionLocal() as db:
        r = get_role_by_name(db, role)
        u = User(email=email, password_hash=hash_password(VALID_PASSWORD), full_name=email.split("@")[0],
                 preferred_language="en", is_active=True, email_verified=True, session_version=1,
                 company_id=company_id, created_at=_now(), updated_at=_now())
        u.user_roles.append(UserRole(role=r, created_at=_now()))
        db.add(u)
        db.commit()
        return u.id


def _project(company_id: uuid.UUID, members: list[uuid.UUID], name: str = "Sales") -> uuid.UUID:
    with SessionLocal() as db:
        p = Project(company_id=company_id, name=name, code=name.upper()[:10], template="GENERIC",
                    description="", status=ACTIVE, created_at=_now(), updated_at=_now())
        db.add(p)
        db.flush()
        for m in members:
            db.add(ProjectMember(project_id=p.id, user_id=m, assigned_by_id=None, created_at=_now()))
        db.commit()
        return p.id


def _lead(company_id, owner_id, project_id, name, *, city="Pune", source="Website", status="new",
          value=None, followup=None, created=None) -> uuid.UUID:
    with SessionLocal() as db:
        n = db.query(Lead).count() + 1
        lead = Lead(company_id=company_id, project_id=project_id, lead_number=f"L-{n:04d}", full_name=name,
                    mobile=f"98765{n:05d}", city=city, lead_source=source, status=status, priority="medium",
                    plan_step="Day 1", expected_value=None if value is None else Decimal(value),
                    next_followup_at=followup, owner_id=owner_id, created_by_id=owner_id, is_deleted=False,
                    created_at=created or _now(), updated_at=_now())
        db.add(lead)
        db.commit()
        return lead.id


def _tool(email: str, name: str, args: dict) -> dict:
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).one()
        return run_tool(db, user, name, args)


@pytest.fixture
def crm():
    """Two companies. In Acme: an owner, two salespeople on one project, leads for each."""
    acme, other = _company("Acme"), _company("Other Co")
    owner = _user("owner@acme.test", "BUSINESS_OWNER", acme)
    riya = _user("riya@acme.test", "SALESPERSON", acme)
    kunal = _user("kunal@acme.test", "SALESPERSON", acme)
    stranger = _user("boss@other.test", "BUSINESS_OWNER", other)
    project = _project(acme, [owner, riya, kunal])
    today = _now()
    _lead(acme, riya, project, "Asha Patil", city="Pune", source="WhatsApp Ads", value="50000",
          followup=today - timedelta(days=1))
    _lead(acme, riya, project, "Ravi Kumar", city="Mumbai", source="WhatsApp Ads", value="150000", status="won")
    _lead(acme, kunal, project, "Meena Shah", city="Pune", source="Referral", value="80000", followup=today)
    _lead(other, stranger, None, "Secret Lead", city="Pune", source="Referral")
    return {"acme": acme, "riya": riya, "kunal": kunal, "project": project}


def test_salesperson_sees_only_their_own_leads(crm):
    found = _tool("riya@acme.test", "search_leads", {})
    assert found["total"] == 2 and {r["name"] for r in found["leads"]} == {"Asha Patil", "Ravi Kumar"}
    stats = _tool("riya@acme.test", "lead_stats", {"group_by": "city"})
    assert stats["total"] == 2 and {g["value"] for g in stats["groups"]} == {"Pune", "Mumbai"}
    assert _tool("riya@acme.test", "lead_details", {"lead": "Meena"})["found"] == 0       # kunal's lead
    assert _tool("riya@acme.test", "search_leads", {"search": "Secret"})["total"] == 0    # other company


def test_owner_sees_the_whole_company_but_not_other_companies(crm):
    stats = _tool("owner@acme.test", "lead_stats", {"group_by": "source"})
    assert stats["total"] == 3
    by_source = {g["value"]: g for g in stats["groups"]}
    assert by_source["WhatsApp Ads"]["count"] == 2 and by_source["WhatsApp Ads"]["expected_value"] == 200000.0
    assert _tool("owner@acme.test", "search_leads", {"search": "Secret"})["total"] == 0
    by_owner = _tool("owner@acme.test", "lead_stats", {"group_by": "owner"})
    assert {g["value"]: g["count"] for g in by_owner["groups"]} == {"riya": 2, "kunal": 1}


def test_filters_details_followups_and_calls(crm):
    pune = _tool("owner@acme.test", "search_leads", {"city": "pune", "sort": "highest_value"})
    assert [r["name"] for r in pune["leads"]] == ["Meena Shah", "Asha Patil"]
    assert _tool("owner@acme.test", "search_leads", {"open_only": True})["total"] == 2            # won left out
    assert _tool("owner@acme.test", "search_leads", {"min_expected_value": 100000})["total"] == 1

    due = _tool("owner@acme.test", "followups_due", {})
    assert {r["name"]: r["overdue"] for r in due["leads"]} == {"Asha Patil": True, "Meena Shah": False}
    assert (due["total"], due["overdue"], due["due_in_range"]) == (2, 1, 1)

    with SessionLocal() as db:
        lead = db.query(Lead).filter(Lead.full_name == "Asha Patil").one()
        db.add(LeadCall(lead_id=lead.id, user_id=crm["riya"], outcome="connected",
                        summary="Wants a demo next week", created_at=_now()))
        db.commit()
    detail = _tool("riya@acme.test", "lead_details", {"lead": "Asha"})
    assert detail["found"] == 1 and detail["lead"]["recent_calls"][0]["summary"] == "Wants a demo next week"
    calls = _tool("owner@acme.test", "recent_calls", {})
    assert calls["total"] == 1 and calls["calls"][0]["lead"] == "Asha Patil"
    assert _tool("kunal@acme.test", "recent_calls", {})["total"] == 0                   # not his lead


def test_bad_arguments_come_back_as_errors_for_the_ai(crm):
    assert "error" in _tool("owner@acme.test", "lead_stats", {"group_by": "password"})
    assert "error" in _tool("owner@acme.test", "search_leads", {"created_from": "last week"})
    assert "error" in _tool("owner@acme.test", "drop_tables", {})
    names = [t["name"] for t in tool_specs()]
    assert names == ["search_leads", "lead_stats", "lead_details", "followups_due", "recent_calls"]


async def test_ask_runs_the_tools_as_the_logged_in_user(client, crm, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "ashgpt_url", "http://ashgpt.test")
    monkeypatch.setattr(settings, "ashgpt_key", "key")
    sent = []

    def fake_post(path, body):
        sent.append(body)
        if not body["steps"]:
            return {"type": "tool_calls", "calls": [{"id": "c1", "name": "lead_stats", "args": {"group_by": "city"}}]}
        return {"type": "answer", "answer": "You have 2 leads: 1 in Pune and 1 in Mumbai."}

    monkeypatch.setattr(service, "_post", fake_post)
    assert (await login(client, email="riya@acme.test")).status_code == 200
    r = await client.post("/api/v1/assistant/ask", json={"question": "Where are my leads?"},
                          headers=await csrf_headers(client))
    assert r.status_code == 200, r.text
    assert r.json()["data"] == {"answer": "You have 2 leads: 1 in Pune and 1 in Mumbai.", "used": ["lead_stats"]}
    result = sent[1]["steps"][0]["results"][0]["content"]
    assert '"total": 2' in result and "Secret" not in result                       # riya's rows only
    assert "riya (Salesperson)" in sent[0]["context"]["user"]


async def test_ask_when_the_assistant_is_not_set_up(client, crm, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "ashgpt_url", "")
    assert (await login(client, email="owner@acme.test")).status_code == 200
    r = await client.post("/api/v1/assistant/ask", json={"question": "hi"}, headers=await csrf_headers(client))
    assert r.status_code == 503
    status = await client.get("/api/v1/assistant/status")
    assert status.json()["data"] == {"enabled": False, "online": False}


async def test_ask_needs_login(client):
    r = await client.post("/api/v1/assistant/ask", json={"question": "hi"})
    assert r.status_code in (401, 403)


def test_lead_stats_names_the_leaders(crm):
    top = _tool("owner@acme.test", "lead_stats", {"group_by": "source"})["top"]
    assert top["most_count"] == {"value": "WhatsApp Ads", "count": 2}
    assert top["most_expected_value"] == {"value": "WhatsApp Ads", "expected_value": 200000.0}
    status = _tool("owner@acme.test", "search_leads", {"status": "new, won"})
    assert status["total"] == 3
