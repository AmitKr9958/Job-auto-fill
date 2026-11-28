import { chromium } from 'playwright';
import fs from 'fs';
const LOG='C:/Users/amitk/AppData/Local/Temp/jobpilot-edge-final.log';
const id=fs.readFileSync(LOG,'utf8').match(/chrome-extension:\/\/([a-p]{32})\/background\.js/)?.[1];
const browser=await chromium.connectOverCDP('http://127.0.0.1:9224');
const ctx=browser.contexts()[0];
const p=await ctx.newPage();
await p.goto(`chrome-extension://${id}/ai-settings.html`);
await p.waitForTimeout(800);
const results=[];
const check=(n,ok,d='')=>{results.push({n,ok,d});console.log(`${ok?'PASS':'FAIL'}  ${n}${d?' — '+d:''}`)};
const call=(type,payload={})=>p.evaluate(async(m)=>{try{return await chrome.runtime.sendMessage(m)}catch(e){return {success:false,error:e.message}}},{type,...payload});

// settings page renders with required sections
const title=await p.title();
const body=await p.evaluate(()=>document.body.innerText);
check('AI Settings page loads', title.includes('AI Model Manager')||title.includes('AI Model Settings'), title);
for (const section of ['Active AI configuration','Provider management','API key management','Model selection','Task-based model routing','Configuration backup','Provider health','Local providers']) {
  check(`Section present: ${section}`, body.includes(section), '');
}

// custom provider add
const save=await call('AI_CUSTOM_PROVIDER_SAVE',{provider:{id:'test-gw',label:'Test Gateway',baseUrl:'https://gw.example.com/v1',chatPath:'/chat/completions',modelsPath:'/models',auth:'bearer',chatStyle:'openai',requiresKey:true,supportsDiscovery:false,defaultModel:'gw-1',timeoutMs:20000}});
check('Custom provider saved', save?.success===true && save?.data?.provider?.id==='test-gw', save?.error||'');
const custom=await call('AI_CUSTOM_PROVIDERS');
check('Custom provider listed', custom?.data?.customProviders?.some(c=>c.id==='test-gw'), '');

// API key save / mask / never reveal
const key='sk' + '-test-e2e-key-000000000000';
const sk=await call('AI_SET_CREDENTIAL',{providerId:'test-gw',apiKey:key});
check('API key saved with mask', sk?.success===true && !!sk?.data?.masked && !String(sk?.data?.masked).includes(key), sk?.data?.masked||'');
const state=await call('AI_GET_STATE');
check('Full key absent from AI state', !JSON.stringify(state?.data||{}).includes(key), '');

// change model + set default + per-task fallback
const cfg=JSON.parse(JSON.stringify(state.data.config));
cfg.providers['test-gw'].selectedModel='gw-2';
const sc=await call('AI_SAVE_CONFIG',{config:cfg});
check('Model change saved', sc?.success===true, '');
const fb=await call('AI_TASK_FALLBACK',{task:'job_matching',fallback:{provider:'test-gw',model:'gw-2'}});
check('Per-task fallback saved', fb?.success===true, '');
const state2=await call('AI_GET_STATE');
check('Fallback persists in config', state2?.data?.config?.taskFallbacks?.job_matching?.model==='gw-2', '');

// export excludes secrets
const ex=await call('AI_CONFIG_EXPORT');
check('Export has no API key', ex?.success===true && !JSON.stringify(ex.data).includes(key) && !JSON.stringify(ex.data).includes('apiKey'), '');
const imp=await call('AI_CONFIG_IMPORT',{backup:JSON.stringify(ex.data)});
check('Import validated', imp?.success===true, imp?.error||'');

// health
const health=await call('AI_HEALTH');
check('Provider health reported', health?.success===true && Array.isArray(health?.data?.providers) && health.data.providers.length>0, `providers=${health?.data?.providers?.length}`);
check('Health never fabricates cost', health?.data?.providers?.every(x=>x.estimatedCost===null), '');

// connection test with invalid key (hosted provider, no real key) — structured error
const bad=await call('AI_TEST_CONNECTION',{config:{...cfg,activeProvider:'openrouter',providers:{...cfg.providers,openrouter:{...cfg.providers.openrouter,enabled:true,baseUrl:'https://api.openrouter.com/v1',selectedModel:'x'}}}});
check('Connection test returns structured result', !!bad?.data && typeof bad.data.connected==='boolean' && !JSON.stringify(bad).includes(key), `connected=${bad?.data?.connected} kind=${bad?.data?.errorKind}`);

// removal confirmation + isolation
const noConfirm=await call('AI_CUSTOM_PROVIDER_REMOVE',{id:'test-gw'});
check('Removal requires confirmation', noConfirm?.success===false && /confirm/i.test(noConfirm?.error||''), noConfirm?.error||'');
const rem=await call('AI_CUSTOM_PROVIDER_REMOVE',{id:'test-gw',confirm:true});
check('Custom provider removed', rem?.success===true, '');
const after=await call('AI_GET_STATE');
check('Built-ins untouched after removal', !!after?.data?.config?.providers?.openai && !!after?.data?.config?.providers?.ollama, '');
check('Routing entry cleared after removal', after?.data?.config?.taskFallbacks?.job_matching===undefined, '');

// dashboard link
const d=await ctx.newPage();
await d.goto(`chrome-extension://${id}/dashboard.html`,{waitUntil:'domcontentloaded'});
await d.waitForTimeout(600);
const link=await d.evaluate(()=>document.body.innerText.includes('AI Model Settings'));
check('Dashboard links to AI Model Settings', link, '');
await d.close();

await p.close(); await browser.close();
const passed=results.filter(r=>r.ok).length;
console.log(`\n${passed}/${results.length} AI-config checks passed`);
fs.mkdirSync('C:/Users/amitk/jobpilot-pro/apps/extension/tests/results',{recursive:true});
fs.writeFileSync('C:/Users/amitk/jobpilot-pro/apps/extension/tests/results/ai-config-browser.json',JSON.stringify(results,null,2));
process.exit(passed===results.length?0:1);
