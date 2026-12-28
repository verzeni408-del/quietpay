# QuietPay — Private payroll on BNB Chain with AnomaPay

**BNB Chain Privacy Hackathon · AnomaPay track "Onchain Privacy Made Easy"**

Your salary is nobody's business. QuietPay gives freelancers and gig workers a
private payment identity on BNB Chain, built on the official
[`@anomaorg/anoma-app-sdk`](https://www.npmjs.com/package/@anomaorg/anoma-app-sdk) —
everything runs locally in the browser, no server, no signup. Installable PWA — works offline after first load.

🎬 **Pitch video (53s):** [pitch.mp4](pitch.mp4) · ▶ **Live demo:** https://verzeni408-del.github.io/quietpay/

## What works today (real SDK, live in the demo)

1. **Private identity** — one click creates a full AnomaPay keyring
   (authority / discovery / encryption / nullifier keys) via `createUserKeyring()`
   and encodes it into a single 135-byte **PayAddress** with CRC32 checksum
   (`getPayAddressFromKeyring`), shown with a QR code and a plain-language
   breakdown of what each key does. The vault is saved AES-GCM-encrypted with
   your passphrase (`encryptJson`).
2. **What the world sees** — interactive public-vs-shielded view of the same
   salary payment.
3. **Encrypted payment memo** — real ECDH between the sender's and receiver's
   encryption keys, then AES-GCM via the SDK's `encryptJson`. Only the
   receiver can read the amount + memo; anyone else gets ciphertext.
4. **Verify before you pay** — `isValidPayAddress` checksum validation so one
   wrong character can't send salary to nobody.
5. **Private payroll batch** — employers add workers by PayAddress
   (checksum-validated on entry) and export the payroll as an AES-GCM
   encrypted file; salaries are not readable in the file.
6. **Payment link + QR** — amount-specific payment requests: a shareable
   link/QR carrying your PayAddress, amount and label. Opening it shows a
   checksum-verified request; an invalid address in a link is flagged
   before anyone pays.
7. **Selective-disclosure receipt** — private does not mean unprovable.
   Each field (counterparty / amount / date / memo) is committed as a
   salted SHA-256 hash; the receipt reveals only the fields you choose
   (e.g. amount + date for taxes) and is signed with the encryption key
   whose public half lives in your PayAddress. Anyone can verify the
   signature and disclosed fields; hidden fields cannot be read or
   brute-forced, and tampering breaks verification.
8. **Passkey vault** — protect the keyring with WebAuthn PRF: fingerprint or
   face unlocks the vault, no seed phrase to write down. The PRF output
   never leaves the authenticator; browsers without PRF support get an
   honest error and the passphrase vault remains as fallback.
9. **CSV payroll import** — paste messy spreadsheet rows (any column order,
   commas/semicolons/tabs, `$` amounts). The PayAddress column is found by
   checksum, duplicates are skipped, and bad rows are reported by line
   number instead of being silently paid. Each worker row also copies a
   ready-to-send payment link.
10. **Encrypted vault backup** — export/import the keyring as an AES-GCM
    encrypted file, so moving phones does not mean losing your identity.

11. **Employer controls** — role-based access (employer / payroll admin /
    worker / auditor), **anti-double-pay nullifiers** (sealing a payroll
    period records a one-time nullifier per payment; paying the same salary
    twice is rejected), **k≥5 private aggregate reporting** (small cohorts
    are suppressed so totals can't leak individual salaries), and
    **verifiable payslip credentials** (signed, expiring, revocable — show a
    bank your income, hide everything else).
12. **60-second judge demo** — one click runs identity → payroll → encrypted
    memo → selective receipt → aggregate → seal → double-pay block, with real
    keys. Responsive UI: balanced two-column PC dashboard with sticky navigation, plus a single-column mobile layout.

Docs: [JUDGE.md](JUDGE.md) · [ARCHITECTURE.md](ARCHITECTURE.md) ·
[SECURITY.md](SECURITY.md) · [RESEARCH.md](RESEARCH.md) ·
[BUSINESS.md](BUSINESS.md) · [TESTING.md](TESTING.md) ·
screenshots in [screenshots/](screenshots/) (desktop + mobile).

20. **Bahasa Indonesia / English toggle** — the main journey in the language
    Indonesian gig workers actually use, persisted across visits.
21. **WhatsApp / Telegram share** — payment links shared where gig work
    actually happens, one tap from the link generator.
22. **Denomination privacy split plan** — odd amounts fingerprint a salary;
    the planner splits payroll totals into standard denominations that blend
    into everyone else's payments.
23. **Encrypted salary history + tax export** — only disclosed receipt
    fields are stored (AES-GCM at rest); one click exports a clean tax CSV.
    Hidden fields never enter the history.
24. **Settings gear ⚙️** — a real settings panel in the top bar (mobile and
    PC): language ID/EN, large text, reduced animation (both persisted),
    section menu, vault shortcut, and clear-local-data with confirmation.

## Honest scope

Identity, PayAddress, memo encryption and payroll files are real and run
locally with the official SDK. Shielded on-chain settlement
(mint → transfer → burn of ERC-20 on BNB Chain, chainId 56) additionally
requires Anoma backend/indexer credentials from Heliax. That integration
point is isolated and ready to wire the moment credentials are issued —
nothing in the demo fakes an on-chain transfer.

## Run it

```bash
npm install
npm run build   # esbuild -> bundle.js
# open index.html, or serve the folder statically
```

## Why payroll?

In Indonesia millions of freelancers, drivers and online sellers get paid in
stablecoins — and every payment is permanently public. Employers, neighbours
and strangers can reconstruct a worker's entire income. QuietPay makes the
default private: share a PayAddress, get paid shielded, read your memo with
your key. Privacy made easy is privacy people actually use.
