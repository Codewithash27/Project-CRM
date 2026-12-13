"""Read-only data tools for the AI assistant.

The AI (AshGPT) only chooses a tool and its filters. The tool runs HERE, as the
logged-in user, starting from `lead_scope_conditions` — the same visibility
rules as the Leads page. So the AI can never see a lead the user cannot see,
and no tool can change anything.
"""

from __future__ import annotations

from collections.abc import Callable
from datetime import date, datetime, timedelta
from decimal import Decimal
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import ColumnElement, Select, and_, desc, func, or_, select
from sqlalchemy.orm import Session, aliased

from app.leads.models import Lead, LeadCall
from app.leads.service import lead_scope_conditions
from app.organization.models import Project
from app.pipeline.models import PipelineStage
from app.users.models import User

IST = ZoneInfo("Asia/Kolkata")
MAX_ROWS = 50
TEXT_CUT = 160
CLOSED = ("won", "lost", "unqualified")

_DATE = {"type": "string", "description": "Date as YYYY-MM-DD"}
_FILTERS: dict[str, Any] = {
    "search": {"type": "string", "description": "Part of a lead's name, mobile, email or company"},
    "status": {"type": "string", "description": "Lead status, e.g. new, contacted, qualified, won, lost"},
    "priority": {"type": "string", "description": "low, medium or high"},
    "source": {"type": "string", "description": "Lead source, e.g. WhatsApp Ads, Referral, Website"},
    "city": {"type": "string"},
    "project": {"type": "string", "description": "Part of the project name"},
    "owner": {"type": "string", "description": "Part of the salesperson's name who owns the lead. "
              "Leave it out to cover every lead the user can see."},
    "created_from": _DATE,
    "created_to": _DATE,
    "min_expected_value": {"type": "number", "description": "Only leads worth at least this much (₹)"},
    "open_only": {"type": "boolean", "description": "Leave out won and lost leads"},
}


class ToolError(ValueError):
    """A bad argument from the AI. Sent back to it as text so it can try again."""


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------

def _day(value: Any, name: str) -> date | None:
    if value in (None, ""):
        return None
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError:
        raise ToolError(f"{name} must be a date like 2026-12-01.") from None


def _start(d: date) -> datetime:
    return datetime(d.year, d.month, d.day, tzinfo=IST)


def _like(value: Any) -> str:
    text = str(value).strip()[:100].replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{text}%"


def _money(value: Decimal | None) -> float | None:
    return None if value is None else float(value)


def _local(value: datetime | None) -> str | None:
    return None if value is None else value.astimezone(IST).strftime("%Y-%m-%d %H:%M")


def _cut(text: str | None) -> str | None:
    if not text:
        return None
    text = " ".join(text.split())
    return text if len(text) <= TEXT_CUT else text[:TEXT_CUT] + "…"


def _choices(value: Any) -> list[str]:
    """'new, contacted' or ["new", "contacted"] -> ["new", "contacted"]."""
    items = value if isinstance(value, list) else str(value or "").split(",")
    return [str(v).strip().lower().replace(" ", "_") for v in items if str(v).strip()]


ME = {"me", "my", "i", "mine", "myself", "self"}


def _limit(value: Any, default: int = 20) -> int:
    try:
        return max(1, min(MAX_ROWS, int(value)))
    except (TypeError, ValueError):
        return default


def _closed_condition() -> ColumnElement[bool]:
    """A lead is closed when its status is a won/lost stage of its project, or a plain won/lost status."""
    closed_stage = (
        select(PipelineStage.id)
        .where(
            PipelineStage.project_id == Lead.project_id,
            PipelineStage.key == Lead.status,
            or_(PipelineStage.is_lost.is_(True), PipelineStage.is_won.is_(True)),
        )
        .exists()
    )
    return or_(closed_stage, func.lower(Lead.status).in_(CLOSED))


Owner = aliased(User)


def _base(db: Session, actor: User, args: dict) -> tuple[list[ColumnElement[bool]], bool]:
    """Visibility rules + the filters the AI asked for. Returns (conditions, sees_anything)."""
    visible = lead_scope_conditions(db, actor)
    if visible is None:
        return [], False
    c: list[ColumnElement[bool]] = list(visible)
    if args.get("search"):
        p = _like(args["search"])
        c.append(or_(Lead.full_name.ilike(p, escape="\\"), Lead.mobile.ilike(p, escape="\\"),
                     Lead.email.ilike(p, escape="\\"), Lead.company_name.ilike(p, escape="\\"),
                     Lead.lead_number.ilike(p, escape="\\")))
    for name, column in (("status", Lead.status), ("priority", Lead.priority)):
        if wanted := _choices(args.get(name)):
            c.append(func.lower(column).in_(wanted))
    if args.get("source"):
        c.append(Lead.lead_source.ilike(_like(args["source"]), escape="\\"))
    if args.get("city"):
        c.append(Lead.city.ilike(_like(args["city"]), escape="\\"))
    if args.get("project"):
        c.append(Lead.project_id.in_(select(Project.id).where(Project.name.ilike(_like(args["project"]), escape="\\"))))
    # "me" adds nothing: what this user may see is already limited above.
    if args.get("owner") and str(args["owner"]).strip().lower() not in ME:
        c.append(Lead.owner_id.in_(select(User.id).where(User.full_name.ilike(_like(args["owner"]), escape="\\"))))
    if (d := _day(args.get("created_from"), "created_from")) is not None:
        c.append(Lead.created_at >= _start(d))
    if (d := _day(args.get("created_to"), "created_to")) is not None:
        c.append(Lead.created_at < _start(d + timedelta(days=1)))
    if args.get("min_expected_value") not in (None, ""):
        try:
            c.append(Lead.expected_value >= Decimal(str(args["min_expected_value"])))
        except ArithmeticError:
            raise ToolError("min_expected_value must be a number.") from None
    if args.get("open_only"):
        c.append(~_closed_condition())
    return c, True


def _lead_row(lead: Lead, owner: str | None, project: str | None) -> dict:
    return {
        "lead_number": lead.lead_number, "name": lead.full_name, "company": lead.company_name,
        "city": lead.city, "status": lead.status, "priority": lead.priority, "source": lead.lead_source,
        "expected_value": _money(lead.expected_value), "order_amount": _money(lead.order_amount),
        "owner": owner, "project": project, "created": _local(lead.created_at),
        "next_followup": _local(lead.next_followup_at), "requirement": _cut(lead.requirement),
    }


def _rows_with_names(stmt: Select) -> Select:
    return (stmt.add_columns(Owner.full_name, Project.name)
            .outerjoin(Owner, Owner.id == Lead.owner_id)
            .outerjoin(Project, Project.id == Lead.project_id))


# ---------------------------------------------------------------------------
# Tools
# ---------------------------------------------------------------------------

def search_leads(db: Session, actor: User, args: dict) -> dict:
    conditions, ok = _base(db, actor, args)
    if not ok:
        return {"total": 0, "leads": [],
                "note": "This user has no leads they are allowed to see."}
    order = {"oldest": Lead.created_at.asc(), "highest_value": Lead.expected_value.desc().nulls_last(),
             "next_followup": Lead.next_followup_at.asc().nulls_last()
             }.get(str(args.get("sort")), desc(Lead.created_at))
    total = int(db.scalar(select(func.count()).select_from(Lead).where(*conditions)) or 0)
    limit = _limit(args.get("limit"))
    rows = db.execute(_rows_with_names(select(Lead)).where(*conditions).order_by(order).limit(limit)).all()
    return {"total": total, "shown": len(rows), "leads": [_lead_row(lead, o, p) for lead, o, p in rows]}


_GROUPS: dict[str, Callable[[], Any]] = {
    "status": lambda: Lead.status,
    "priority": lambda: Lead.priority,
    "source": lambda: func.coalesce(Lead.lead_source, "(no source)"),
    "city": lambda: func.coalesce(Lead.city, "(no city)"),
    "plan_step": lambda: Lead.plan_step,
    "owner": lambda: func.coalesce(Owner.full_name, "(no owner)"),
    "project": lambda: func.coalesce(Project.name, "(no project)"),
    "created_month": lambda: func.to_char(func.timezone("Asia/Kolkata", Lead.created_at), "YYYY-MM"),
    "created_day": lambda: func.to_char(func.timezone("Asia/Kolkata", Lead.created_at), "YYYY-MM-DD"),
}


def lead_stats(db: Session, actor: User, args: dict) -> dict:
    group = str(args.get("group_by") or "status")
    if group not in _GROUPS:
        raise ToolError(f"group_by must be one of: {', '.join(_GROUPS)}.")
    conditions, ok = _base(db, actor, args)
    if not ok:
        return {"total": 0, "groups": []}
    key = _GROUPS[group]().label("value")
    stmt = (select(key, func.count().label("count"), func.sum(Lead.expected_value).label("expected"),
                   func.sum(Lead.order_amount).label("ordered"))
            .select_from(Lead)
            .outerjoin(Owner, Owner.id == Lead.owner_id)
            .outerjoin(Project, Project.id == Lead.project_id)
            .where(*conditions).group_by(key).order_by(desc("count")).limit(30))
    groups = [{"value": v, "count": n, "expected_value": _money(e) or 0.0, "order_amount": _money(o) or 0.0}
              for v, n, e, o in db.execute(stmt).all()]
    total = int(db.scalar(select(func.count()).select_from(Lead).where(*conditions)) or 0)
    # Small models misread long tables, so the leaders are worked out here.
    named = [g for g in groups if not str(g["value"]).startswith("(no ")]
    top = {}
    for field in ("count", "expected_value", "order_amount"):
        best = max(named, key=lambda g, f=field: g[f], default=None)
        if best and best[field]:
            top[f"most_{field}"] = {"value": best["value"], field: best[field]}
    return {"group_by": group, "total": total, "top": top, "groups": groups}


def lead_details(db: Session, actor: User, args: dict) -> dict:
    who = str(args.get("lead") or "").strip()
    if not who:
        raise ToolError("Give a lead number, name or mobile in 'lead'.")
    conditions, ok = _base(db, actor, {"search": who})
    if not ok:
        return {"found": 0}
    rows = db.execute(_rows_with_names(select(Lead)).where(*conditions)
                      .order_by(desc(Lead.created_at)).limit(5)).all()
    if not rows:
        return {"found": 0, "note": f"No visible lead matches '{who}'."}
    if len(rows) > 1:
        return {"found": len(rows), "note": "Several leads match. Ask which one.",
                "matches": [_lead_row(lead, o, p) for lead, o, p in rows]}
    lead, owner, project = rows[0]
    detail = _lead_row(lead, owner, project)
    detail.update({"mobile": lead.mobile, "email": lead.email, "address": _cut(lead.address),
                   "requirement": lead.requirement, "call_summary": lead.call_summary,
                   "plan_step": lead.plan_step, "enquiry_date": str(lead.enquiry_date or "") or None})
    calls = db.execute(select(LeadCall, User.full_name).outerjoin(User, User.id == LeadCall.user_id)
                       .where(LeadCall.lead_id == lead.id).order_by(desc(LeadCall.created_at)).limit(10)).all()
    detail["recent_calls"] = [{"when": _local(c.created_at), "by": by, "outcome": c.outcome,
                               "summary": _cut(c.summary)} for c, by in calls]
    return {"found": 1, "lead": detail}


def followups_due(db: Session, actor: User, args: dict) -> dict:
    today = datetime.now(IST).date()
    start = _day(args.get("date_from"), "date_from") or today
    end = _day(args.get("date_to"), "date_to") or start
    conditions, ok = _base(db, actor, {k: args[k] for k in ("owner", "project", "city") if k in args})
    if not ok:
        return {"total": 0, "leads": []}
    window = and_(Lead.next_followup_at >= _start(start), Lead.next_followup_at < _start(end + timedelta(days=1)))
    if args.get("include_overdue", True):
        window = or_(window, Lead.next_followup_at < _start(today))
    conditions += [Lead.next_followup_at.is_not(None), window, ~_closed_condition()]
    total = db.scalar(select(func.count()).select_from(Lead).where(*conditions)) or 0
    overdue = db.scalar(select(func.count()).select_from(Lead)
                        .where(*conditions, Lead.next_followup_at < _start(today))) or 0
    rows = db.execute(_rows_with_names(select(Lead)).where(*conditions)
                      .order_by(Lead.next_followup_at.asc()).limit(_limit(args.get("limit"), 10))).all()
    out = []
    for lead, o, p in rows:
        row = _lead_row(lead, o, p)
        row["overdue"] = lead.next_followup_at is not None and lead.next_followup_at < _start(today)
        out.append(row)
    return {"from": str(start), "to": str(end), "total": total, "overdue": overdue,
            "due_in_range": total - overdue, "shown": len(out),
            "not_shown": total - len(out), "leads": out}


def recent_calls(db: Session, actor: User, args: dict) -> dict:
    conditions, ok = _base(db, actor, {k: args[k] for k in ("search", "owner", "project") if k in args})
    if not ok:
        return {"total": 0, "calls": []}
    start = _day(args.get("date_from"), "date_from") or (datetime.now(IST).date() - timedelta(days=7))
    end = _day(args.get("date_to"), "date_to") or datetime.now(IST).date()
    call_filters = [LeadCall.created_at >= _start(start), LeadCall.created_at < _start(end + timedelta(days=1))]
    if args.get("outcome"):
        call_filters.append(func.lower(LeadCall.outcome) == str(args["outcome"]).strip().lower())
    Caller = aliased(User)
    rows = db.execute(
        select(LeadCall, Lead.full_name, Lead.lead_number, Caller.full_name)
        .join(Lead, Lead.id == LeadCall.lead_id)
        .outerjoin(Caller, Caller.id == LeadCall.user_id)
        .where(*conditions, *call_filters)
        .order_by(desc(LeadCall.created_at)).limit(_limit(args.get("limit"), 30))).all()
    return {"from": str(start), "to": str(end), "total": len(rows), "calls": [
        {"when": _local(c.created_at), "lead": name, "lead_number": number, "by": by,
         "outcome": c.outcome, "summary": _cut(c.summary)} for c, name, number, by in rows]}


# ---------------------------------------------------------------------------
# What the AI is told about the tools
# ---------------------------------------------------------------------------

TOOLS: dict[str, tuple[Callable[[Session, User, dict], dict], str, dict]] = {
    "search_leads": (search_leads, "Find leads with filters and see their details (newest first by default).", {
        **_FILTERS,
        "sort": {"type": "string", "enum": ["newest", "oldest", "highest_value", "next_followup"]},
        "limit": {"type": "integer", "description": f"How many to show, up to {MAX_ROWS}"},
    }),
    "lead_stats": (lead_stats, "Count leads and add up their value, grouped by one field. Use for "
                   "'how many', 'which … most', totals, trends and comparisons.", {
        "group_by": {"type": "string", "enum": list(_GROUPS)}, **_FILTERS}),
    "lead_details": (lead_details, "Everything about ONE lead, including its recent calls.", {
        "lead": {"type": "string", "description": "Lead number, name or mobile"}}),
    "followups_due": (followups_due, "Reminders: leads with a follow-up (callback) due in a date range "
                      "(today by default), "
                      "plus overdue ones. Won and lost leads are left out.", {
        "date_from": _DATE, "date_to": _DATE,
        "include_overdue": {"type": "boolean"}, "owner": _FILTERS["owner"], "project": _FILTERS["project"],
        "city": _FILTERS["city"], "limit": {"type": "integer"}}),
    "recent_calls": (recent_calls, "Calls logged on leads in a date range (last 7 days by default), "
                     "with outcome and summary.", {
        "date_from": _DATE, "date_to": _DATE, "outcome": {"type": "string"},
        "search": _FILTERS["search"], "owner": _FILTERS["owner"], "project": _FILTERS["project"],
        "limit": {"type": "integer"}}),
}


def tool_specs() -> list[dict]:
    return [{"name": name, "description": desc_,
             "parameters": {"type": "object", "properties": props,
                            **({"required": ["group_by"]} if name == "lead_stats" else {}),
                            **({"required": ["lead"]} if name == "lead_details" else {})}}
            for name, (_, desc_, props) in TOOLS.items()]


def run_tool(db: Session, actor: User, name: str, args: Any) -> dict:
    """Run one tool for this user. Bad arguments come back as {"error": ...} for the AI to fix."""
    if name not in TOOLS:
        return {"error": f"Unknown tool {name!r}."}
    try:
        return TOOLS[name][0](db, actor, args if isinstance(args, dict) else {})
    except ToolError as exc:
        return {"error": str(exc)}
