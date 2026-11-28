import { chromium } from 'playwright';
import fs from 'fs';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9224');
const ctx = browser.contexts()[0];
console.log('contexts:', browser.contexts().length);
console.log('pages:', ctx.pages().map(p => p.url()));

// Discover extension id from log
const log = 'C:/Users/amitk/AppData/Local/Temp/jobpilot-edge-final.log';
const txt = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
const id = txt.match(/chrome-extension:\/\/([a-p]{32})\/background\.js/)?.[1];
console.log('extension id:', id);

// Open an extension page and test chrome.runtime access
const p = await ctx.newPage();
await p.goto(`chrome-extension://${id}/popup.html`);
const state = await p.evaluate(() => ({
  hasRuntime: !!chrome?.runtime?.id,
  id: chrome?.runtime?.id,
  rootChildren: document.querySelector('#root')?.children.length || 0,
}));
console.log('popup state:', JSON.stringify(state));

const msg = await p.evaluate(async () => {
  const r = await chrome.runtime.sendMessage({ type: 'JOBPILOT_GET_ALL_JOBS' });
  return { type: r?.type, isArray: Array.isArray(r?.data), count: r?.data?.length };
});
console.log('message result:', JSON.stringify(msg));

await p.close();
await browser.close();
console.log('PROBE OK');
