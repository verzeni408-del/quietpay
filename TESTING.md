# Testing

`node tests/e2e.mjs` (Playwright-core + local Chromium, static server):
judge demo end-to-end, double-pay nullifier block, k≥5 aggregate, receipt
field hiding, memo ciphertext, payslip issue→verify→revoke→reject, auditor
RBAC refusal, desktop + mobile screenshots. Latest run: **8/8 PASS, 0 page
errors** (28 Dec 2026). Earlier rounds additionally covered CSV import,
payment-link banner, receipt tamper detection, vault backup round-trip and
passkey graceful-fail headless (15/15).
