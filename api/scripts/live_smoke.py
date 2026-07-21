import argparse
import asyncio
import json
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

from app.analyzers import AnalyzerFailure, LiveAnalyzer
from app.main import validate_image
from app.models import AnalyzeMetadata
from app.settings import Settings


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run one opt-in OpenAI fridge-image analysis without starting the API server."
    )
    parser.add_argument("image", type=Path, help="Path to a local JPEG or PNG fridge photo")
    return parser.parse_args()


async def run(image_path: Path) -> int:
    settings = Settings(analyzer_mode="live")
    if settings.openai_api_key is None:
        print("OPENAI_API_KEY is not configured in api/.env or the process environment.")
        return 2
    if not image_path.is_file():
        print(f"Image does not exist: {image_path}")
        return 2

    image_bytes = image_path.read_bytes()
    content_type = "image/png" if image_path.suffix.lower() == ".png" else "image/jpeg"
    validate_image(image_bytes, content_type, settings)
    metadata = AnalyzeMetadata(
        scan_id=uuid4(),
        captured_at=datetime.now(UTC),
        client_version="live-smoke-1",
        schema_version=1,
    )

    try:
        result = await LiveAnalyzer(settings).analyze(image_bytes, metadata)
    except AnalyzerFailure as error:
        print(
            json.dumps(
                {
                    "ok": False,
                    "code": error.code,
                    "message": error.message,
                    "retryable": error.retryable,
                },
                ensure_ascii=False,
                indent=2,
            )
        )
        return 1

    print(
        json.dumps(
            {
                "ok": True,
                "model_version": result.model_version,
                "detections": [item.model_dump(mode="json") for item in result.detections],
                "warnings": result.warnings,
            },
            ensure_ascii=False,
            indent=2,
        )
    )
    return 0


def main() -> None:
    raise SystemExit(asyncio.run(run(parse_args().image)))


if __name__ == "__main__":
    main()
