"""RBAC parity: every built-in role keeps the same access while RBAC is refactored.

Each case builds a fresh two-business world, signs in as one actor, makes one
request, and compares the status code (and, for lists, how many rows came back)
with the snapshot in ``rbac_parity_snapshot.json``.

Record a new snapshot only when a change in access is intended:

    RECORD_PARITY=1 pytest tests/test_rbac_parity.py
"""

import json
import os
from dataclasses import dataclass, field
from pathlib import Path

import pytest
from httpx import AsyncClient

from tests.helpers import csrf_headers, login
from tests.test_kpis import _add_company, _add_member, _add_project

SNAPSHOT = Path(__file__).with_name("rbac_parity_snapshot.json")
RECORD = os.environ.get("RECORD_PARITY") == "1"

ACTORS = {
    "admin": "parity-admin@example.com",
    "owner": "parity-owner@example.com",
    "rep": "parity-rep@example.com",
    "outsider": "parity-owner-b@example.com",
}


@dataclass
class World:
    ids: dict[str, str] = field(default_factory=dict)

    def fill(self, text: str) -> str:
        for key, value in self.ids.items():
            text = text.replace("{" + key + "}", value)
        return text


async def _as(client: AsyncClient, actor: str) -> None:
    response = await login(client, email=ACTORS[actor])
    assert response.status_code == 200, response.text


async def _build_world(client: AsyncClient) -> World:
    company = _add_company("Parity A")
    company_b = _add_company("Parity B")
    _add_member(ACTORS["admin"], "SUPER_ADMIN")
    owner = _add_member(ACTORS["owner"], "BUSINESS_OWNER", company)
    rep = _add_member(ACTORS["rep"], "SALESPERSON", company)
    rep2 = _add_member("parity-rep2@example.com", "SALESPERSON", company)
    owner_b = _add_member(ACTORS["outsider"], "BUSINESS_OWNER", company_b)
    project = _add_project(company, [owner, rep, rep2])
    project_b = _add_project(company_b, [owner_b])
    world = World(
        ids={
            "company": str(company),
            "companyB": str(company_b),
            "rep": str(rep),
            "rep2": str(rep2),
            "P": str(project),
            "PB": str(project_b),
        }
    )

    await _as(client, "rep")
    lead = await client.post(
        "/api/v1/leads",
        json={"full_name": "Parity Lead", "mobile": "9876543210", "project_id": str(project), "lead_source": "Website"},
        headers=await csrf_headers(client),
    )
    assert lead.status_code == 201, lead.text
    world.ids["L"] = lead.json()["data"]["id"]

    await _as(client, "owner")
    stage = await client.post(
        "/api/v1/pipeline-stages",
        json={"project_id": str(project), "label": "Demo Booked"},
        headers=await csrf_headers(client),
    )
    assert stage.status_code in (200, 201), stage.text
    world.ids["S"] = stage.json()["data"]["id"]
    lead_field = await client.post(
        "/api/v1/lead-fields",
        json={"project_id": str(project), "label": "Budget", "field_type": "text"},
        headers=await csrf_headers(client),
    )
    assert lead_field.status_code in (200, 201), lead_field.text
    world.ids["F"] = lead_field.json()["data"]["id"]
    template = await client.post(
        "/api/v1/message-templates",
        data={"title": "Hello", "message": "Hi there"},
        headers=await csrf_headers(client),
    )
    assert template.status_code in (200, 201), template.text
    world.ids["T"] = template.json()["data"]["id"]

    await _as(client, "admin")
    role = await client.post(
        "/api/v1/roles",
        json={"name": "PARITY_CUSTOM", "permissions": ["leads.read"], "company_id": str(company)},
        headers=await csrf_headers(client),
    )
    assert role.status_code in (200, 201), role.text
    world.ids["R"] = role.json()["data"]["id"]
    return world


# (name, method, path, kind, body). kind: json | form | none
READS = [
    ("me", "/api/v1/auth/me"),
    ("kpis", "/api/v1/kpis"),
    ("reports", "/api/v1/reports"),
    ("team", "/api/v1/team"),
    ("projects", "/api/v1/projects"),
    ("leads", "/api/v1/leads"),
    ("leads_other_business", "/api/v1/leads?project_id={PB}"),
    ("lead", "/api/v1/leads/{L}"),
    ("lead_activity", "/api/v1/leads/{L}/activity"),
    ("lead_calls", "/api/v1/leads/{L}/calls"),
    ("stages", "/api/v1/pipeline-stages?project_id={P}"),
    ("stages_other_business", "/api/v1/pipeline-stages?project_id={PB}"),
    ("lead_fields", "/api/v1/lead-fields?project_id={P}"),
    ("lead_fields_other_business", "/api/v1/lead-fields?project_id={PB}"),
    ("templates", "/api/v1/message-templates"),
    ("permissions", "/api/v1/permissions"),
    ("roles", "/api/v1/roles"),
    ("users", "/api/v1/users"),
    ("businesses", "/api/v1/businesses"),
    ("assistant_status", "/api/v1/assistant/status"),
]

WRITES = [
    ("lead_create", "POST", "/api/v1/leads", "json",
     {"full_name": "New Lead", "mobile": "9876543211", "project_id": "{P}", "lead_source": "Website"}),
    ("lead_update", "PATCH", "/api/v1/leads/{L}", "json", {"full_name": "Renamed Lead"}),
    ("lead_delete", "DELETE", "/api/v1/leads/{L}", "none", None),
    ("lead_call", "POST", "/api/v1/leads/{L}/calls", "json", {"outcome": "no_answer"}),
    ("project_create", "POST", "/api/v1/projects", "json",
     {"name": "New Project", "code": "NEWP", "company_id": "{company}", "template": "GENERIC"}),
    ("project_update", "PATCH", "/api/v1/projects/{P}", "json", {"name": "Hiring 2", "description": "", "status": "active"}),
    ("project_delete", "DELETE", "/api/v1/projects/{P}", "none", None),
    ("stage_create", "POST", "/api/v1/pipeline-stages", "json", {"project_id": "{P}", "label": "Site Visit"}),
    ("stage_create_other_business", "POST", "/api/v1/pipeline-stages", "json", {"project_id": "{PB}", "label": "Site Visit"}),
    ("stage_update", "PATCH", "/api/v1/pipeline-stages/{S}", "json", {"label": "Demo Done"}),
    ("stage_delete", "DELETE", "/api/v1/pipeline-stages/{S}", "none", None),
    ("field_create", "POST", "/api/v1/lead-fields", "json", {"project_id": "{P}", "label": "City Area", "field_type": "text"}),
    ("field_create_other_business", "POST", "/api/v1/lead-fields", "json",
     {"project_id": "{PB}", "label": "City Area", "field_type": "text"}),
    ("field_update", "PATCH", "/api/v1/lead-fields/{F}", "json", {"label": "Budget Range"}),
    ("field_delete", "DELETE", "/api/v1/lead-fields/{F}", "none", None),
    ("field_reorder", "POST", "/api/v1/lead-fields/reorder", "json", {"project_id": "{P}", "field_ids": ["{F}"]}),
    ("template_create", "POST", "/api/v1/message-templates", "form", {"title": "Welcome", "message": "Welcome!"}),
    ("template_update", "PATCH", "/api/v1/message-templates/{T}", "form", {"title": "Hello 2", "message": "Hi again"}),
    ("template_delete", "DELETE", "/api/v1/message-templates/{T}", "none", None),
    ("team_assign", "PATCH", "/api/v1/team/assignments", "json", {"project_id": "{P}", "user_id": "{rep2}", "assigned": False}),
    ("team_add_salesperson", "POST", "/api/v1/team/salespeople", "json",
     {"full_name": "New Rep", "email": "parity-new-rep@example.com", "password": "ValidPass1!", "mobile": "9876500099"}),
    ("team_update_salesperson", "PATCH", "/api/v1/team/salespeople/{rep2}", "json", {"full_name": "Rep Two", "mobile": "9876500098"}),
    ("team_remove_salesperson", "DELETE", "/api/v1/team/salespeople/{rep2}", "none", None),
    ("team_move_leads", "POST", "/api/v1/team/move-leads", "json", {"project_id": "{P}", "from_user_id": "{rep}", "to_user_id": "{rep2}"}),
    ("team_own_mobile", "PATCH", "/api/v1/team/mobile", "json", {"mobile": "9876500097"}),
    ("user_create", "POST", "/api/v1/users", "json",
     {"full_name": "Made User", "email": "parity-made@example.com", "password": "ValidPass1!", "role": "SALESPERSON", "company_id": "{company}"}),
    ("user_update", "PATCH", "/api/v1/users/{rep2}", "json", {"full_name": "Changed Name"}),
    ("user_delete", "DELETE", "/api/v1/users/{rep2}", "none", None),
    ("user_role", "PATCH", "/api/v1/users/{rep2}/role", "json", {"role": "BUSINESS_OWNER"}),
    ("user_status", "PATCH", "/api/v1/users/{rep2}/status", "json", {"is_active": False}),
    ("role_create", "POST", "/api/v1/roles", "json", {"name": "PARITY_NEW", "permissions": ["leads.read"], "company_id": "{company}"}),
    ("role_update", "PATCH", "/api/v1/roles/{R}/permissions", "json", {"permissions": ["leads.read", "leads.create"]}),
    ("role_delete", "DELETE", "/api/v1/roles/{R}", "none", None),
    ("business_create", "POST", "/api/v1/businesses", "json", {"name": "Parity C"}),
    ("business_update", "PATCH", "/api/v1/businesses/{companyB}", "json", {"name": "Parity B2", "status": "active"}),
    ("business_delete", "DELETE", "/api/v1/businesses/{companyB}", "none", None),
]


def _fill_body(world: World, body):
    if body is None:
        return None
    return json.loads(world.fill(json.dumps(body)))


def _rows(payload) -> int | None:
    data = payload.get("data") if isinstance(payload, dict) else None
    if isinstance(data, list):
        return len(data)
    if isinstance(data, dict):
        for key in ("items", "people", "projects"):
            if isinstance(data.get(key), list):
                return len(data[key])
    return None


def _load() -> dict:
    return json.loads(SNAPSHOT.read_text(encoding="utf-8")) if SNAPSHOT.exists() else {}


def _check(key: str, actual) -> None:
    snapshot = _load()
    if RECORD:
        snapshot[key] = actual
        SNAPSHOT.write_text(json.dumps(snapshot, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        return
    assert key in snapshot, f"No snapshot for {key}; run with RECORD_PARITY=1 once."
    assert actual == snapshot[key], f"{key}: access changed {snapshot[key]} -> {actual}"


@pytest.mark.parametrize("actor", list(ACTORS))
async def test_reads_keep_same_access(client, actor):
    world = await _build_world(client)
    await _as(client, actor)
    results = {}
    for name, path in READS:
        response = await client.get(world.fill(path))
        rows = _rows(response.json()) if response.status_code == 200 else None
        results[name] = [response.status_code, rows]
    _check(f"reads:{actor}", results)


@pytest.mark.parametrize("actor", list(ACTORS))
@pytest.mark.parametrize("case", WRITES, ids=[case[0] for case in WRITES])
async def test_writes_keep_same_access(client, actor, case):
    name, method, path, kind, body = case
    world = await _build_world(client)
    await _as(client, actor)
    headers = await csrf_headers(client)
    url = world.fill(path)
    filled = _fill_body(world, body)
    if kind == "json":
        response = await client.request(method, url, json=filled, headers=headers)
    elif kind == "form":
        response = await client.request(method, url, data=filled, headers=headers)
    else:
        response = await client.request(method, url, headers=headers)
    _check(f"write:{name}:{actor}", response.status_code)


def test_snapshot_ids_are_unique():
    names = [case[0] for case in WRITES] + [name for name, _ in READS]
    assert len(names) == len(set(names))
