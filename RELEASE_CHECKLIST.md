# Android Demo Release Checklist

Run this checklist on the exact Android device and APK used for the demo. Automated checks do not cover camera permissions, SecureStore, native SQLite persistence, or process-kill recovery.

## Build gate

- [ ] API `pytest`, Ruff check, and Ruff format check pass.
- [ ] Mobile Jest, TypeScript, ESLint, and Expo dependency checks pass.
- [ ] EAS preview APK builds from `mobile/eas.json`.
- [ ] The deployed API `/health` endpoint returns `{"status":"ok"}`.
- [ ] The shared demo token differs from `demo-myfridge-token` and has an expiry.
- [ ] The OpenAI project allows only the selected vision model and has conservative model rate limits.
- [ ] Budget alerts are configured, and the operator knows they are soft alerts rather than a hard cap.
- [ ] The operator has tested the kill switch: `ANALYZER_MODE=fixture` or removal of `OPENAI_API_KEY`.

## Clean-install device flow

- [ ] Install the preview APK on the presentation Android device.
- [ ] Enter the provisioned token and confirm it survives an app restart.
- [ ] Deny camera permission once, then recover and grant it.
- [ ] Select a gallery photo as a fallback.
- [ ] Complete a scan, leave one proposal unselected, edit one quantity, and apply.
- [ ] Confirm only selected changes appear in inventory.
- [ ] Tap `+1` and `소진`, then relaunch and confirm persistence.

## Recovery and privacy

- [ ] Go offline during analysis, reconnect, and retry the retained photo.
- [ ] Kill the app while analyzing; relaunch and retry the interrupted scan.
- [ ] Kill the app on the review screen; relaunch and resume the scan.
- [ ] Discard a scan and verify its photo is no longer retained after relaunch.
- [ ] Confirm logs contain no bearer token, photo bytes, or inventory values.
- [ ] Record the fixture fallback demo separately from the live-provider demo.

Any failed item blocks the demo release until it is fixed or explicitly accepted with an owner and a deadline.
