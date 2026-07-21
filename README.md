# 나만의 냉장고 — Android 데모

`ENGINEERING_PLAN.md`의 첫 데모 범위를 구현한 로컬 우선 냉장고 관리 앱입니다. 사진 분석은 변경 제안만 만들고, 사용자가 검토 화면에서 선택한 항목만 SQLite 재고에 한 번의 트랜잭션으로 반영합니다.

## 현재 구현된 흐름

```text
Expo Android 앱 ── JPEG + Bearer token ──> FastAPI 분석 경계
      │                                         │
      ├─ 앱 전용 사진 폴더                       └─ fixture 감지 결과
      └─ SQLite 재고/스캔/변경 이력 <── 검토 후 선택 적용
```

- 카메라 촬영 또는 갤러리 선택, 최대 변 1600px JPEG 정규화
- 중단 후 재시도 가능한 단일 활성 스캔 상태 머신
- 인식 결과와 현재 재고의 보수적인 reconciliation
- 모두 선택 해제로 시작하는 변경 검토와 원자적 적용
- 재고 직접 추가, `+1`, 소진 처리와 변경 이력
- SecureStore 기반 데모 토큰 저장
- 안정된 API 오류 envelope, 크기·형식·해상도·토큰 검증

## 로컬 실행

Python 3.14, `uv`, Node.js와 Android 에뮬레이터가 필요합니다.

서버 터미널:

```powershell
cd api
Copy-Item .env.example .env
uv sync --all-groups
uv run uvicorn app.main:app --host 0.0.0.0 --reload
```

앱 터미널:

```powershell
cd mobile
Copy-Item .env.example .env
npm.cmd install --legacy-peer-deps
npm.cmd run android
```

앱의 `분석 서버 연결` 화면에서 `로컬 데모 토큰 사용`을 누른 뒤 스캔하면 됩니다. 실제 Android 기기에서는 `EXPO_PUBLIC_API_URL`을 개발 PC의 LAN 주소로 바꾸고 방화벽 접근을 허용해야 합니다.

Android 실기기용 LAN 설정, Expo Go, EAS 내부 배포 APK 절차는 [DEVICE_TEST.md](./DEVICE_TEST.md)에 정리되어 있습니다.

## 데모 시나리오

1. 현재 재고에 `계란 4개`를 직접 추가합니다.
2. 냉장고 사진을 촬영하거나 선택합니다.
3. fixture 분석이 달걀 6개, 우유 1팩, 수량 미상 대파를 반환합니다.
4. 검토 화면에서 원하는 제안만 선택하고 수량을 확인해 적용합니다.
5. 홈에서 갱신된 재고를 확인합니다.

fixture 모드는 실제 사진 픽셀을 분류하지 않고 유효한 JPEG/PNG에 고정 결과를 돌려줍니다. 실제 사진 분석은 아래의 live 설정을 명시적으로 켠 경우에만 호출됩니다.

## 실제 OpenAI 이미지 분석

서버는 OpenAI Responses API의 이미지 입력과 Pydantic 구조화 출력을 사용하는 live analyzer를 포함합니다. 기본 모델은 비용을 우선한 `gpt-5.6-luna`, 이미지 detail은 `high`이며 공급자 자동 재시도는 사용하지 않습니다.

`api/.env`에서 다음 값만 로컬 또는 Cloud Run 서버 환경에 설정하세요. `OPENAI_API_KEY`를 모바일 앱이나 `EXPO_PUBLIC_*` 변수에 넣으면 안 됩니다.

```dotenv
ANALYZER_MODE=live
OPENAI_API_KEY=your-server-side-key
OPENAI_VISION_MODEL=gpt-5.6-luna
OPENAI_IMAGE_DETAIL=high
OPENAI_MAX_OUTPUT_TOKENS=1800
```

API 서버를 띄우기 전에 한 장으로 공급자 연결과 구조화 출력을 확인할 수 있습니다.

```powershell
cd api
uv run python -m scripts.live_smoke C:\path\to\fridge.jpg
```

이 명령은 opt-in이며 일반 테스트나 CI에서는 외부 호출을 만들지 않습니다. live 응답은 `food_key`, 한국어 표시 이름, 정수 또는 null 수량, 단위, confidence, 선택적 bbox로 검증된 뒤에만 앱으로 전달됩니다. 관련 사양은 [OpenAI 이미지 입력 가이드](https://developers.openai.com/api/docs/guides/images-vision)와 [구조화 출력 가이드](https://developers.openai.com/api/docs/guides/structured-outputs)를 기준으로 합니다.

OpenAI 프로젝트에서는 이 데모에 필요한 모델만 허용하고 모델 rate limit과 예산 알림을 낮게 설정하세요. 프로젝트의 월 예산은 알림용 소프트 한도이므로 초과 요청을 자동 차단하지 않습니다. 긴급 중지는 Cloud Run에서 `ANALYZER_MODE=fixture`로 되돌리거나 `OPENAI_API_KEY`를 제거하는 방식으로 운용합니다. 자세한 동작은 [OpenAI 프로젝트 관리 안내](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform)를 참고하세요.

## 검증 명령

```powershell
cd api
uv run pytest -q
uv run ruff check .
uv run ruff format --check .

cd ..\mobile
npm.cmd test
npm.cmd run typecheck
npm.cmd run lint
```

배포 전에는 기본 데모 토큰을 반드시 교체하고 만료 시각을 설정해야 합니다. 모바일의 로컬 토큰 바로가기 역시 공유 빌드에서는 제거해야 합니다.
