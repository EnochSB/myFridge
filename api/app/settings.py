from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    analyzer_mode: Literal["fixture", "live"] = "fixture"
    demo_token: str = Field(default="demo-myfridge-token", min_length=8)
    demo_token_expires_at: str | None = None
    max_image_bytes: int = Field(default=4 * 1024 * 1024, ge=1)
    max_image_edge: int = Field(default=4096, ge=256)
    provider_timeout_seconds: int = Field(default=25, ge=1, le=60)
    openai_api_key: SecretStr | None = None
    openai_vision_model: str = Field(default="gpt-5.6-luna", min_length=1, max_length=80)
    openai_image_detail: Literal["low", "high"] = "high"
    openai_max_output_tokens: int = Field(default=1800, ge=256, le=8000)

    @field_validator("openai_api_key", mode="before")
    @classmethod
    def empty_openai_key_is_unconfigured(cls, value):
        if isinstance(value, str) and not value.strip():
            return None
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
