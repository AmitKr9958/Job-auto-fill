import { chromium } from 'playwright';
import fs from 'fs';
const LOG='C:/Users/amitk/AppData/Local/Temp/jobpilot-edge-final.log';
const id=fs.readFileSync(LOG,'utf8').match(/chrome-extension:\/\/([a-p]{32})\/background\.js/)?.[1];
const browser=await chromium.connectOverCDP('http://127.0.0.1:9224');
const ctx=browser.contexts()[0];
const p=await ctx.newPage();
await p.goto(`chrome-extension://${id}/popup.html`);
await p.waitForTimeout(400);
const results=[];
const check=(n,ok,d='')=>{results.push({n,ok,d});console.log(`${ok?'PASS':'FAIL'}  ${n}${d?' — '+d:''}`)};
const call=(type,payload={})=>p.evaluate(async(m)=>{try{return await chrome.runtime.sendMessage(m)}catch(e){return {success:false,error:e.message}}},{type,...payload});

await call('V3_JOB_CLEAR');
const imp=await call('V3_JOB_IMPORT',{jobs:[
  {title:'Senior Power BI Developer',company:'Acme',url:'https://a.example/1',description:'Power BI DAX SQL',location:'Delhi NCR',workMode:'remote',requiredSkills:['Power BI','DAX']},
  {title:'Senior Power BI Developer',company:'Acme',url:'https://a.example/1#x',location:'Delhi NCR',requiredSkills:['Power BI']},
  {title:'Nurse',company:'Clinic',url:'https://b.example/1',description:'nursing'}
]});
check('V3_JOB_IMPORT dedupes', imp?.success===true && imp?.data?.added===2 && imp?.data?.updated===1, `added=${imp?.data?.added} updated=${imp?.data?.updated}`);
const list=await call('V3_JOB_LIST');
check('V3_JOB_LIST returns records', list?.success===true && list?.data?.length===2, `count=${list?.data?.length}`);
check('JobRecordV3 has normalized fields', list?.data?.[0]?.dedupeKey?.startsWith('v3_') && 'titleNormalized' in list.data[0], '');
const job=list?.data?.find(j=>j.title.includes('Power BI'));
const score=await call('V3_MATCH_SCORE',{job});
check('V3_MATCH_SCORE returns grounded score', score?.success===true && typeof score?.data?.score==='number' && score.data.factors.length===12 && !!score.data.explanation, `score=${score?.data?.score} cat=${score?.data?.category}`);
const weights=await call('V3_WEIGHTS',{weights:{technicalSkills:0.5,relevantExperience:0.5}});
check('V3_WEIGHTS normalizes to 1', weights?.success===true && Math.abs(Object.values(weights.data).reduce((a,b)=>a+b,0)-1)<1e-9, '');
const custom=await call('V3_MATCH_SCORE',{job,weights:{technicalSkills:1}});
check('Custom weights accepted', custom?.success===true && Number.isFinite(custom?.data?.score), `score=${custom?.data?.score}`);
const saved=await call('V3_JOB_STATUS',{id:job.dedupeKey,status:'saved'});
check('V3_JOB_STATUS saves', saved?.success===true && saved?.data?.status==='saved' && !!saved?.data?.savedAt, '');
const filtered=await call('V3_JOB_FILTER',{filter:{status:'saved'},sort:'match'});
check('V3_JOB_FILTER filters by status', filtered?.success===true && filtered?.data?.length===1, `count=${filtered?.data?.length}`);
await call('V3_JOB_CLEAR');
const empty=await call('V3_JOB_LIST');
check('V3_JOB_CLEAR clears', empty?.data?.length===0, '');
await p.close(); await browser.close();
const passed=results.filter(r=>r.ok).length;
console.log(`\n${passed}/${results.length} V3 milestone-1 browser checks passed`);
fs.mkdirSync('C:/Users/amitk/jobpilot-pro/apps/extension/tests/results',{recursive:true});
fs.writeFileSync('C:/Users/amitk/jobpilot-pro/apps/extension/tests/results/v3-milestone1-browser.json',JSON.stringify(results,null,2));
process.exit(passed===results.length?0:1);
