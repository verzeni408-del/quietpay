# QuietPay architecture

Single static page, zero backend. Everything a judge sees runs in the browser
with the official `@anomaorg/anoma-app-sdk` v2.0.1 (esbuild bundle, ~190 KB).

```
index.html        UI: 8 sections, mobile-first, no framework
src/app.js        all logic (~520 lines, sectioned + commented)
bundle.js         built artifact served by GitHub Pages
tests/e2e.mjs     Playwright end-to-end (judge demo, payslip, RBAC)
screenshots/      desktop + mobile captures from the e2e run
```

## Trust boundaries
- **Device**: keyring, vault (passphrase AES-GCM or WebAuthn-PRF passkey),
  nullifier registry, revocation list. Keys never leave it.
- **Public**: PayAddress, payment links, ciphertext memos, selective receipts,
  k≥5 aggregates. None of these reveal a salary.
- **AnomaPay backend (Heliax)**: shielded settlement mint→transfer→burn on
  BNB Chain (chainId 56). Isolated integration point; needs issued
  credentials. The demo never fakes a transfer.

## Cryptographic pieces (all real, all local)
| Piece | Construction |
|---|---|
| Identity | SDK `createUserKeyring()` → 135-byte PayAddress, CRC32 checksum |
| Memo | secp256k1 ECDH → SHA-256 → SDK `encryptJson` (AES-GCM) |
| Receipt | per-field salted SHA-256 commitments + secp256k1 signature by the encryption key inside the PayAddress |
| Payslip credential | signed JSON, 90-day expiry, local revocation list checked at verify |
| Anti-double-pay | payment nullifier `sha256(period‖worker‖amount‖employer)`, spent-nullifier registry rejects re-sealing |
| Reporting | cohort suppression: aggregates only when workers ≥ k=5 |
| Vault | AES-GCM under passphrase hash or WebAuthn PRF output; encrypted backup export/import |

## Roles (RBAC demo)
Employer (seal, payslips, aggregates) · Payroll admin (prepare, cannot seal) ·
Worker (own identity/receipts) · Auditor (verify + k≥5 aggregates only).
UI-level gating in this local demo; production enforcement is key custody —
only the employer's keyring can seal/sign.
