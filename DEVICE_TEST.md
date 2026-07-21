# Android 실기기 테스트 준비

현재 PC는 Wi-Fi `10.10.0.175`에 연결되어 있습니다. ADB와 Java는 설치되어 있지 않으므로 첫 검증은 Expo Go, 최종 검증은 EAS 내부 배포 APK를 사용합니다.

## 1. Expo Go로 빠르게 검증

휴대폰에 최신 Expo Go를 설치하고 PC와 동일한 Wi-Fi에 연결합니다. 게스트 Wi-Fi, 회사망의 단말 격리, VPN은 휴대폰에서 PC로의 접근을 막을 수 있습니다.

저장소 루트에서 현재 LAN 주소로 모바일 설정을 생성합니다.

```powershell
.\scripts\prepare-device-test.cmd
```

자동 감지가 잘못되면 주소를 직접 지정합니다.

```powershell
.\scripts\prepare-device-test.cmd -ApiHost 10.10.0.175
```

서버 터미널:

```powershell
cd api
$env:UV_CACHE_DIR='..\.uv-cache'
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

모바일 터미널:

```powershell
cd mobile
npx.cmd expo start --lan --clear
```

Android Expo Go에서 QR 코드를 스캔합니다. 앱의 `분석 서버 연결` 화면에서 다음을 확인합니다.

1. 현재 API 주소가 `http://10.10.0.175:8000`인지 확인합니다.
2. `서버 연결 테스트`가 성공하는지 확인합니다.
3. `로컬 데모 토큰 사용`을 누릅니다.
4. 먼저 fixture 모드로 카메라·검토·SQLite 저장·재시작 흐름을 검증합니다.
5. 이후 `api/.env`에 `ANALYZER_MODE=live`와 `OPENAI_API_KEY`를 설정해 실모델 흐름을 검증합니다.

주소가 예전 값이면 Expo 개발 서버를 종료한 후 `--clear`로 다시 시작해야 합니다. `/health`가 PC에서는 열리지만 휴대폰에서 실패하면 Windows 방화벽에서 Python을 개인 네트워크에 허용하고 두 기기가 같은 서브넷인지 확인합니다.

## 2. EAS 내부 배포 APK

최종 실기기 검증은 설치 가능한 APK로 수행합니다. `mobile/eas.json`의 `preview` 프로필은 `distribution: internal`, `buildType: apk`, `environment: preview`로 설정되어 있습니다.

APK에는 로컬 `.env.local`이 업로드되지 않습니다. 먼저 HTTPS로 배포된 API 주소를 EAS의 preview 환경에 공개 설정값으로 등록해야 합니다. Bearer 토큰이나 OpenAI 키는 등록하지 않습니다.

```powershell
cd mobile
npx.cmd eas-cli@latest login
npx.cmd eas-cli@latest init
npx.cmd eas-cli@latest env:create --name EXPO_PUBLIC_API_URL --value https://YOUR-CLOUD-RUN-URL --environment preview --visibility plaintext
npx.cmd eas-cli@latest build --platform android --profile preview
```

빌드가 끝나면 EAS가 제공하는 URL을 휴대폰에서 열어 APK를 설치합니다. Android 설정에서 해당 브라우저의 `알 수 없는 앱 설치`를 한 번 허용해야 할 수 있습니다. 내부 배포 링크는 기본적으로 링크를 아는 사람이 열 수 있으므로 Expo 프로젝트 설정에서 인증 없는 접근을 끄는 것을 권장합니다.

ADB 설치나 logcat이 필요해질 때만 Android SDK Platform Tools를 추가합니다. 로컬 Gradle 빌드는 Java/Android SDK까지 필요하지만 EAS Cloud Build 경로에는 로컬 Java가 필요하지 않습니다.

## 3. 실행 순서

구체적인 권한 거부, 오프라인 재시도, 프로세스 종료 복구, 사진 삭제 검증은 [RELEASE_CHECKLIST.md](./RELEASE_CHECKLIST.md) 순서대로 수행합니다. fixture와 live 결과를 구분해서 기록하고, 실패 항목은 기기 모델·Android 버전·재현 단계와 함께 남깁니다.
