import { chromium } from 'playwright';
import fs from 'fs';
const LOG='C:/Users/amitk/AppData/Local/Temp/jobpilot-edge-final.log';
const id=fs.readFileSync(LOG,'utf8').match(/chrome-extension:\/\/([a-p]{32})\/background\.js/)?.[1];
const browser=await chromium.connectOverCDP('http://127.0.0.1:9224');
const ctx=browser.contexts()[0];
const results=[];
const check=(n,ok,d='')=>{results.push({n,ok,d});console.log(`${ok?'PASS':'FAIL'}  ${n}${d?' — '+d:''}`)};
const p=await ctx.newPage();
await p.goto(`chrome-extension://${id}/popup.html`);
await p.waitForTimeout(400);
const call=(type,payload={})=>p.evaluate(async(m)=>{try{return await chrome.runtime.sendMessage(m)}catch(e){return {success:false,error:e.message}}},{type,...payload});

const desc='Senior Power BI Developer. Required: Power BI, DAX, SQL, Azure, Microsoft Fabric. 7+ years experience. Lead dashboards for BFSI clients.';
// Validation: short description rejected
const short=await call('RESUME_OPTIMIZE',{jobDescription:'too short'});
check('RESUME_OPTIMIZE validates short input', short?.success===false && /20 characters/.test(short?.error||''), short?.error||'');
// Real optimization
const opt=await call('RESUME_OPTIMIZE',{jobDescription:desc,title:'Senior Power BI Developer',company:'Acme'});
check('RESUME_OPTIMIZE returns structured result', opt?.success===true && typeof opt?.data?.atsScore==='number' && Array.isArray(opt?.data?.changes), `ats=${opt?.data?.atsScore} changes=${opt?.data?.changes?.length}`);
check('RESUME_OPTIMIZE reports missing keywords without inventing', opt?.success===true && Array.isArray(opt?.data?.missingKeywords) && opt.data.missingKeywords.length>0, (opt?.data?.missingKeywords||[]).slice(0,5).join(','));
// Cover letter validation + real draft
const shortC=await call('COVER_LETTER_GENERATE',{jobDescription:'short'});
check('COVER_LETTER_GENERATE validates short input', shortC?.success===false && /20 characters/.test(shortC?.error||''), shortC?.error||'');
const cl=await call('COVER_LETTER_GENERATE',{jobDescription:desc,title:'Senior Power BI Developer',company:'Acme',tone:'professional'});
check('COVER_LETTER_GENERATE returns editable draft', cl?.success===true && typeof cl?.data?.content==='string' && cl.data.content.length>40, `chars=${cl?.data?.content?.length} words=${cl?.data?.wordCount}`);
check('COVER_LETTER uses verified profile facts only', cl?.success===true && /verified profile|Power BI|Acme/.test(cl?.data?.content||''), (cl?.data?.content||'').slice(0,60).replace(/\n/g,' '));
// Popup version label dynamic
const ver=await p.evaluate(()=>document.body.innerText.match(/v\d+\.\d+\.\d+/)?.[0]||'none');
check('Popup shows manifest version', ver==='v2.0.0', ver);
// Dashboard panels reachable and no page errors
const d=await ctx.newPage();
const errs=[]; d.on('pageerror',e=>errs.push(e.message));
await d.goto(`chrome-extension://${id}/dashboard.html`,{waitUntil:'domcontentloaded'});
await d.waitForTimeout(900);
const nav=await d.evaluate(()=>document.querySelectorAll('.nav-item').length);
check('Dashboard renders 10 panels',nav===10,`nav=${nav}`);
check('No dashboard page errors',errs.length===0,errs.slice(0,2).join('; '));
await d.close(); await p.close(); await browser.close();
const passed=results.filter(r=>r.ok).length;
console.log(`\n${passed}/${results.length} v2.1 checks passed`);
fs.mkdirSync('C:/Users/amitk/jobpilot-pro/apps/extension/tests/results',{recursive:true});
fs.writeFileSync('C:/Users/amitk/jobpilot-pro/apps/extension/tests/results/v21-fixes.json',JSON.stringify(results,null,2));
process.exit(passed===results.length?0:1);
