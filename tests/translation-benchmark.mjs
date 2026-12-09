import { chromium, webkit } from '@playwright/test';
import { readFile, readdir, writeFile } from 'node:fs/promises';
const safari=process.env.POCKET_BROWSER==='webkit',base=process.argv[2]||'http://127.0.0.1:4177';
const context=await(safari?webkit:chromium).launchPersistentContext(`/tmp/pocket-voice-${safari?'webkit':'chrome'}`,{...(safari?{}:{channel:'chrome'}),headless:true});
await context.addInitScript(()=>{const Native=Worker;window.__workers=[];window.Worker=class extends Native{constructor(...args){super(...args);window.__workers.push(this);}};});
const page=context.pages()[0],rows=[];
const cases=[['zh','en','这个东西多少钱？'],['zh','en','我想要一杯不加冰的水。'],['zh','en','我们的房间在十二楼，房号是一二零八。'],['zh','en','我对花生过敏，请不要放花生。'],['zh','en','这艘邮轮最晚几点登船？'],['zh','en','我需要两张明天去巴塞罗那的车票。'],['en','zh','Please do not put ice in my water.'],['en','zh','I am allergic to peanuts. Please do not add peanuts.'],['en','zh','My room number is 1208.'],['en','zh','What time does the last bus leave?'],['en','es','I would like two tickets for tomorrow morning.'],['en','es','Could you bring me a coffee without sugar?'],['en','es','My room key does not work.'],['es','en','No quiero hielo en mi agua, por favor.'],['es','en','Necesito dos billetes para mañana.'],['es','en','La llave de mi habitación no funciona.'],['zh','es','去机场的巴士在哪里？'],['es','zh','Quiero una botella de agua por favor.']];
try{
 await page.goto(base);await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();const w=r.installing||r.waiting;if(w&&w.state!=='activated')await new Promise(resolve=>w.addEventListener('statechange',()=>{if(w.state==='activated')resolve();}));});await page.reload();await page.waitForTimeout(1500);await page.evaluate(()=>window.__workers.forEach(w=>w.terminate()));
 await context.setOffline(true);
 const name=(await readdir('dist/assets')).find(n=>/^translator.worker-/.test(n));
 await page.evaluate(name=>{window.__bench=new Worker('/assets/'+name,{type:'module'});},name);
 for(const [from,to,input]of cases)for(const beams of [4,1]){
  const r=await page.evaluate(({from,to,input,beams})=>new Promise((resolve,reject)=>{const begin=performance.now();const timer=setTimeout(()=>reject(Error('Translation timed out')),120000);window.__bench.onmessage=({data})=>{if(data.type==='result'||data.type==='error'){clearTimeout(timer);data.type==='error'?reject(Error(data.message)):resolve({output:data.text,ms:performance.now()-begin});}};window.__bench.postMessage({id:1,from,to,text:input,beams});}),{from,to,input,beams});
  const row={from,to,input,beams,...r};rows.push(row);console.log(JSON.stringify(row));
 }
 await writeFile(`docs/translation-benchmark${safari?'-webkit':''}.json`,JSON.stringify({date:new Date().toISOString(),browser:safari?'WebKit on macOS':'Chrome on macOS',conditions:'Actual local OPUS-MT inference with network disabled; 4-beam then greedy decoding on each sentence. First direction includes load time; browser timings are not phone timings.',cases:rows},null,2));
}finally{await context.close();}
