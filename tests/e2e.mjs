import { chromium } from 'playwright-core';
import http from 'http'; import fs from 'fs'; import path from 'path';
const root='/home/hatch/workspace/bnb-privacy/quietpay';
const srv=http.createServer((req,res)=>{let f=path.join(root,req.url.split('?')[0]==='/'?'index.html':req.url.split('?')[0]);
  fs.readFile(f,(e,d)=>{if(e){res.writeHead(404);res.end()}else{res.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':'text/html'});res.end(d)}})});
await new Promise(r=>srv.listen(0,r)); const port=srv.address().port;
const exe=process.env.HOME+'/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const browser=await chromium.launch({executablePath:exe,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1280,height:900}});
let errors=[]; page.on('pageerror',e=>errors.push(e.message));
await page.goto(`http://127.0.0.1:${port}/`);
await page.click('#btn-judge-demo'); await page.waitForTimeout(1500);
const demo=await page.textContent('#demo-out'); console.log('DEMO:\n'+demo);
const checks=[
 ['demo double-pay blocked', demo.includes('Double-pay blocked')],
 ['demo aggregate k', demo.includes('k=5 satisfied')],
 ['workers 6', (await page.locator('.wrow').count())>=6],
 ['receipt hidden worker', !(await page.inputValue('#receipt-out')).includes('Sari')],
 ['memo cipher', (await page.inputValue('#memo-out')).length>20],
];
await page.click('#btn-payslip'); await page.waitForTimeout(400);
await page.click('#btn-payslip-verify'); await page.waitForTimeout(400);
checks.push(['payslip valid',(await page.textContent('#payslip-verify-out')).includes('Valid payslip')]);
await page.click('#btn-payslip-revoke'); await page.click('#btn-payslip-verify'); await page.waitForTimeout(400);
checks.push(['payslip revoked',(await page.textContent('#payslip-verify-out')).includes('REVOKED')]);
await page.selectOption('#role','auditor'); await page.click('#btn-seal'); await page.waitForTimeout(300);
checks.push(['auditor cannot seal',(await page.textContent('#toast')).includes('cannot seal')]);
await page.fill('#link-amount','420 USDT'); await page.click('#btn-link'); await page.waitForTimeout(400);
checks.push(['whatsapp share', (await page.getAttribute('#share-wa','href')||'').includes('wa.me')]);
await page.click('#btn-split'); await page.waitForTimeout(200);
checks.push(['split plan', (await page.textContent('#split-out')).includes('standard denominations')]);
await page.click('#btn-tax-export'); await page.waitForTimeout(400);
const tax=await page.inputValue('#history-out');
checks.push(['tax csv disclosed only', tax.includes('date,amount') && tax.includes('420') && !tax.includes('Sari')]);
await page.click('#btn-lang'); await page.waitForTimeout(200);
checks.push(['bahasa indonesia', (await page.textContent('[data-i18n=h9]')).includes('Riwayat gaji')]);
await page.click('#btn-lang'); await page.waitForTimeout(200);
await page.evaluate(()=>window.scrollTo(0,0));
await page.click('#btn-settings'); await page.waitForTimeout(200);
checks.push(['settings gear opens panel', await page.locator('#settings-panel').isVisible()
  && (await page.textContent('#settings-title')).includes('Settings')]);
await page.check('#set-big-text'); await page.waitForTimeout(150);
checks.push(['settings large text persists', await page.evaluate(() =>
  document.documentElement.classList.contains('big-text')
  && JSON.parse(localStorage.getItem('quietpay-settings')).bigText === true)]);
await page.uncheck('#set-big-text');
await page.click('#set-lang-id'); await page.waitForTimeout(200);
checks.push(['settings language id', (await page.textContent('#settings-title')).includes('Pengaturan')]);
await page.click('#set-lang-en'); await page.waitForTimeout(150);
await page.keyboard.press('Escape'); await page.waitForTimeout(150);
checks.push(['settings esc closes', !(await page.locator('#settings-panel').isVisible())]);
await page.evaluate(()=>{window.scrollTo(0,0);document.querySelector('#toast').classList.remove('show')}); await page.waitForTimeout(400);
await page.screenshot({path:root+'/screenshots/desktop.png'});
await page.setViewportSize({width:390,height:844}); await page.goto(`http://127.0.0.1:${port}/`);
await page.waitForTimeout(600); await page.screenshot({path:root+'/screenshots/mobile.png'});
checks.push(['settings gear visible mobile, no h-overflow', await page.evaluate(() =>
  !!document.querySelector('#btn-settings')?.offsetParent
  && document.documentElement.scrollWidth <= window.innerWidth)]);
await page.click('#btn-settings'); await page.waitForTimeout(300);
await page.screenshot({path:root+'/screenshots/settings.png'});
await page.click('#btn-settings-close');
let pass=0; for(const [n,ok] of checks){console.log((ok?'PASS':'FAIL')+' '+n); if(ok)pass++}
console.log(`RESULT ${pass}/${checks.length} pageerrors=${errors.length} ${errors.join(';')}`);
await browser.close(); srv.close(); process.exit(pass===checks.length&&!errors.length?0:1);
