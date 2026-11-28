import { chromium } from 'playwright';
import fs from 'fs';
const LOG='C:/Users/amitk/AppData/Local/Temp/jobpilot-edge-final.log';
const txt=fs.existsSync(LOG)?fs.readFileSync(LOG,'utf8'):'';
const id=txt.match(/chrome-extension:\/\/([a-p]{32})\/background\.js/)?.[1];
const browser=await chromium.connectOverCDP('http://127.0.0.1:9224');
const ctx=browser.contexts()[0];
const p=await ctx.newPage();
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
await p.goto(`chrome-extension://${id}/dashboard.html`,{waitUntil:'domcontentloaded'});
await p.waitForTimeout(1200);
const state=await p.evaluate(()=>({
  title:document.title,
  rootChildren:document.querySelector('#root')?.children.length||0,
  brand:/command center/i.test(document.body.innerText),
  navItems:document.querySelectorAll('.nav-item').length,
  hasOverview:document.body.innerText.includes('Today\'s priorities'),
  notices:document.querySelectorAll('.notice').length,
}));
console.log('dashboard state:',JSON.stringify(state));
console.log('page errors:',errors.length,errors.slice(0,3).join('; '));
await p.close(); await browser.close();
const ok=state.rootChildren>0 && state.brand && state.navItems===10 && errors.length===0;
console.log(ok?'DASHBOARD PASS':'DASHBOARD FAIL');
process.exit(ok?0:1);
