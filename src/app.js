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
