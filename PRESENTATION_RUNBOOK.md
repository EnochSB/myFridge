# 나만의 냉장고 발표 실행 가이드

## 발표 직전

1. 저장소 루트에서 `scripts\start-presentation-demo.cmd`를 실행합니다.
2. 브라우저에서 `http://localhost:8084`가 열리는지 확인합니다.
3. 발표 자료 `outputs\myfridge-final-presentation.pptx`를 엽니다.
4. 브라우저 탭과 발표 자료만 남기고 다른 창은 닫습니다.

## 60초 데모 동선

1. **현재 재고** — 계란 4개, 우유 1팩, 양파 2개를 보여줍니다.
2. **냉장고 사진 분석 시작** — 약 1초 후 AI 변경 제안으로 이동합니다.
3. **검토 화면** — 계란 수량 증가와 요거트 추가는 선택되어 있고, 사진에 보이지 않은 양파는 선택되지 않은 상태임을 설명합니다.
4. **선택한 변경 2개 적용** — 계란은 6개, 요거트는 1팩이 되고 양파는 2개로 유지되는 결과를 보여줍니다.

## 발표 멘트

> 냉장고 사진 한 장으로 현재 재고와 달라진 항목을 찾습니다. AI가 직접 재고를 바꾸는 대신 변경안을 제안하고, 사용자가 검토한 항목만 저장합니다. 그래서 사진에 안 보였다는 이유로 식재료가 자동 삭제되지 않습니다.

## 사실 관계를 정확히 말하는 문장

> 서버에는 OpenAI 기반 실사진 분석 경로가 구현되어 있습니다. 오늘 현장 데모는 와이파이와 API 응답에 영향을 받지 않도록 같은 검토 흐름에 고정 분석 결과를 사용합니다.

## 문제가 생기면

- 검토 화면 바로 열기: `http://localhost:8084/?stage=review`
- 완료 화면 바로 열기: `http://localhost:8084/?stage=complete`
- 브라우저 새로고침 후에도 안 되면 실행 창에서 `Ctrl+C`를 누른 뒤 `scripts\start-presentation-demo.cmd`를 다시 실행합니다.
- 서버 실행 자체가 어려우면 PPT의 실제 화면 캡처로 제품 흐름을 설명합니다.

## APK 관련

`mobile/eas.json`의 `preview` 프로필은 Android APK를 생성하도록 준비되어 있습니다. 다만 최초 EAS 빌드에는 Expo 계정 로그인이 필요하므로 발표 직전에는 웹 데모를 사용하고, 로그인 가능한 시점에 아래 순서로 빌드합니다.

```powershell
cd mobile
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest build --platform android --profile preview
```
