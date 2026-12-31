/* The page checks without a browser, in jsdom. tools/check.mjs in a real browser is the check that counts.
   npm install --no-save jsdom fake-indexeddb, then: node tools/check-jsdom.mjs [planner.html] */
import 'fake-indexeddb/auto'; import {JSDOM,VirtualConsole} from 'jsdom'; import {readFileSync} from 'fs';
const f=process.argv[2]||'planner.html', q=process.argv[3]||'test';
const vc=new VirtualConsole(), errs=[]; vc.on('jsdomError',e=>errs.push(String(e.detail?.stack||e.message).slice(0,400))); vc.on('error',(...a)=>errs.push('console '+a.join(' ').slice(0,400)));
const d=new JSDOM(readFileSync(f,'utf8'),{url:'http://localhost/planner.html?'+q,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){w.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};w.IntersectionObserver=w.ResizeObserver;w.scrollTo=()=>{};w.indexedDB=globalThis.indexedDB;w.IDBKeyRange=globalThis.IDBKeyRange;w.structuredClone=structuredClone;w.HTMLElement.prototype.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.performance.getEntriesByType=()=>[];}});
const w=d.window; const ev=s=>w.eval(s); const t0=Date.now();
while(Date.now()-t0<(+process.env.MAX||60000)){ await new Promise(r=>setTimeout(r,200)); try{ if(ev("typeof Tests!=='undefined'&&!!Tests.done"))break }catch(e){} }
let g=[];try{g=JSON.parse(ev("JSON.stringify(Tests.out.map(g=>({name:g.name,list:g.list})))"))}catch(e){console.log('no tests',e.message)}
let all=0,bad=0;for(const x of g){all+=x.list.length;for(const c of x.list)if(!c.ok){bad++;console.log('FAIL',x.name,'|',c.name,'\n   got',String(c.got).slice(0,200),'\n   want',String(c.want).slice(0,200))}}
console.log(all,'checks',bad,'failed',(Date.now()-t0)/1000,'s'); for(const e of [...new Set(errs)].slice(0,12))console.log('ERR',e); process.exit(bad?1:0);
