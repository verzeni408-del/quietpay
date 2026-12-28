# Judge guide — QuietPay in 60 seconds

1. Open https://verzeni408-del.github.io/quietpay/ and click
   **▶ 60-second judge demo**. It creates a real AnomaPay identity, a
   6-worker payroll, an ECDH-encrypted memo, a selective-disclosure receipt,
   a k≥5 aggregate report, seals the period, then proves a second seal is
   **blocked as double-pay** — all with the official SDK, all local.
2. Scroll: every demo step is inspectable in sections 1–8. Try tampering a
   receipt amount (verification fails), issuing + revoking a payslip
   (section 8), switching role to Auditor (sealing is refused), and pasting
   a messy CSV payroll (section 5).
3. Prefer video? [pitch.mp4](pitch.mp4) (53s, captioned) drives the real app.
4. On your phone: passkey vault (section 1) unlocks with fingerprint/face.

**Honest scope**: identity, memos, receipts, nullifiers, reporting and files
are real today. Shielded on-chain settlement needs Anoma/Heliax backend
credentials; the integration point is isolated and no transfer is faked.

Round 8: Bahasa Indonesia toggle, WhatsApp/Telegram share, denomination split plan, encrypted salary history + tax CSV. E2E 12/12.
