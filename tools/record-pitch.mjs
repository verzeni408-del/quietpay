// Records the QuietPay pitch video by driving the real app in Chromium.
// Usage: node tools/record-pitch.mjs  -> pitch.webm (convert to mp4 with ffmpeg)
import { chromium } from 'playwright-core';
import http from 'http'; import fs from 'fs'; import path from 'path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const srv = http.createServer((req, res) => {
  let f = path.join(root, req.url.split('?')[0] === '/' ? 'index.html' : req.url.split('?')[0]);
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); } else { res.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.webmanifest') ? 'application/manifest+json' : 'text/html' }); res.end(d); } });
});
await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
const exe = process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: root + '/tools/video', size: { width: 1280, height: 720 } } });
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:${port}/`);
await page.evaluate(() => {
  const bar = document.createElement('div'); bar.id = 'cap';
  bar.style.cssText = 'position:fixed;left:50%;bottom:34px;transform:translateX(-50%);background:rgba(5,8,16,.88);color:#fff;font:700 30px system-ui;padding:14px 30px;border-radius:14px;z-index:9999;text-align:center;max-width:92vw;border:1px solid #f0b90b';
  document.body.appendChild(bar);
  window.cap = t => { bar.textContent = t; };
});
const cap = async (t, ms) => { await page.evaluate(x => window.cap(x), t); await page.waitForTimeout(ms); };
const scrollTo = async sel => { await page.evaluate(s => document.querySelector(s).scrollIntoView({ behavior: 'smooth', block: 'center' }), sel); await page.waitForTimeout(900); };

await cap('Your salary is nobody\u2019s business.', 4200);
await page.click('#btn-judge-demo');
await cap('One click: a full AnomaPay keyring + PayAddress.', 5200);
await scrollTo('#id-box');
await cap('Passkey vault. No seed phrase. Keys never leave the device.', 4600);
await scrollTo('#toggle-view'); await page.click('#toggle-view');
await cap('Public chain: everyone sees your pay. Shielded: only \u201cvalid payment\u201d.', 5200);
await scrollTo('#memo-out');
await cap('Memos are ECDH + AES-GCM encrypted. Only the receiver can read them.', 4800);
await scrollTo('#workers');
await cap('Payroll CSV import, every address checksum-validated.', 4600);
await scrollTo('#receipt-out');
await cap('Selective-disclosure receipts: prove it to your accountant, hide the rest.', 5200);
await scrollTo('#btn-seal');
await cap('Anti-double-pay nullifiers. k\u22655 private reporting. RBAC roles.', 5000);
await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' })); await page.waitForTimeout(1000);
await cap('QuietPay \u2014 privacy made easy is privacy people actually use.', 5200);
await ctx.close(); await browser.close(); srv.close();
const files = fs.readdirSync(root + '/tools/video').filter(f => f.endsWith('.webm'));
fs.renameSync(root + '/tools/video/' + files[0], root + '/pitch.webm');
console.log('recorded pitch.webm');
