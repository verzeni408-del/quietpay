# QuietPay — security & privacy model

QuietPay is a static, client-only app. There is no QuietPay server, no
account system, and no analytics. Everything below runs in the user's
browser; the only network fetch is the page itself.

## Assets and where they live

| Asset | Where it exists | Protection |
|---|---|---|
| AnomaPay keyring (authority / discovery / encryption / nullifier keys) | Browser memory; optionally localStorage vault | AES-GCM via SDK `encryptJson`, key = SHA-256(passphrase) or SHA-256(WebAuthn PRF output) |
| PayAddress (135 bytes, CRC32) | Shareable by design | Contains only public keys + nullifier commitment; checksum catches typos before payment |
| Payment memo (amount + text) | Ciphertext only, wherever the user pastes it | ECDH(secp256k1) between encryption keys → SHA-256 → AES-GCM (`encryptJson`) |
| Payroll batch file | Downloaded file | AES-GCM under the employer's storage key; amounts unreadable in the file |
| Selective-disclosure receipt | JSON the owner shares | Per-field salted SHA-256 commitments + secp256k1 signature by the encryption key inside the PayAddress |
| Vault backup file | Downloaded file | AES-GCM under passphrase; useless without it |

## Threat model

**In scope — QuietPay defends against:**

1. **Public-chain salary tracing.** Payments are addressed to a PayAddress,
   not a reusable EOA; memos are encrypted end-to-end. An observer of the
   ciphertext or the payment link learns no amount, memo, or counterparty.
2. **Wrong-address payments.** Every address entry point (memo, payroll,
   CSV import, payment link) runs the SDK's `isValidPayAddress` checksum
   validation; invalid addresses are refused or flagged, never paid.
3. **Spreadsheet payroll leaks.** CSV import validates each row and reports
   bad lines instead of silently including them; the exported payroll file
   is encrypted, so forwarding the file does not forward the salaries.
4. **Over-disclosure to accountants/auditors.** Receipts reveal only the
   fields the owner selects. Hidden fields are salted hash commitments —
   they cannot be read or brute-forced from the receipt, and altering a
   disclosed field breaks both the commitment and the signature.
5. **Device loss / vault theft (at rest).** The saved vault and backup are
   AES-GCM ciphertext. With a passkey vault, the decryption key is derived
   from the authenticator's PRF output, which never leaves the device and
   requires user verification (fingerprint/face/PIN).

**Out of scope — honest limits:**

- **Shielded on-chain settlement** (mint → transfer → burn on BNB Chain)
  needs Anoma backend/indexer credentials from Heliax. The integration
  point is isolated; the demo never fakes a transfer.
- **Endpoint compromise.** Malware or a malicious browser extension with
  page access can read keys from memory. No web app can defend against
  that; passkey user-verification raises the bar for vault unlock only.
- **Weak passphrases.** The passphrase vault derives its key with a single
  SHA-256 (matching the SDK's `encryptJson` key interface). Users should
  pick a long passphrase or prefer the passkey vault. A memory-hard KDF
  (Argon2id) is on the roadmap.
- **Metadata.** Payment links carry amount + label in the URL by design
  (that is the request). The PayAddress itself reveals no identity, but
  sharing the same link publicly links those requests together.

## Cryptographic choices

- Keyring, PayAddress encoding, checksum, `encryptJson`/`decryptJson`:
  official `@anomaorg/anoma-app-sdk` v2.0.1 — no hand-rolled primitives.
- Memo key agreement: secp256k1 ECDH (`@noble/secp256k1`), shared secret
  hashed with SHA-256 before use as the AES-GCM key.
- Receipt commitments: `SHA-256(salt ‖ field=value)`, 128-bit random salt
  per field; signature over the canonical JSON body.
- Passkey vault: WebAuthn PRF extension; PRF output hashed with SHA-256
  into the vault key. Browsers/authenticators without PRF get an honest
  error and the passphrase fallback — never a silent downgrade.

## Roadmap to production settlement

1. Wire Heliax backend credentials → shielded mint/transfer/burn on
   BNB Chain (chainId 56), note discovery via the discovery key.
2. Argon2id KDF for passphrase vaults + optional duress/decoy vault.
3. Recurring payroll schedules with per-worker claim links.
4. Receipt anchoring: publish receipt hash on-chain for timestamp proof
   without revealing contents.
