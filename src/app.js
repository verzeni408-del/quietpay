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
     <button data-i="${i}" class="del">✕</button></div>`).join("");
  document.querySelectorAll(".del").forEach((b) => b.onclick = () => { workers.splice(+b.dataset.i, 1); renderWorkers(); });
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
