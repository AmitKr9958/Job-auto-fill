
import { connectOverCDP } from 'playwright-core';
import fs from 'fs';

const OUT = 'C:/Users/amitk/AppData/Local/Temp/playwright_cdp_results.json';
const res = [];
async function record(name, obj) { res.push({name, ...obj}); }

async function main() {
  const browser = await connectOverCDP('http://127.0.0.1:9224');
  const pages = Array.from(browser.pages());
  let ext = null;
  for (const p of pages) {
    if (p.url().startsWith('chrome-extension://')) { ext = p; break; }
  }
  record('browser pages', {count: pages.length, ext: ext ? ext.url() : 'none'});
  if (!ext) { record('models fetch', {ok: false, reason: 'no extension page found'}); await done(); return; }
  record('extension page', {url: ext.url()});
  await ext.goto(ext.url().replace(/\/[^\/]+$/, '/ai-settings/ai-settings.html'), {waitUntil: 'domcontentloaded', timeout: 30000});
  await new Promise(r => setTimeout(r, 4000));
  // models fetch
  const m1 = await ext.evaluate(`(async()=>{const r=await fetch('http://127.0.0.1:11434/v1/models',{credentials:'include'}); return {status:r.status, body:(await r.text()).slice(0,160)} })()`);
  record('extension-origin models fetch', m1);
  // chat completion attempt
  let m2 = null;
  try {
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), 9000);
    m2 = await ext.evaluate(`(async()=>{const r=await fetch('http://127.0.0.1:11434/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'gemma4:12b',messages:[{role:'user',content:'OK'}]}),credentials:'include',signal:ctrl.signal}); return {status:r.status, text:(await r.text()).slice(0,160)} })()`);
  } catch (e) { m2 = {error: String((e && e.message) || e)}; }
  record('extension-origin chat fetch', m2);
  // console + page errors
  const consoleMsgs = [];
  ext.on('console', m => consoleMsgs.push(m.type() + ' ' + (m.text() || '').slice(0, 160)));
  let pageErr = null;
  try { pageErr = await ext.evaluate('document.title'); } catch (e) { pageErr = String(e); }
  record('ai-settings page title after load', pageErr);
  record('console messages captured', consoleMsgs.length);
  record('console samples', consoleMsgs.slice(0, 8));
  await done();
}
async function done() {
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  process.exit(0);
}
main().catch(e => { res.push({error: 'main crashed: ' + e.message}); fs.writeFileSync(OUT, JSON.stringify(res, null, 2)); process.exit(0); });
