import hmac
from datetime import datetime
from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.errors import ApiProblem
from app.settings import Settings, get_settings

bearer_scheme = HTTPBearer(auto_error=False)


def require_demo_token(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> None:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise ApiProblem(
            status_code=401,
            code="UNAUTHORIZED",
            message="데모 토큰을 입력해 주세요.",
        )

    if not hmac.compare_digest(credentials.credentials, settings.demo_token):
        raise ApiProblem(
            status_code=401,
            code="UNAUTHORIZED",
            message="데모 토큰이 올바르지 않습니다.",
        )

    if settings.demo_token_expires_at:
        try:
            expires_at = datetime.fromisoformat(settings.demo_token_expires_at)
        except ValueError as exc:
            raise RuntimeError("DEMO_TOKEN_EXPIRES_AT must be ISO-8601") from exc
        if expires_at.tzinfo is None:
            raise RuntimeError("DEMO_TOKEN_EXPIRES_AT must include a timezone")
        if datetime.now(tz=expires_at.tzinfo) >= expires_at:
            raise ApiProblem(
                status_code=401,
                code="TOKEN_EXPIRED",
                message="데모 토큰이 만료되었습니다. 새 토큰을 입력해 주세요.",
            )
