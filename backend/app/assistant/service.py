"""Ask the AI assistant: a short loop with the AshGPT /agent endpoint.

    question -> AshGPT picks tools -> they run HERE as this user -> results back
    -> ... (a few rounds) -> AshGPT writes the answer.

Only the rows a tool returns ever leave the CRM, and they are already limited
to what this user is allowed to see.
"""

from __future__ import annotations

import json
import logging
import time
import urllib.error
import urllib.request
from collections import defaultdict, deque
from datetime import datetime
from threading import Lock

from sqlalchemy.orm import Session

from app.assistant.tools import IST, run_tool, tool_specs
from app.common.exceptions import AppError, ErrorCode
from app.core.config import get_settings
from app.users.models import User

log = logging.getLogger("app.assistant")

MAX_ROUNDS = 6               # AshGPT itself forces an answer after 5 tool rounds
MAX_RESULT_CHARS = 12000
TIMEOUT_SECONDS = 120        # one AI step on a local model can take a while

_ROLE_NAMES = {"SUPER_ADMIN": "Super Admin", "BUSINESS_OWNER": "Business Owner",
               "MARKETING": "Marketing", "SALESPERSON": "Salesperson"}


def _unavailable(message: str) -> AppError:
    return AppError(ErrorCode.SERVICE_UNAVAILABLE, message, 503)


def assistant_configured() -> bool:
    s = get_settings()
    return bool(s.ashgpt_url.strip() and s.ashgpt_key.strip())


def _post(path: str, body: dict) -> dict:
    s = get_settings()
    request = urllib.request.Request(
        s.ashgpt_url.rstrip("/") + path,
        data=json.dumps(body, default=str).encode(),
        headers={"Content-Type": "application/json", "X-Service-Key": s.ashgpt_key.strip()},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:  # noqa: S310 - URL from settings
            return json.loads(response.read().decode())
    except urllib.error.HTTPError as exc:
        try:
            detail = json.loads(exc.read().decode()).get("error", "")
        except (ValueError, AttributeError):
            detail = ""
        if exc.code == 401:
            raise _unavailable("The AI assistant key in the CRM settings is wrong.") from None
        if exc.code == 403:
            raise _unavailable("The AI assistant is switched off for this CRM.") from None
        log.warning("AshGPT returned %s: %s", exc.code, detail)
        raise _unavailable(detail or "The AI assistant could not answer right now.") from None
    except (urllib.error.URLError, TimeoutError, OSError):
        raise _unavailable("The AI assistant is offline. Try again later.") from None


def is_online() -> bool:
    if not assistant_configured():
        return False
    try:
        url = get_settings().ashgpt_url.rstrip("/") + "/health"
        with urllib.request.urlopen(url, timeout=3) as response:  # noqa: S310 - URL from settings
            return response.status == 200
    except (urllib.error.URLError, TimeoutError, OSError):
        return False


# ---------------------------------------------------------------------------
# Rate limit: questions per user (in memory, per server process)
# ---------------------------------------------------------------------------

_asked: dict[str, deque[float]] = defaultdict(deque)
_asked_lock = Lock()


def check_rate_limit(user: User) -> None:
    s = get_settings()
    now = time.monotonic()
    with _asked_lock:
        times = _asked[str(user.id)]
        while times and now - times[0] > s.assistant_rate_window_seconds:
            times.popleft()
        if len(times) >= s.assistant_rate_limit:
            raise AppError(ErrorCode.RATE_LIMITED, "Too many questions. Please wait a few minutes.", 429)
        times.append(now)


# ---------------------------------------------------------------------------
# The loop
# ---------------------------------------------------------------------------

def _who(user: User) -> str:
    roles = ", ".join(_ROLE_NAMES.get(link.role.name, link.role.name) for link in user.user_roles) or "User"
    return f"{user.full_name} ({roles})"


def ask(db: Session, user: User, question: str, history: list[dict]) -> dict:
    if not assistant_configured():
        raise _unavailable("The AI assistant is not set up. Add ASHGPT_URL and ASHGPT_KEY to backend/.env.")
    tools = tool_specs()
    context = {"app": "Aadi CRM", "today": datetime.now(IST).strftime("%A %d %B %Y (%Y-%m-%d)"),
               "user": _who(user)}
    steps: list[dict] = []
    used: list[str] = []
    for _ in range(MAX_ROUNDS):
        reply = _post("/agent", {"question": question, "history": history, "tools": tools,
                                 "steps": steps, "context": context})
        if reply.get("type") == "answer":
            return {"answer": str(reply.get("answer") or "").strip() or "I could not find an answer.",
                    "used": used}
        calls = reply.get("calls") or []
        if reply.get("type") != "tool_calls" or not calls:
            break
        results = []
        for call in calls:
            name = str(call.get("name"))
            data = run_tool(db, user, name, call.get("args"))
            used.append(name)
            text = json.dumps(data, ensure_ascii=False, default=str)
            results.append({"id": call.get("id"), "content": text[:MAX_RESULT_CHARS]})
        steps.append({"calls": calls, "results": results})
    raise _unavailable("The AI assistant took too many steps. Try a simpler question.")
