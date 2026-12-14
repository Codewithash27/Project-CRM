"""Team board request and response schemas."""

import uuid
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.common.mobile import normalize_mobile


def _collapse(value: str) -> str:
    return " ".join(value.split())


class TeamProject(BaseModel):
    id: str
    name: str
    code: str
    company_id: str
    company_name: str


class TeamPerson(BaseModel):
    id: str
    full_name: str
    email: str
    mobile: str | None
    role: str
    company_id: str | None
    company_name: str | None
    role_id: str | None = None
    works_leads: bool = False


class TeamRoleOption(BaseModel):
    """A role the owner may give a team member: Salesperson or one of the business's custom roles."""

    id: str
    name: str
    is_system: bool


class TeamAssignment(BaseModel):
    project_id: str
    user_id: str


class TeamLeadCount(BaseModel):
    project_id: str
    user_id: str
    count: int


class TeamCompany(BaseModel):
    id: str
    name: str


class TeamBoardData(BaseModel):
    mode: Literal["platform", "owner"]
    companies: list[TeamCompany]
    projects: list[TeamProject]
    people: list[TeamPerson]
    assignments: list[TeamAssignment]
    lead_counts: list[TeamLeadCount]
    viewer: TeamPerson
    roles: list[TeamRoleOption] = Field(default_factory=list)


class SetAssignmentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    project_id: uuid.UUID
    user_id: uuid.UUID
    assigned: bool


class CreateSalespersonRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=8, max_length=128)
    mobile: str = Field(min_length=8, max_length=20)
    role_id: uuid.UUID | None = None

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = _collapse(value)
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        return value.strip().lower()

    @field_validator("mobile")
    @classmethod
    def clean_mobile(cls, value: str) -> str:
        cleaned = normalize_mobile(value)
        if cleaned is None:
            raise ValueError("Mobile number must be 10 or 12 digits.")
        return cleaned


class UpdateSalespersonRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: str = Field(min_length=2, max_length=120)
    mobile: str = Field(min_length=8, max_length=20)
    role_id: uuid.UUID | None = None

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = _collapse(value)
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned

    @field_validator("mobile")
    @classmethod
    def clean_mobile(cls, value: str) -> str:
        cleaned = normalize_mobile(value)
        if cleaned is None:
            raise ValueError("Mobile number must be 10 or 12 digits.")
        return cleaned


class UpdateOwnMobileRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mobile: str = Field(min_length=8, max_length=20)

    @field_validator("mobile")
    @classmethod
    def clean_mobile(cls, value: str) -> str:
        cleaned = normalize_mobile(value)
        if cleaned is None:
            raise ValueError("Mobile number must be 10 or 12 digits.")
        return cleaned


class MoveLeadsRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    project_id: uuid.UUID
    from_user_id: uuid.UUID
    to_user_id: uuid.UUID
    which: Literal["all"] = "all"


class MoveLeadsResult(BaseModel):
    moved: int
    project_assigned: bool = False
