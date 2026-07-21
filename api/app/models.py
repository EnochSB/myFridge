from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class AnalyzeMetadata(BaseModel):
    model_config = ConfigDict(extra="forbid")

    scan_id: UUID
    captured_at: datetime
    client_version: str = Field(min_length=1, max_length=40)
    schema_version: Literal[1]

    @field_validator("captured_at")
    @classmethod
    def captured_at_must_include_timezone(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            raise ValueError("captured_at must include a timezone")
        return value


class Detection(BaseModel):
    model_config = ConfigDict(extra="forbid")

    food_key: str = Field(pattern=r"^[a-z0-9][a-z0-9:_-]{0,63}$")
    display_name: str = Field(min_length=1, max_length=80)
    raw_name: str = Field(min_length=1, max_length=120)
    observed_quantity: int | None = Field(default=None, ge=0, le=999)
    unit_kind: Literal["count", "package"]
    confidence: float = Field(ge=0, le=1)
    bbox: tuple[float, float, float, float] | None = None

    @field_validator("bbox")
    @classmethod
    def validate_bbox(
        cls, value: tuple[float, float, float, float] | None
    ) -> tuple[float, float, float, float] | None:
        if value is None:
            return value
        left, top, right, bottom = value
        if not all(0 <= coordinate <= 1 for coordinate in value):
            raise ValueError("bbox coordinates must be normalized")
        if left >= right or top >= bottom:
            raise ValueError("bbox must have positive area")
        return value


class AnalyzeResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    schema_version: Literal[1] = 1
    scan_id: UUID
    image_sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    model_version: str = Field(min_length=1, max_length=120)
    detections: list[Detection]
    warnings: list[str] = Field(default_factory=list)


class ErrorDetail(BaseModel):
    code: str
    message: str
    retryable: bool
    request_id: str


class ErrorResponse(BaseModel):
    error: ErrorDetail
