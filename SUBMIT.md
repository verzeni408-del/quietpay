# QuietPay — paket submit BNB Privacy (deadline 16 Jan 2027 06:59 WIB)
- Codebase: https://github.com/verzeni408-del/quietpay
- App: https://verzeni408-del.github.io/quietpay/
- Track: AnomaPay "Onchain Privacy Made Easy"
- Judul: QuietPay — Private Payroll on BNB Chain
- Deskripsi singkat: Private payroll for freelancers & gig workers. One-click
  AnomaPay keyring + PayAddress, passkey (WebAuthn PRF) vault with passphrase
  fallback, ECDH-encrypted payment memos, checksum validation, CSV payroll
  import with per-row validation, encrypted payroll batches, amount-specific
  payment links/QR, selective-disclosure signed receipts (reveal amount+date
  for taxes, keep memo/counterparty hidden), and encrypted vault backup —
  all local in the browser with the official @anomaorg/anoma-app-sdk.
  Employer controls: RBAC roles, anti-double-pay payment nullifiers, k>=5 cohort-suppressed aggregate reporting, signed/expiring/revocable payslip credentials, 60-second one-click judge demo, responsive PC dashboard + mobile UI. Docs: JUDGE/ARCHITECTURE/SECURITY/RESEARCH/BUSINESS/TESTING + desktop/mobile screenshots; e2e tests 12/12. Bahasa Indonesia/English toggle, WhatsApp/Telegram share, denomination split plan, encrypted salary history + tax CSV. Shielded settlement wiring is
  isolated, ready for Heliax backend credentials; no fake transfers.

## Draft post X (posting hanya atas kata Varaz)
Your salary is nobody's business. 💸
QuietPay = private payroll on @BNBCHAIN with @anoma Pay:
🔑 one-click PayAddress identity, passkey vault (no seed phrase)
✉️ ECDH-encrypted payment memos
🧾 CSV payroll import + encrypted batches + payment links/QR
🔏 selective-disclosure receipts — prove it to your accountant, hide the rest
Built for the BNB Chain Privacy Hackathon (AnomaPay track).
Try it: https://verzeni408-del.github.io/quietpay/

## Video pitch: SUDAH JADI — pitch.mp4 (53 detik, 2,8MB, caption terbakar, direkam dari app asli via tools/record-pitch.mjs). Upload/link file ini saat submit; naskah lama di bawah hanya cadangan.

## Naskah video pitch cadangan (±90 detik)
1. (0:00) "On a public chain, anyone can see your salary. Forever."
   Tunjukkan kartu "What the world sees" tampilan publik.
2. (0:15) Klik toggle shielded. "With AnomaPay, the public learns only that a
   valid payment happened."
3. (0:30) Create identity → PayAddress + QR muncul. "One click: a full
   AnomaPay keyring, encoded into one PayAddress. Keys never leave the device.
   Protect it with a passkey — fingerprint unlock, no seed phrase."
4. (0:50) Encrypt memo 420 USDT → ciphertext → decrypt. "Memos are ECDH +
   AES-GCM encrypted. Only the receiver's key can read them."
5. (1:05) Paste CSV payroll → rows validated, bad line flagged → export
   encrypted payroll. "Employers import their spreadsheet; every address is
   checksum-checked, and salaries stay private — even in the file."
6. (1:15) Create payment link 420 USDT → QR. "Ask to be paid with a link —
   checksum-verified before anyone pays."
7. (1:25) Receipt: reveal amount+date only → verify ✓.
   "Private, but provable: show your accountant what taxes need, hide the rest."
8. (1:40) "QuietPay. Privacy made easy is privacy people actually use."
