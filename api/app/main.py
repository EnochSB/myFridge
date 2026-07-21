import hashlib
import io
import json
import uuid
from typing import Annotated

from fastapi import Depends, FastAPI, File, Form, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from PIL import Image, UnidentifiedImageError
from pydantic import ValidationError

from app.analyzers import AnalyzerFailure, build_analyzer
from app.auth import require_demo_token
from app.errors import ApiProblem, api_problem_handler, validation_error_handler
from app.models import AnalyzeMetadata, AnalyzeResponse, ErrorResponse
from app.settings import Settings, get_settings

app = FastAPI(
    title="myFridge Analysis API",
    version="0.1.0",
    description="Stateless image analysis boundary for the myFridge demo.",
)
app.add_exception_handler(ApiProblem, api_problem_handler)
app.add_exception_handler(RequestValidationError, validation_error_handler)


@app.middleware("http")
async def attach_request_id(request: Request, call_next):
    request.state.request_id = str(uuid.uuid4())
    response = await call_next(request)
    response.headers["X-Request-Id"] = request.state.request_id
    return response


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


def parse_metadata(raw_metadata: str) -> AnalyzeMetadata:
    try:
        return AnalyzeMetadata.model_validate(json.loads(raw_metadata))
    except (json.JSONDecodeError, ValidationError) as exc:
        raise ApiProblem(
            status_code=400,
            code="INVALID_METADATA",
            message="사진 정보 형식을 확인해 주세요.",
        ) from exc


def validate_image(content: bytes, content_type: str | None, settings: Settings) -> None:
    if content_type not in {"image/jpeg", "image/png"}:
        raise ApiProblem(
            status_code=415,
            code="UNSUPPORTED_MEDIA_TYPE",
            message="JPEG 또는 PNG 사진을 선택해 주세요.",
        )
    if not content:
        raise ApiProblem(
            status_code=415,
            code="INVALID_IMAGE",
            message="사진 파일을 읽을 수 없습니다.",
        )
    try:
        with Image.open(io.BytesIO(content)) as image:
            image.verify()
        with Image.open(io.BytesIO(content)) as image:
            width, height = image.size
            image_format = image.format
    except (UnidentifiedImageError, OSError, SyntaxError) as exc:
        raise ApiProblem(
            status_code=415,
            code="INVALID_IMAGE",
            message="사진 파일을 읽을 수 없습니다.",
        ) from exc

    if image_format not in {"JPEG", "PNG"}:
        raise ApiProblem(
            status_code=415,
            code="UNSUPPORTED_MEDIA_TYPE",
            message="JPEG 또는 PNG 사진을 선택해 주세요.",
        )
    if max(width, height) > settings.max_image_edge:
        raise ApiProblem(
            status_code=413,
            code="IMAGE_DIMENSIONS_TOO_LARGE",
            message="사진 해상도가 너무 큽니다.",
        )


@app.post(
    "/v1/scans/analyze",
    response_model=AnalyzeResponse,
    responses={
        400: {"model": ErrorResponse},
        401: {"model": ErrorResponse},
        413: {"model": ErrorResponse},
        415: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
        502: {"model": ErrorResponse},
        503: {"model": ErrorResponse},
        504: {"model": ErrorResponse},
    },
    dependencies=[Depends(require_demo_token)],
)
async def analyze_scan(
    image: Annotated[UploadFile, File()],
    metadata: Annotated[str, Form()],
    settings: Annotated[Settings, Depends(get_settings)],
) -> AnalyzeResponse:
    parsed_metadata = parse_metadata(metadata)
    content = await image.read(settings.max_image_bytes + 1)
    if len(content) > settings.max_image_bytes:
        raise ApiProblem(
            status_code=413,
            code="IMAGE_TOO_LARGE",
            message="사진 크기를 줄인 뒤 다시 시도해 주세요.",
        )
    validate_image(content, image.content_type, settings)

    analyzer = build_analyzer(settings)
    try:
        result = await analyzer.analyze(content, parsed_metadata)
    except AnalyzerFailure as exc:
        raise ApiProblem(
            status_code=exc.status_code,
            code=exc.code,
            message=exc.message,
            retryable=exc.retryable,
        ) from exc

    return AnalyzeResponse(
        scan_id=parsed_metadata.scan_id,
        image_sha256=hashlib.sha256(content).hexdigest(),
        model_version=result.model_version,
        detections=result.detections,
        warnings=result.warnings,
    )
