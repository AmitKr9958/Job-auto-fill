import { chromium } from 'playwright';
import fs from 'fs';

const LOG = 'C:/Users/amitk/AppData/Local/Temp/jobpilot-edge-final.log';
const txt = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8') : '';
const id = txt.match(/chrome-extension:\/\/([a-p]{32})\/background\.js/)?.[1];
const browser = await chromium.connectOverCDP('http://127.0.0.1:9224');
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
await p.goto(`chrome-extension://${id}/popup.html`);
await p.waitForTimeout(400);

const results = [];
const check = (name, ok, detail='') => { results.push({name,ok,detail}); console.log(`${ok?'PASS':'FAIL'}  ${name}${detail?' — '+detail:''}`); };

async function call(type, payload={}) {
  return await p.evaluate(async (m) => { try { return await chrome.runtime.sendMessage(m); } catch(e){ return {success:false,error:e.message}; } }, {type,...payload});
}

const status = await call('V2_STATUS');
check('V2_STATUS reports 10 modules', status?.success===true && status?.data?.modules===10, JSON.stringify(status?.data));

const sources = await call('JOB_SOURCES');
const modes = new Set((sources?.data||[]).map(s=>s.mode));
check('JOB_SOURCES includes permitted + user-assisted modes', modes.has('user-assisted-import') && modes.has('permitted-automation'), [...modes].join(','));

const imp = await call('JOB_IMPORT',{text:'Senior Power BI Developer | Acme Analytics | https://acme.example/jobs/1\nLead BI Developer | Northwind | https://northwind.example/j/2'});
check('JOB_IMPORT normalizes pasted jobs', imp?.success===true && imp?.data?.jobs?.length===2, `count=${imp?.data?.jobs?.length}`);

const match = await call('MATCH_SCORE',{job:{title:'Senior Power BI Developer',description:'Power BI, DAX, SQL',requiredSkills:['Power BI','DAX'],location:'Delhi NCR'},weights:{title:0.3,requiredSkills:0.4,preferredSkills:0.05,experience:0.05,industry:0.02,education:0.02,location:0.05,salary:0.01,seniority:0.03,technical:0.02,leadership:0.01,resumeKeywords:0.02}});
check('MATCH_SCORE returns transparent factors', match?.success===true && Array.isArray(match?.data?.factors) && match.data.factors.length===12 && typeof match.data.score==='number', `score=${match?.data?.score} factors=${match?.data?.factors?.length}`);

const ranks = await call('MATCH_RANK',{jobs:imp?.data?.jobs||[]});
check('MATCH_RANK ranks jobs', ranks?.success===true && Array.isArray(ranks?.data), `count=${ranks?.data?.length}`);

const sv = await call('SEARCH_SAVE',{search:{name:'Power BI Leads',query:{titles:['Power BI Lead'],skills:['Power BI'],sources:['manual-import']},schedule:{enabled:false,intervalHours:24}}});
check('SEARCH_SAVE persists', sv?.success===true && !!sv?.data?.id, `id=${sv?.data?.id}`);
const sl = await call('SEARCH_LIST');
check('SEARCH_LIST retrieves', sl?.success===true && (sl?.data||[]).some(s=>s.name==='Power BI Leads'), `count=${sl?.data?.length}`);
await call('SEARCH_DELETE',{id:sv?.data?.id});

const an = await call('ANALYTICS_GET');
check('ANALYTICS_GET returns shape', an?.success===true && typeof an?.data?.totalApplications==='number', JSON.stringify(an?.data).slice(0,80));

const intent = await call('CAREER_INTENT',{question:'Which jobs should I apply for today?'});
check('CAREER_INTENT parses', intent?.success===true && !!intent?.data?.intent, `intent=${intent?.data?.intent}`);

const ask = await call('ASSISTANT_ASK',{question:'Identify my missing skills',useAI:false});
check('ASSISTANT_ASK grounded (no AI)', ask?.success===true && typeof ask?.data?.answer==='string', String(ask?.data?.answer||'').slice(0,70));

const iv = await call('INTERVIEW_PREP',{title:'Power BI Developer',jobDescription:'Power BI DAX SQL Azure',missingSkills:['Fabric']});
check('INTERVIEW_PREP returns questions + plan', iv?.success===true && (iv?.data?.questions||[]).length>0 && (iv?.data?.plan||[]).length>0, `q=${iv?.data?.questions?.length} plan=${iv?.data?.plan?.length}`);

const cw = await call('COMPANY_FOLLOW',{name:'Acme Analytics'});
check('COMPANY_FOLLOW persists', cw?.success===true);
const cl = await call('COMPANY_WATCH_LIST');
check('COMPANY_WATCH_LIST retrieves', cl?.success===true && (cl?.data||[]).some(c=>c.name==='Acme Analytics'), `count=${cl?.data?.length}`);
await call('COMPANY_UNFOLLOW',{name:'Acme Analytics'});

const ci = await call('COMPANY_INTEL',{name:'Acme Analytics',jobs:imp?.data?.jobs||[]});
check('COMPANY_INTEL never invents recruiter', ci?.success===true && ci?.data?.recruiter===null, `careerPage=${ci?.data?.careerPage}`);

const disc = await call('JOB_DISCOVER',{text:'Data Analytics Lead | Globex | https://globex.example/j/1'});
check('JOB_DISCOVER combines + ranks', disc?.success===true && (disc?.data?.jobs||[]).length>0, `count=${disc?.data?.jobs?.length}`);

await p.close();
await browser.close();
const passed=results.filter(r=>r.ok).length;
console.log(`\n${passed}/${results.length} v2 checks passed`);
fs.mkdirSync('C:/Users/amitk/jobpilot-pro/apps/extension/tests/results',{recursive:true});
fs.writeFileSync('C:/Users/amitk/jobpilot-pro/apps/extension/tests/results/v2-integration.json',JSON.stringify(results,null,2));
process.exit(passed===results.length?0:1);
