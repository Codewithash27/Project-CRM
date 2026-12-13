"""AI assistant endpoints: the floating chat bubble calls these."""

from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.assistant import service
from app.auth.dependencies import get_current_user, require_permission
from app.common.responses import ApiResponse, error_responses
from app.core.database import get_db
from app.users.models import User

router = APIRouter()


class HistoryItem(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=1000)
    history: list[HistoryItem] = Field(default_factory=list, max_length=12)


class AskData(BaseModel):
    answer: str
    used: list[str]


class StatusData(BaseModel):
    enabled: bool
    online: bool


@router.get("/status", response_model=ApiResponse[StatusData], summary="Is the AI assistant available?",
            responses=error_responses(401))
def get_status(user: User = Depends(get_current_user)) -> ApiResponse[StatusData]:
    return ApiResponse(data=StatusData(enabled=service.assistant_configured(), online=service.is_online()),
                       message="Success")


@router.post(
    "/ask",
    response_model=ApiResponse[AskData],
    summary="Ask the AI assistant about your CRM data",
    description="The AI only reads leads, follow-ups and calls this user is allowed to see. It cannot change data.",
    responses=error_responses(401, 403, 422, 429, 503),
)
def post_ask(
    payload: AskRequest,
    user: User = Depends(require_permission("assistant.use")),
    db: Session = Depends(get_db),
) -> ApiResponse[AskData]:
    service.check_rate_limit(user)
    history = [item.model_dump() for item in payload.history]
    result = service.ask(db, user, payload.question.strip(), history)
    return ApiResponse(data=AskData(**result), message="Success")
