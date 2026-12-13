"""Owner reports: one period, totals, previous period, trend, projects and people."""

from pydantic import BaseModel

from app.kpis.schemas import CompanyOption


class ReportTotals(BaseModel):
    leads: int
    qualified: int
    converted: int
    revenue: float
    avg_deal: float
    conversion: float


class ReportProjectRow(BaseModel):
    project_id: str
    name: str
    leads: int
    qualified: int
    converted: int
    revenue: float
    conversion: float


class ReportPersonRow(BaseModel):
    user_id: str
    name: str
    leads: int
    converted: int
    revenue: float


class ReportTrendPoint(BaseModel):
    label: str
    start: str
    revenue: float
    converted: int


class ReportData(BaseModel):
    date_from: str
    date_to: str
    previous_from: str
    previous_to: str
    company_id: str | None
    company_name: str | None
    bucket: str
    totals: ReportTotals
    previous: ReportTotals
    projects: list[ReportProjectRow]
    people: list[ReportPersonRow]
    trend: list[ReportTrendPoint]
    companies: list[CompanyOption]
