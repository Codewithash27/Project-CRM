"""Reports HTTP route for business owners and admins."""

import uuid
from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.auth.dependencies import require_permission
from app.common.responses import ApiResponse, error_responses
from app.core.database import get_db
from app.reports.schemas import ReportData
from app.reports.service import build_report
from app.users.models import User

router = APIRouter()


@router.get(
    "",
    response_model=ApiResponse[ReportData],
    summary="Business report for a date range",
    description=(
        "Leads, qualified, converted and revenue for one business in a date range, "
        "with the previous period, a revenue trend, each project and each salesperson. "
        "Business owners see their own business; super admins choose one."
    ),
    responses=error_responses(401, 403, 422),
)
def get_report(
    actor: User = Depends(require_permission("reports.read")),
    db: Session = Depends(get_db),
    company_id: uuid.UUID | None = Query(default=None),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
) -> ApiResponse[ReportData]:
    return ApiResponse(
        data=build_report(db, actor=actor, company_id=company_id, date_from=date_from, date_to=date_to),
        message="Success",
    )
