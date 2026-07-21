from dataclasses import dataclass

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


@dataclass(slots=True)
class ApiProblem(Exception):
    status_code: int
    code: str
    message: str
    retryable: bool = False


def error_payload(request: Request, problem: ApiProblem) -> dict[str, object]:
    return {
        "error": {
            "code": problem.code,
            "message": problem.message,
            "retryable": problem.retryable,
            "request_id": request.state.request_id,
        }
    }


async def api_problem_handler(request: Request, exc: ApiProblem) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content=error_payload(request, exc),
    )


async def validation_error_handler(request: Request, _exc: RequestValidationError) -> JSONResponse:
    problem = ApiProblem(
        status_code=400,
        code="INVALID_REQUEST",
        message="요청 형식을 확인해 주세요.",
    )
    return JSONResponse(status_code=400, content=error_payload(request, problem))
