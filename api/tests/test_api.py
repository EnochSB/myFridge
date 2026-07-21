import io
import json
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.main import app
from app.settings import Settings, get_settings


def jpeg_bytes() -> bytes:
    output = io.BytesIO()
    Image.new("RGB", (640, 480), color=(226, 236, 218)).save(output, format="JPEG")
    return output.getvalue()


def metadata() -> str:
    return json.dumps(
        {
            "scan_id": str(uuid4()),
            "captured_at": datetime.now(UTC).isoformat(),
            "client_version": "0.1.0",
            "schema_version": 1,
        }
    )


@pytest.fixture
def client():
    app.dependency_overrides[get_settings] = lambda: Settings(
        analyzer_mode="fixture",
        demo_token="test-demo-token",
    )
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def auth(token: str = "test-demo-token") -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_health_does_not_require_auth(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_analyze_returns_valid_fixture_contract(client: TestClient) -> None:
    response = client.post(
        "/v1/scans/analyze",
        headers=auth(),
        files={"image": ("fridge.jpg", jpeg_bytes(), "image/jpeg")},
        data={"metadata": metadata()},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["schema_version"] == 1
    assert len(body["image_sha256"]) == 64
    assert body["model_version"] == "fixture-v1"
    assert {item["food_key"] for item in body["detections"]} == {
        "egg",
        "milk",
        "green_onion",
    }
    assert response.headers["X-Request-Id"]


@pytest.mark.parametrize("token", [None, "wrong-token"])
def test_analyze_rejects_missing_or_wrong_token(client: TestClient, token: str | None) -> None:
    headers = {} if token is None else auth(token)
    response = client.post(
        "/v1/scans/analyze",
        headers=headers,
        files={"image": ("fridge.jpg", jpeg_bytes(), "image/jpeg")},
        data={"metadata": metadata()},
    )
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHORIZED"


def test_analyze_rejects_expired_token() -> None:
    app.dependency_overrides[get_settings] = lambda: Settings(
        analyzer_mode="fixture",
        demo_token="test-demo-token",
        demo_token_expires_at=(datetime.now(UTC) - timedelta(minutes=1)).isoformat(),
    )
    with TestClient(app) as test_client:
        response = test_client.post(
            "/v1/scans/analyze",
            headers=auth(),
            files={"image": ("fridge.jpg", jpeg_bytes(), "image/jpeg")},
            data={"metadata": metadata()},
        )
    app.dependency_overrides.clear()
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "TOKEN_EXPIRED"


def test_analyze_rejects_bad_metadata_before_analysis(client: TestClient) -> None:
    response = client.post(
        "/v1/scans/analyze",
        headers=auth(),
        files={"image": ("fridge.jpg", jpeg_bytes(), "image/jpeg")},
        data={"metadata": '{"scan_id":"not-a-uuid"}'},
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_METADATA"


def test_analyze_rejects_spoofed_image(client: TestClient) -> None:
    response = client.post(
        "/v1/scans/analyze",
        headers=auth(),
        files={"image": ("fridge.jpg", b"not really an image", "image/jpeg")},
        data={"metadata": metadata()},
    )
    assert response.status_code == 415
    assert response.json()["error"]["code"] == "INVALID_IMAGE"


def test_live_mode_has_explicit_unconfigured_error() -> None:
    app.dependency_overrides[get_settings] = lambda: Settings(
        analyzer_mode="live",
        demo_token="test-demo-token",
    )
    with TestClient(app) as test_client:
        response = test_client.post(
            "/v1/scans/analyze",
            headers=auth(),
            files={"image": ("fridge.jpg", jpeg_bytes(), "image/jpeg")},
            data={"metadata": metadata()},
        )
    app.dependency_overrides.clear()
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "PROVIDER_UNAVAILABLE"
