import {
  createUserKeyring, getPayAddressFromKeyring, isValidPayAddress,
  decodePayAddress, encryptJson, decryptJson, toUserKeyringJson,
  fromUserKeyringJson,
} from "@anomaorg/anoma-app-sdk";
import * as secp from "@noble/secp256k1";
import { sha256 } from "@noble/hashes/sha2.js";
import QRCode from "qrcode";

const $ = (s) => document.querySelector(s);
const enc = new TextEncoder();
let keyring = null, payAddress = null;
const workers = [];

const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const short = (s, n = 14) => (s.length > n * 2 ? s.slice(0, n) + "…" + s.slice(-6) : s);
const passKey = (p) => sha256(enc.encode("quietpay:" + p));

function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2600);
}

/* ---------- Identity ---------- */
async function showIdentity() {
  payAddress = getPayAddressFromKeyring(keyring);
  $("#id-empty").hidden = true; $("#id-box").hidden = false;
  $("#pay-addr").textContent = payAddress;
  $("#qr").src = await QRCode.toDataURL("quietpay:" + payAddress, { width: 220, margin: 1 });
  const d = decodePayAddress(payAddress);
  $("#key-breakdown").innerHTML = [
    ["Authority key", d.authorityPublicKey, "signs your spends"],
    ["Discovery key", d.discoveryPublicKey, "finds payments meant for you"],
    ["Encryption key", d.encryptionPublicKey, "only you can read memos"],
    ["Nullifier commitment", d.nullifierKeyCommitment, "proves a note is unspent, reveals nothing"],
  ].map(([n, b, desc]) =>
    `<div class="keyrow"><b>${n}</b><code>${short(hex(b), 10)}</code><span>${desc}</span></div>`).join("");
  $("#memo-to").value = payAddress;
}

$("#btn-create").onclick = async () => {
  keyring = createUserKeyring();
  await showIdentity();
  toast("Identity created locally — keys never left this browser");
};
$("#btn-copy-addr").onclick = () => { navigator.clipboard.writeText(payAddress); toast("PayAddress copied"); };

$("#btn-save").onclick = async () => {
  if (!keyring) return toast("Create/unlock your identity first");
  const p = $("#pass").value;
  if (p.length < 6) return toast("Passphrase min. 6 characters");
  const blob = await encryptJson(passKey(p), toUserKeyringJson(keyring));
  localStorage.setItem("quietpay-vault", blob);
  toast("Vault saved (AES-GCM encrypted with your passphrase)");
};
$("#btn-unlock").onclick = async () => {
  const blob = localStorage.getItem("quietpay-vault");
  if (!blob) return toast("No saved vault in this browser");
  try {
    const json = await decryptJson(passKey($("#pass").value), blob, (k, v) => v);
    keyring = fromUserKeyringJson(json);
    await showIdentity();
    toast("Vault unlocked");
  } catch { toast("Wrong passphrase"); }
};

/* ---------- Encrypted memo (ECDH -> SDK encryptJson) ---------- */
function sharedKey(myPriv, theirPub) {
  const shared = secp.getSharedSecret(myPriv, theirPub); // compressed point
  return sha256(shared.slice(1, 33));
}
$("#btn-memo-send").onclick = async () => {
  const to = $("#memo-to").value.trim();
  if (!keyring) return toast("Create your identity first");
  if (!isValidPayAddress(to)) return toast("Invalid PayAddress (checksum failed)");
  const d = decodePayAddress(to);
  const cipher = await encryptJson(sharedKey(keyring.encryptionKeyPair.privateKey, d.encryptionPublicKey),
    { memo: $("#memo-text").value, amount: $("#memo-amount").value, from: payAddress });
  $("#memo-out").value = cipher;
  $("#memo-in").value = cipher;
  toast("Memo encrypted — only the receiver can read it");
};
$("#btn-memo-read").onclick = async () => {
  if (!keyring) return toast("Create/unlock your identity first");
  const from = $("#memo-from").value.trim() || payAddress;
  if (!isValidPayAddress(from)) return toast("Invalid sender PayAddress");
  const d = decodePayAddress(from);
  try {
    const plain = await decryptJson(
      sharedKey(keyring.encryptionKeyPair.privateKey, d.encryptionPublicKey),
      $("#memo-in").value.trim(), (k, v) => v);
    $("#memo-plain").textContent = `💰 ${plain.amount} — “${plain.memo}”`;
  } catch { $("#memo-plain").textContent = "🔒 Cannot decrypt — this memo is not for your key."; }
};

/* ---------- Verify any address ---------- */
$("#btn-verify").onclick = () => {
  const a = $("#verify-in").value.trim();
  const ok = isValidPayAddress(a);
  $("#verify-out").innerHTML = ok
    ? `✅ Valid PayAddress — 135 bytes, CRC32 checksum OK. Authority <code>${short(hex(decodePayAddress(a).authorityPublicKey), 8)}</code>`
    : "❌ Invalid — checksum or length failed. Do not send money here.";
};

/* ---------- Payroll batch ---------- */
function renderWorkers() {
  $("#workers").innerHTML = workers.map((w, i) =>
    `<div class="wrow"><span>${w.name}</span><code>${short(w.addr, 8)}</code><b>$${w.amount}</b>
     <button data-link="${i}" class="del" title="Copy this worker's payment link">🔗</button>
     <button data-i="${i}" class="del">✕</button></div>`).join("");
  document.querySelectorAll(".del[data-i]").forEach((b) => b.onclick = () => { workers.splice(+b.dataset.i, 1); renderWorkers(); });
  document.querySelectorAll("[data-link]").forEach((b) => b.onclick = () => {
    const w = workers[+b.dataset.link];
    const u = new URL(location.href.split("?")[0].split("#")[0]);
    u.searchParams.set("pay", w.addr);
    u.searchParams.set("amount", w.amount + " USDT");
    u.searchParams.set("label", "Payroll — " + w.name);
    navigator.clipboard.writeText(u.toString());
    toast(`Payment link for ${w.name} copied`);
  });
  $("#payroll-total").textContent = "$" + workers.reduce((s, w) => s + (+w.amount || 0), 0).toLocaleString();
}
$("#btn-add-worker").onclick = () => {
  const name = $("#w-name").value.trim(), addr = $("#w-addr").value.trim(), amount = $("#w-amount").value;
  if (!name || !amount) return toast("Name + amount needed");
  if (!isValidPayAddress(addr)) return toast("That worker's PayAddress is invalid");
  workers.push({ name, addr, amount }); renderWorkers();
  $("#w-name").value = $("#w-addr").value = $("#w-amount").value = "";
};
$("#btn-demo-workers").onclick = () => {
  ["Sari — Surabaya", "Rizki — Medan", "Ayu — Makassar"].forEach((name, i) => {
    const kr = createUserKeyring();
    workers.push({ name, addr: getPayAddressFromKeyring(kr), amount: [420, 385, 450][i] });
  });
  renderWorkers(); toast("Demo workers added (real PayAddresses)");
};
$("#btn-export").onclick = async () => {
  if (!keyring) return toast("Create your identity first");
  if (!workers.length) return toast("Add workers first");
  const blob = await encryptJson(keyring.storageKey, { payroll: workers, created: new Date().toISOString() });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([blob], { type: "text/plain" }));
  a.download = "quietpay-payroll.encrypted.txt"; a.click();
  toast("Payroll exported encrypted — amounts are not readable in the file");
};

/* ---------- Public vs shielded toggle ---------- */
$("#toggle-view").onclick = (e) => {
  const shielded = document.body.classList.toggle("shielded");
  e.target.textContent = shielded ? "👁 Show what the public sees" : "🛡 Show shielded view";
};

/* ---------- Payment link + QR (amount-specific request) ---------- */
$("#btn-link").onclick = async () => {
  if (!keyring) return toast("Create your identity first");
  const amount = $("#link-amount").value.trim(), label = $("#link-label").value.trim();
  if (!amount) return toast("Amount needed");
  const u = new URL(location.href.split("?")[0].split("#")[0]);
  u.searchParams.set("pay", payAddress);
  u.searchParams.set("amount", amount);
  if (label) u.searchParams.set("label", label);
  $("#link-out").value = u.toString();
  const qr = $("#link-qr");
  qr.src = await QRCode.toDataURL(u.toString(), { width: 220, margin: 1 });
  qr.hidden = false;
  const shareText = encodeURIComponent(`Please pay ${amount}${label ? " for " + label : ""} privately via QuietPay: ${u.toString()}`);
  $("#share-wa").href = "https://wa.me/?text=" + shareText;
  $("#share-tg").href = "https://t.me/share/url?url=" + encodeURIComponent(u.toString()) + "&text=" + shareText;
  toast("Payment link created — share it anywhere");
};
$("#btn-copy-link").onclick = () => {
  if (!$("#link-out").value) return toast("Create a link first");
  navigator.clipboard.writeText($("#link-out").value); toast("Payment link copied");
};

/* Opening a payment link: verify checksum before showing the request */
(() => {
  const q = new URLSearchParams(location.search);
  const pay = q.get("pay");
  if (!pay) return;
  const box = $("#pay-request"); box.hidden = false;
  if (!isValidPayAddress(pay)) {
    $("#pay-request-text").textContent = "⚠ This payment link carries an INVALID PayAddress (checksum failed). Do not pay it.";
    return;
  }
  const amount = q.get("amount") || "", label = q.get("label") || "";
  $("#pay-request-text").textContent =
    `Please pay ${amount || "the agreed amount"}${label ? ` for “${label}”` : ""} to this shielded PayAddress. ` +
    "Checksum verified ✓ — the payment itself stays private.";
  $("#pay-request-addr").innerHTML = `<code>${pay}</code>`;
  $("#memo-to").value = pay;
  $("#verify-in").value = pay;
})();

/* ---------- Selective-disclosure receipt ----------
   Each field is committed as sha256(salt || field=value) with a random salt.
   The receipt carries all commitments, but only the fields the owner chose
   to reveal (with their salts). The whole receipt is signed with the
   encryption key whose public half is inside the PayAddress, so anyone can
   verify authenticity + disclosed fields; hidden fields stay hidden. */
const randHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const commit = (salt, field, value) => hex(sha256(enc.encode(`${salt}|${field}=${value}`)));
const receiptFields = () => ({
  worker: $("#r-worker").value.trim(),
  amount: $("#r-amount").value.trim(),
  date: $("#r-date").value,
  memo: $("#r-memo").value.trim(),
});
let lastReceipt = null;
$("#btn-receipt").onclick = async () => {
  if (!keyring) return toast("Create your identity first");
  const f = receiptFields();
  if (!f.amount || !f.date) return toast("Amount + date needed");
  const reveal = {
    amount: $("#r-show-amount").checked, date: $("#r-show-date").checked,
    worker: $("#r-show-worker").checked, memo: $("#r-show-memo").checked,
  };
  const commitments = {}, disclosed = {};
  for (const [k, v] of Object.entries(f)) {
    const salt = randHex(16);
    commitments[k] = commit(salt, k, v);
    if (reveal[k]) disclosed[k] = { value: v, salt };
  }
  const body = { type: "quietpay-receipt-v1", payAddress, commitments, disclosed, issued: new Date().toISOString() };
  const digest = sha256(enc.encode(JSON.stringify(body)));
  body.signature = hex(await secp.signAsync(digest, keyring.encryptionKeyPair.privateKey));
  lastReceipt = body;
  $("#receipt-out").value = JSON.stringify(body, null, 2);
  $("#receipt-in").value = JSON.stringify(body);
  const shown = Object.keys(disclosed).join(", ") || "nothing";
  toast(`Receipt signed — reveals only: ${shown}`);
};
$("#btn-receipt-download").onclick = () => {
  if (!lastReceipt) return toast("Create a receipt first");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(lastReceipt, null, 2)], { type: "application/json" }));
  a.download = "quietpay-receipt.json"; a.click();
};
const unhex = (s) => Uint8Array.from(s.match(/../g).map((h) => parseInt(h, 16)));
$("#btn-receipt-verify").onclick = async () => {
  const out = $("#receipt-verify-out");
  try {
    const r = JSON.parse($("#receipt-in").value.trim());
    if (r.type !== "quietpay-receipt-v1" || !isValidPayAddress(r.payAddress)) throw new Error("bad receipt");
    const { signature, ...body } = r;
    const digest = sha256(enc.encode(JSON.stringify(body)));
    const pub = decodePayAddress(r.payAddress).encryptionPublicKey;
    const sigOk = await secp.verifyAsync(unhex(signature), digest, pub);
    if (!sigOk) { out.textContent = "❌ Signature invalid — receipt was tampered with or forged."; return; }
    const parts = [];
    for (const [k, d] of Object.entries(r.disclosed || {})) {
      if (commit(d.salt, k, d.value) !== r.commitments[k]) {
        out.textContent = `❌ Disclosed ${k} does not match its commitment.`; return;
      }
      parts.push(`${k}: ${d.value}`);
    }
    const hidden = Object.keys(r.commitments).filter((k) => !(r.disclosed || {})[k]);
    out.textContent = `✅ Valid receipt. Revealed — ${parts.join(" · ") || "nothing"}. ` +
      `Still hidden: ${hidden.join(", ") || "nothing"}.`;
  } catch { out.textContent = "❌ Not a valid QuietPay receipt."; }
};

/* ---------- Passkey vault (WebAuthn PRF) ----------
   The passkey's PRF output never leaves the authenticator; we hash it into
   the AES-GCM key that encrypts the keyring vault. No seed phrase, and the
   passphrase vault above remains as fallback. If the browser/authenticator
   has no PRF support we say so honestly instead of faking it. */
const PRF_SALT = sha256(enc.encode("quietpay-passkey-prf-v1"));
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
async function prfKey(credIdBytes) {
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      allowCredentials: credIdBytes ? [{ type: "public-key", id: credIdBytes }] : [],
      userVerification: "preferred",
      extensions: { prf: { eval: { first: PRF_SALT } } },
    },
  });
  const first = assertion.getClientExtensionResults()?.prf?.results?.first;
  if (!first) throw new Error("no-prf");
  return { key: sha256(new Uint8Array(first)), credId: assertion.rawId };
}
$("#btn-passkey-save").onclick = async () => {
  if (!keyring) return toast("Create/unlock your identity first");
  if (!window.PublicKeyCredential) return toast("Passkeys not supported in this browser");
  try {
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: "QuietPay" },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: "quietpay-user", displayName: "QuietPay user" },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { residentKey: "preferred", userVerification: "preferred" },
        extensions: { prf: { eval: { first: PRF_SALT } } },
      },
    });
    /* Most platforms only return PRF output on get(), so confirm once now. */
    const { key } = await prfKey(cred.rawId);
    const blob = await encryptJson(key, toUserKeyringJson(keyring));
    localStorage.setItem("quietpay-passkey-vault", JSON.stringify({ credId: b64u(cred.rawId), blob }));
    toast("Vault protected by passkey — fingerprint/face unlocks it");
  } catch (e) {
    toast(e.message === "no-prf"
      ? "This passkey has no PRF support — use the passphrase vault"
      : "Passkey setup cancelled or failed");
  }
};
$("#btn-passkey-unlock").onclick = async () => {
  const saved = localStorage.getItem("quietpay-passkey-vault");
  if (!saved) return toast("No passkey vault in this browser yet");
  if (!window.PublicKeyCredential) return toast("Passkeys not supported in this browser");
  try {
    const { credId, blob } = JSON.parse(saved);
    const { key } = await prfKey(unb64u(credId));
    const json = await decryptJson(key, blob, (k, v) => v);
    keyring = fromUserKeyringJson(json);
    await showIdentity();
    toast("Vault unlocked with passkey");
  } catch { toast("Passkey unlock failed"); }
};

/* ---------- Encrypted vault backup (export / import) ---------- */
$("#btn-backup-export").onclick = async () => {
  if (!keyring) return toast("Create/unlock your identity first");
  const p = $("#pass").value;
  if (p.length < 6) return toast("Set a passphrase (min. 6) for the backup");
  const blob = await encryptJson(passKey(p), toUserKeyringJson(keyring));
  const file = { type: "quietpay-vault-backup-v1", created: new Date().toISOString(), blob };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
  a.download = "quietpay-vault-backup.json"; a.click();
  toast("Encrypted backup downloaded — useless without your passphrase");
};
$("#backup-file").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const p = $("#pass").value;
  if (p.length < 6) return toast("Enter the backup passphrase first");
  try {
    const file = JSON.parse(await f.text());
    if (file.type !== "quietpay-vault-backup-v1") throw new Error("bad file");
    const json = await decryptJson(passKey(p), file.blob, (k, v) => v);
    keyring = fromUserKeyringJson(json);
    await showIdentity();
    toast("Backup imported — identity restored");
  } catch { toast("Import failed — wrong passphrase or not a QuietPay backup"); }
  e.target.value = "";
};

/* ---------- CSV payroll import ----------
   Messy spreadsheet rows in, validated payroll out: the PayAddress column is
   found by checksum (any column order), amounts are parsed, duplicates and
   header rows are skipped, and every bad row is reported by line number. */
$("#btn-csv").onclick = () => {
  const lines = $("#csv-in").value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return toast("Paste CSV rows first");
  let added = 0; const bad = [];
  lines.forEach((line, idx) => {
    const cells = line.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, ""));
    const addr = cells.find((c) => isValidPayAddress(c));
    if (!addr) {
      const isHeader = cells.every((c) => /^(name|worker|address|payaddress|amount|salary|gaji|nama)$/i.test(c));
      if (!isHeader) bad.push(idx + 1);
      return;
    }
    const rest = cells.filter((c) => c !== addr);
    const amountCell = rest.find((c) => /^[$€]?\s*[\d][\d.,]*$/.test(c));
    const amount = amountCell ? parseFloat(amountCell.replace(/[$€\s]/g, "").replace(/,/g, "")) : NaN;
    const name = rest.filter((c) => c !== amountCell).join(" ").trim() || "Worker";
    if (!amount || amount <= 0) { bad.push(idx + 1); return; }
    if (workers.some((w) => w.addr === addr && w.name === name)) return; // duplicate
    workers.push({ name, addr, amount }); added++;
  });
  renderWorkers();
  $("#csv-out").textContent =
    `✅ ${added} worker(s) imported${bad.length ? ` · ⚠ skipped bad line(s): ${bad.join(", ")}` : ""}`;
  toast(added ? `Imported ${added} worker(s)` : "No valid rows found");
};

/* ---------- Employer controls: RBAC, nullifiers, k-anonymity, payslips ----------
   Roles gate sensitive actions in the UI (demo-grade, local-only — the real
   enforcement point is who holds the keyring). Sealing a period derives a
   one-time nullifier per payment: sha256(period|worker|amount|employer).
   The registry remembers spent nullifiers, so sealing/paying the same
   salary twice is rejected — the payroll analogue of Anoma's note
   nullifiers. Aggregate reporting suppresses cohorts smaller than k=5. */
const roleCaps = {
  employer: { seal: true, aggregate: true, payslip: true, label: "Employer: can seal periods, issue payslips, view aggregates." },
  admin: { seal: false, aggregate: true, payslip: true, label: "Payroll admin: prepares payroll + payslips, cannot seal (employer signs off)." },
  worker: { seal: false, aggregate: false, payslip: false, label: "Worker: own identity, memos, payment links and receipts only." },
  auditor: { seal: false, aggregate: true, payslip: false, label: "Auditor: verifies receipts/payslips and k≥5 aggregates — never individual salaries." },
};
const role = () => $("#role").value;
const cap = (c) => roleCaps[role()][c];
$("#role").onchange = () => { $("#role-out").textContent = roleCaps[role()].label; };
$("#role").onchange();

const nullifierRegistry = () => JSON.parse(localStorage.getItem("quietpay-nullifiers") || "[]");
const paymentNullifier = (period, w) =>
  hex(sha256(enc.encode(`quietpay-nullifier|${period}|${w.addr}|${w.amount}|${payAddress || "demo"}`)));
function sealPeriod(period) {
  if (!workers.length) return { ok: false, msg: "Add workers first (section 5 or the judge demo)." };
  if (!period) return { ok: false, msg: "Enter a payroll period, e.g. 2027-01." };
  const spent = new Set(nullifierRegistry());
  const nulls = workers.map((w) => paymentNullifier(period, w));
  const dup = nulls.filter((n) => spent.has(n));
  if (dup.length) return { ok: false, dup: dup.length,
    msg: `🚫 Double-pay blocked: ${dup.length} payment(s) in ${period} already sealed — nullifier already spent. Nobody gets paid twice.` };
  localStorage.setItem("quietpay-nullifiers", JSON.stringify([...spent, ...nulls]));
  const total = workers.reduce((s, w) => s + (+w.amount || 0), 0);
  return { ok: true, msg: `✅ Period ${period} sealed: ${workers.length} payments, $${total.toLocaleString()} total.\n` +
    `Nullifiers recorded (one-time, reveal nothing): ${nulls.map((n) => n.slice(0, 10) + "…").join("  ")}` };
}
$("#btn-seal").onclick = () => {
  if (!cap("seal")) return toast(`Role "${role()}" cannot seal — switch to Employer`);
  $("#seal-out").textContent = sealPeriod($("#period").value.trim()).msg;
};
$("#btn-reset-nullifiers").onclick = () => {
  localStorage.removeItem("quietpay-nullifiers");
  localStorage.removeItem("quietpay-revoked");
  $("#seal-out").textContent = "Demo nullifier + revocation registry cleared.";
};
function aggregateReport() {
  const k = 5;
  if (workers.length < k)
    return `🔒 Aggregate suppressed: cohort of ${workers.length} < k=${k}. ` +
      "With so few workers a total would leak individual salaries, so QuietPay shows nothing.";
  const amounts = workers.map((w) => +w.amount || 0).sort((a, b) => a - b);
  const total = amounts.reduce((s, a) => s + a, 0);
  const median = amounts[Math.floor(amounts.length / 2)];
  return `📊 Private aggregate (k=${k} satisfied, ${workers.length} workers): total $${total.toLocaleString()} · ` +
    `median $${median.toLocaleString()} · range $${amounts[0].toLocaleString()}–$${amounts[amounts.length - 1].toLocaleString()}. ` +
    "No names, no addresses, no individual salary is identifiable from this report.";
}
$("#btn-aggregate").onclick = () => {
  if (!cap("aggregate")) return toast(`Role "${role()}" cannot view aggregates`);
  $("#seal-out").textContent = aggregateReport();
};

/* Verifiable payslip credential: signed, expiring, revocable. */
let lastPayslip = null;
$("#btn-payslip").onclick = async () => {
  if (!keyring) return toast("Create your identity first");
  if (!cap("payslip")) return toast(`Role "${role()}" cannot issue payslips`);
  const w = workers[0];
  const body = {
    type: "quietpay-payslip-v1", issuer: payAddress,
    worker: w ? w.name : "Sari — Surabaya",
    amount: w ? w.amount + " USDT" : "420 USDT",
    period: $("#period").value.trim() || "2027-01",
    id: randHex(12), expires: new Date(Date.now() + 90 * 864e5).toISOString(),
  };
  body.signature = hex(await secp.signAsync(sha256(enc.encode(JSON.stringify(body))), keyring.encryptionKeyPair.privateKey));
  lastPayslip = body;
  $("#payslip-out").value = JSON.stringify(body, null, 2);
  toast("Payslip credential issued — show it to a bank, hide everything else");
};
$("#btn-payslip-verify").onclick = async () => {
  const out = $("#payslip-verify-out");
  try {
    const r = JSON.parse($("#payslip-out").value.trim());
    if (r.type !== "quietpay-payslip-v1" || !isValidPayAddress(r.issuer)) throw new Error("bad");
    const { signature, ...body } = r;
    const sigOk = await secp.verifyAsync(unhex(signature), sha256(enc.encode(JSON.stringify(body))),
      decodePayAddress(r.issuer).encryptionPublicKey);
    if (!sigOk) { out.textContent = "❌ Payslip signature invalid — forged or tampered."; return; }
    if (new Date(r.expires) < new Date()) { out.textContent = "❌ Payslip expired."; return; }
    const revoked = JSON.parse(localStorage.getItem("quietpay-revoked") || "[]");
    if (revoked.includes(r.id)) { out.textContent = "❌ Payslip REVOKED by issuer — do not accept it."; return; }
    out.textContent = `✅ Valid payslip: ${r.worker} · ${r.amount} · ${r.period} (expires ${r.expires.slice(0, 10)}). Nothing else revealed.`;
  } catch { out.textContent = "❌ Not a valid QuietPay payslip."; }
};
$("#btn-payslip-revoke").onclick = () => {
  if (!lastPayslip) return toast("Issue a payslip first");
  const revoked = JSON.parse(localStorage.getItem("quietpay-revoked") || "[]");
  if (!revoked.includes(lastPayslip.id)) revoked.push(lastPayslip.id);
  localStorage.setItem("quietpay-revoked", JSON.stringify(revoked));
  toast("Payslip revoked — verification will now reject it");
};

/* ---------- 60-second judge demo ----------
   One click runs the whole story with real keys: identity, 6-worker payroll
   (k≥5), encrypted memo, selective receipt, aggregate, seal + double-pay
   block. Every step uses the same code paths as the manual sections. */
$("#btn-hero-create").onclick = () => $("#btn-create").click();
$("#btn-judge-demo").onclick = async () => {
  const out = $("#demo-out"); const lines = [];
  const step = (s) => { lines.push(s); out.textContent = lines.join("\n"); };
  if (!keyring) { keyring = createUserKeyring(); await showIdentity(); }
  step("✓ 1. AnomaPay identity created locally — PayAddress + QR (section 1)");
  if (workers.length < 6) {
    [["Sari — Surabaya", 420], ["Rizki — Medan", 385], ["Ayu — Makassar", 450],
     ["Budi — Bandung", 390], ["Dewi — Jakarta", 510], ["Agus — Semarang", 365]]
      .forEach(([name, amount]) => {
        if (!workers.some((w) => w.name === name))
          workers.push({ name, addr: getPayAddressFromKeyring(createUserKeyring()), amount });
      });
    renderWorkers();
  }
  step(`✓ 2. Payroll of ${workers.length} workers, every PayAddress checksum-validated (section 5)`);
  $("#memo-amount").value = "420 USDT"; $("#memo-text").value = "January salary — thank you!";
  await $("#btn-memo-send").onclick();
  step("✓ 3. Salary memo ECDH-encrypted — ciphertext only in public (section 3)");
  $("#r-worker").value = "Sari — Surabaya"; $("#r-amount").value = "420 USDT";
  $("#r-date").value = new Date().toISOString().slice(0, 10); $("#r-memo").value = "January salary";
  await $("#btn-receipt").onclick();
  step("✓ 4. Signed receipt reveals amount+date, hides worker+memo (section 7)");
  step("✓ 5. " + aggregateReport());
  $("#period").value = "2027-01";
  const first = sealPeriod("2027-01");
  step((first.ok ? "✓ 6. " : "• 6. ") + first.msg.split("\n")[0]);
  const second = sealPeriod("2027-01");
  step("✓ 7. " + (second.ok ? "second seal unexpectedly allowed" : second.msg));
  await $("#btn-history-add").onclick();
  step("✓ 8. Receipt saved to encrypted salary history — tax CSV ready (section 9)");
  step("→ Scroll down: every step above is live and inspectable. Passkey vault, CSV import, payment links and payslip credentials included.");
  toast("Judge demo complete — all steps real, all local");
};


/* ---------- Round 8: Bahasa Indonesia, share, split plan, history ----------
   Built for Indonesian gig workers first: full ID/EN toggle for the main
   journey, WhatsApp/Telegram share (where gig work actually happens), a
   denomination split planner that reduces amount fingerprinting, and an
   encrypted salary history that only ever stores disclosed receipt fields. */
const I18N = {
  en: {
    badge: "BNB Chain Privacy Hackathon · AnomaPay track",
    sub: `Private payroll for freelancers & gig workers. Your salary is nobody's business — not your neighbours', not a block explorer's. Built on the real <b>@anomaorg/anoma-app-sdk</b>: keyring, PayAddress and encrypted memos run 100% in your browser.`,
    demo: "▶ 60-second judge demo", create: "Create my identity",
    h1: "1 · Your private identity", h2: "2 · What the world sees", h3: "3 · Encrypted payment memo",
    h4: "4 · Verify before you pay", h5: "5 · Private payroll batch", h6: "6 · Payment link + QR",
    h7: "7 · Selective-disclosure receipt", h8: "8 · Employer controls: roles, anti-double-pay, private reporting",
    h9: "9 · Salary history & tax export",
    "history-hint": "Workers: keep a private record of what you were paid. Only the fields you chose to reveal in a receipt are stored, AES-GCM encrypted with your keyring's storage key — and one click exports a clean CSV for your accountant or tax report. Hidden fields never enter the history.",
    "set-title": "⚙️ Settings", "set-lang": "Language", "set-display": "Display",
    "set-big": "Large text", "set-motion": "Reduce animation", "set-menu": "Menu",
    "nav-identity": "👤 Identity", "nav-payroll": "👥 Payroll", "nav-receipt": "🧾 Receipts",
    "nav-controls": "🎛️ Controls", "nav-history": "🗂️ History", "nav-pitch": "🎬 Watch pitch",
    "set-security": "Security & data", "nav-vault": "🔐 Vault & backup", "nav-roles": "🛡️ Roles",
    "set-clear": "🗑️ Clear local data",
    "set-about": "QuietPay · AnomaPay track. Your keys and settings stay on this device — there is no account and no server.",
  },
  id: {
    badge: "BNB Chain Privacy Hackathon · track AnomaPay",
    sub: `Gaji privat buat freelancer & pekerja gig. Gajimu bukan urusan siapa pun — bukan tetangga, bukan block explorer. Dibangun di atas <b>@anomaorg/anoma-app-sdk</b> asli: keyring, PayAddress, dan memo terenkripsi jalan 100% di browser-mu.`,
    demo: "▶ Demo juri 60 detik", create: "Buat identitasku",
    h1: "1 · Identitas privatmu", h2: "2 · Yang dilihat dunia", h3: "3 · Memo pembayaran terenkripsi",
    h4: "4 · Verifikasi sebelum bayar", h5: "5 · Payroll privat massal", h6: "6 · Link pembayaran + QR",
    h7: "7 · Receipt selective-disclosure", h8: "8 · Kontrol employer: peran, anti-bayar-dobel, laporan privat",
    h9: "9 · Riwayat gaji & ekspor pajak",
    "history-hint": "Pekerja: simpan catatan privat gajimu. Hanya field yang kamu pilih untuk dibuka di receipt yang disimpan, terenkripsi AES-GCM dengan storage key keyring-mu — satu klik ekspor CSV rapi buat akuntan/laporan pajak. Field tersembunyi tidak pernah masuk riwayat.",
    "set-title": "⚙️ Pengaturan", "set-lang": "Bahasa", "set-display": "Tampilan",
    "set-big": "Teks besar", "set-motion": "Kurangi animasi", "set-menu": "Menu",
    "nav-identity": "👤 Identitas", "nav-payroll": "👥 Payroll", "nav-receipt": "🧾 Receipt",
    "nav-controls": "🎛️ Kontrol", "nav-history": "🗂️ Riwayat", "nav-pitch": "🎬 Tonton pitch",
    "set-security": "Keamanan & data", "nav-vault": "🔐 Vault & backup", "nav-roles": "🛡️ Peran",
    "set-clear": "🗑️ Hapus data lokal",
    "set-about": "QuietPay · track AnomaPay. Kunci dan pengaturanmu tetap di perangkat ini — tidak ada akun, tidak ada server.",
  },
};
let lang = localStorage.getItem("quietpay-lang") || "en";
function applyLang() {
  document.documentElement.lang = lang === "id" ? "id" : "en";
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const v = I18N[lang][el.dataset.i18n];
    if (v) el.innerHTML = v;
  });
  $("#btn-lang").textContent = lang === "id" ? "🇬🇧 EN" : "🇮🇩 ID";
  $("#set-lang-id").classList.toggle("active", lang === "id");
  $("#set-lang-en").classList.toggle("active", lang === "en");
  $("#btn-settings").setAttribute("aria-label", lang === "id" ? "Pengaturan" : "Settings");
  $("#btn-settings").title = lang === "id" ? "Pengaturan" : "Settings";
  localStorage.setItem("quietpay-lang", lang);
}
function setLang(next) {
  lang = next; applyLang();
  toast(lang === "id" ? "Bahasa Indonesia aktif" : "English active");
}
$("#btn-lang").onclick = () => setLang(lang === "id" ? "en" : "id");
$("#set-lang-id").onclick = () => setLang("id");
$("#set-lang-en").onclick = () => setLang("en");
applyLang();

/* Settings gear: the panel every app has. Language, large text and reduced
   motion persist on-device; menu links jump to each section; clearing local
   data removes vault/history/registries from this browser only. */
const settings = (() => {
  try { return JSON.parse(localStorage.getItem("quietpay-settings") || "{}"); }
  catch { return {}; }
})();
function applySettings() {
  document.documentElement.classList.toggle("big-text", !!settings.bigText);
  document.body.classList.toggle("reduce-motion", !!settings.reduceMotion);
  $("#set-big-text").checked = !!settings.bigText;
  $("#set-reduce-motion").checked = !!settings.reduceMotion;
  localStorage.setItem("quietpay-settings", JSON.stringify(settings));
}
$("#set-big-text").onchange = (e) => { settings.bigText = e.target.checked; applySettings(); };
$("#set-reduce-motion").onchange = (e) => { settings.reduceMotion = e.target.checked; applySettings(); };
applySettings();
function openSettings(open) {
  $("#settings-panel").hidden = !open;
  $("#settings-overlay").hidden = !open;
  $("#btn-settings").setAttribute("aria-expanded", String(open));
  if (open) $("#btn-settings-close").focus();
}
$("#btn-settings").onclick = () => openSettings($("#settings-panel").hidden);
$("#btn-settings-close").onclick = () => openSettings(false);
$("#settings-overlay").onclick = () => openSettings(false);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("#settings-panel").hidden) openSettings(false);
});
document.querySelectorAll("#settings-panel .set-nav a[href^='#']").forEach((a) =>
  a.addEventListener("click", () => openSettings(false)));
$("#btn-clear-data").onclick = () => {
  const msg = lang === "id"
    ? "Hapus vault, riwayat, dan data QuietPay lokal dari browser ini? Identitas yang belum di-backup akan hilang."
    : "Clear the vault, history and local QuietPay data from this browser? An identity without a backup will be lost.";
  if (!confirm(msg)) return;
  for (const k of ["quietpay-vault", "quietpay-passkey-vault", "quietpay-history",
    "quietpay-nullifiers", "quietpay-revoked"]) localStorage.removeItem(k);
  location.reload();
};

/* Denomination split: paying one odd amount fingerprints the salary.
   Splitting into standard denominations makes each note look like everyone
   else's — the same reason cash privacy works. */
$("#btn-split").onclick = () => {
  const total = workers.reduce((sum, w) => sum + (+w.amount || 0), 0);
  if (!total) return toast("Add workers first");
  const notes = [500, 200, 100, 50, 20, 10, 5, 1];
  let rest = Math.round(total); const parts = [];
  for (const n of notes) { const c = Math.floor(rest / n); if (c) { parts.push(`${c}× $${n}`); rest -= c * n; } }
  $("#split-out").textContent =
    `🪙 Split $${total.toLocaleString()} into standard denominations: ${parts.join(" + ")}.\n` +
    "Odd amounts fingerprint a salary on-chain; standard notes blend into everyone else's payments.";
};

/* Encrypted salary history: disclosed receipt fields only, AES-GCM at rest. */
async function historyItems() {
  const blob = localStorage.getItem("quietpay-history");
  if (!blob) return [];
  const data = await decryptJson(keyring.storageKey, blob, (k, v) => v);
  return data.items || [];
}
async function saveHistory(items) {
  localStorage.setItem("quietpay-history",
    await encryptJson(keyring.storageKey, { items }));
}
$("#btn-history-add").onclick = async () => {
  if (!keyring) return toast("Create your identity first");
  if (!lastReceipt) return toast("Create a receipt first (section 7)");
  const disclosed = {};
  for (const [k, d] of Object.entries(lastReceipt.disclosed || {})) disclosed[k] = d.value;
  if (!Object.keys(disclosed).length) return toast("Receipt reveals nothing — nothing to store");
  const items = await historyItems();
  items.push({ ...disclosed, issued: lastReceipt.issued });
  await saveHistory(items);
  $("#history-out").value = `Saved. History now holds ${items.length} entr${items.length === 1 ? "y" : "ies"} (encrypted at rest, disclosed fields only).`;
  toast("Receipt saved to encrypted salary history");
};
$("#btn-history-view").onclick = async () => {
  if (!keyring) return toast("Create/unlock your identity first");
  try {
    const items = await historyItems();
    $("#history-out").value = items.length
      ? items.map((i) => `${i.date || i.issued?.slice(0, 10) || ""} · ${i.amount || ""}${i.worker ? " · " + i.worker : ""}${i.memo ? " · " + i.memo : ""}`).join("\n")
      : "History is empty — save a receipt first.";
  } catch { $("#history-out").value = "🔒 Cannot decrypt history with this keyring."; }
};
$("#btn-tax-export").onclick = async () => {
  if (!keyring) return toast("Create/unlock your identity first");
  const items = await historyItems();
  if (!items.length) return toast("History is empty — save a receipt first");
  const csv = "date,amount,counterparty,memo\n" + items.map((i) =>
    [i.date || "", i.amount || "", i.worker || "", i.memo || ""]
      .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  $("#history-out").value = csv;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = "quietpay-tax-export.csv"; a.click();
  toast("Tax CSV exported — only disclosed fields, nothing hidden leaked");
};
