import base64
from datetime import UTC, datetime
from types import SimpleNamespace
from typing import cast
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx
import openai
import pytest
from openai import AsyncOpenAI

from app.analyzers import AnalyzerFailure, LiveAnalysis, LiveAnalyzer, image_media_type
from app.models import AnalyzeMetadata, Detection
from app.settings import Settings


def metadata() -> AnalyzeMetadata:
    return AnalyzeMetadata(
        scan_id=uuid4(),
        captured_at=datetime.now(UTC),
        client_version="test",
        schema_version=1,
    )


def settings(**overrides) -> Settings:
    return Settings(
        analyzer_mode="live",
        demo_token="test-demo-token",
        openai_api_key="test-openai-key",
        **overrides,
    )


def test_blank_openai_key_is_treated_as_unconfigured() -> None:
    assert Settings(openai_api_key="").openai_api_key is None


def test_live_analyzer_preserves_validated_image_media_type() -> None:
    assert image_media_type(b"\x89PNG\r\n\x1a\nrest") == "image/png"
    assert image_media_type(b"\xff\xd8\xffrest") == "image/jpeg"


def fake_client(*, result=None, error: Exception | None = None) -> tuple[AsyncOpenAI, AsyncMock]:
    parse = AsyncMock(return_value=result, side_effect=error)
    client = SimpleNamespace(responses=SimpleNamespace(parse=parse))
    return cast(AsyncOpenAI, client), parse


@pytest.mark.asyncio
async def test_live_analyzer_sends_private_structured_vision_request() -> None:
    parsed = LiveAnalysis(
        detections=[
            Detection(
                food_key="egg",
                display_name="달걀",
                raw_name="달걀",
                observed_quantity=6,
                unit_kind="count",
                confidence=0.93,
                bbox=(0.1, 0.2, 0.4, 0.6),
            )
        ],
        warnings=[],
    )
    response = SimpleNamespace(
        output_parsed=parsed,
        output=[],
        model="gpt-5.6-luna-2026-06-01",
    )
    client, parse = fake_client(result=response)

    result = await LiveAnalyzer(settings(), client=client).analyze(b"jpeg-bytes", metadata())

    assert result.model_version == "gpt-5.6-luna-2026-06-01/fridge-inventory-v1"
    assert result.detections[0].food_key == "egg"
    request = parse.await_args.kwargs
    assert request["model"] == "gpt-5.6-luna"
    assert request["text_format"] is LiveAnalysis
    assert request["store"] is False
    image = request["input"][0]["content"][1]
    assert image["detail"] == "high"
    assert base64.b64decode(image["image_url"].split(",", 1)[1]) == b"jpeg-bytes"


@pytest.mark.asyncio
async def test_live_analyzer_requires_api_key_only_when_called() -> None:
    analyzer = LiveAnalyzer(
        Settings(analyzer_mode="live", demo_token="test-demo-token", openai_api_key=None)
    )

    with pytest.raises(AnalyzerFailure) as caught:
        await analyzer.analyze(b"jpeg-bytes", metadata())

    assert caught.value.code == "PROVIDER_UNAVAILABLE"
    assert caught.value.status_code == 503


def status_error(error_type, status_code: int):
    request = httpx.Request("POST", "https://api.openai.com/v1/responses")
    response = httpx.Response(status_code, request=request)
    return error_type("provider error", response=response, body=None)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("provider_error", "code", "status_code", "retryable"),
    [
        (
            openai.APITimeoutError(httpx.Request("POST", "https://api.openai.com/v1/responses")),
            "ANALYSIS_TIMEOUT",
            504,
            True,
        ),
        (status_error(openai.RateLimitError, 429), "PROVIDER_RATE_LIMITED", 429, True),
        (status_error(openai.AuthenticationError, 401), "PROVIDER_UNAVAILABLE", 503, False),
        (
            openai.APIConnectionError(
                request=httpx.Request("POST", "https://api.openai.com/v1/responses")
            ),
            "PROVIDER_UNAVAILABLE",
            503,
            True,
        ),
        (status_error(openai.InternalServerError, 500), "PROVIDER_UNAVAILABLE", 503, True),
        (status_error(openai.BadRequestError, 400), "INVALID_MODEL_OUTPUT", 502, False),
    ],
)
async def test_live_analyzer_maps_provider_failures(
    provider_error: Exception,
    code: str,
    status_code: int,
    retryable: bool,
) -> None:
    client, _ = fake_client(error=provider_error)

    with pytest.raises(AnalyzerFailure) as caught:
        await LiveAnalyzer(settings(), client=client).analyze(b"jpeg-bytes", metadata())

    assert caught.value.code == code
    assert caught.value.status_code == status_code
    assert caught.value.retryable is retryable


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("output", "expected_code"),
    [
        ([], "INVALID_MODEL_OUTPUT"),
        ([SimpleNamespace(content=[SimpleNamespace(type="refusal")])], "PROVIDER_REFUSED"),
    ],
)
async def test_live_analyzer_rejects_missing_or_refused_output(output, expected_code: str) -> None:
    response = SimpleNamespace(output_parsed=None, output=output, model="gpt-5.6-luna")
    client, _ = fake_client(result=response)

    with pytest.raises(AnalyzerFailure) as caught:
        await LiveAnalyzer(settings(), client=client).analyze(b"jpeg-bytes", metadata())

    assert caught.value.code == expected_code
    assert caught.value.status_code == 502
