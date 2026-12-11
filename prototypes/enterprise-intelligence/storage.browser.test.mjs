import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const dir=new URL('./',import.meta.url);
const server=createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://localhost').pathname;if(pathname==='/'){res.setHeader('content-type','text/html');res.end('<!doctype html><title>Isolated enterprise storage test</title>');return}if(!['/storage.mjs','/contract.mjs'].includes(pathname)){res.writeHead(404).end();return}res.setHeader('content-type','text/javascript');res.end(await readFile(new URL(pathname.slice(1),dir)))}catch{res.writeHead(500).end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();
try{
 const ctx=await browser.newContext(),page=await ctx.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
 const results=await page.evaluate(async()=>{
  const {createRepository}=await import('/storage.mjs'),r=createRepository('ristolab-enterprise-review-test'),t=createRepository('ristolab-enterprise-review-restore'),done=[];
  const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(JSON.stringify({a,b}))};
  const rejects=async(p,m)=>{try{await p()}catch(e){if(e.message===m)return;throw e}throw Error('expected '+m)};
  const test=async(name,f)=>{await f();done.push(name)};
  const record=(price,rev=0)=>({kind:'record',data:{type:'product',recordId:'p',expectedRevision:rev,payload:{price}}});
  await test('empty new activities and isolated demo',async()=>{await r.createActivity({businessId:'A',name:'Bistro Ave',demo:true});await r.createActivity({businessId:'B',name:'New restaurant'});eq((await r.read('B')).state.records,[]);eq((await r.listActivities()).map(x=>x.demo),[true,false])});
  await test('duplicate activity rejected',()=>rejects(()=>r.createActivity({businessId:'A',name:'other'}),'workspace_exists'));
  await test('same product identifier in separate activities',async()=>{await r.commit('A',0,[record(10)]);await r.commit('B',0,[record(20)]);eq((await r.read('A')).state.records[0].payload.price,10);eq((await r.read('B')).state.records[0].payload.price,20)});
  await test('atomic failure rolls back whole multi-operation batch',async()=>{await rejects(()=>r.commit('A',1,[record(11,1),record(12,1)]),'revision_conflict');eq((await r.read('A')).generation,1);eq((await r.read('A')).state.records[0].payload.price,10)});
  await test('concurrent writer conflict',async()=>{const x=await Promise.allSettled([r.commit('A',1,[record(11,1)]),r.commit('A',1,[record(12,1)])]);eq(x.filter(x=>x.status==='fulfilled').length,1);eq(x.filter(x=>x.status==='rejected')[0].reason.message,'generation_conflict');eq((await r.read('A')).generation,2)});
  await test('artifact cascade persisted with record change',async()=>{await r.commit('A',2,[{kind:'artifact',data:{artifactId:'cost',kind:'cost',dependencies:[{kind:'record',type:'product',id:'p',revision:2}],value:{cost:1.2}}},{kind:'artifact',data:{artifactId:'menu',kind:'menu',dependencies:[{kind:'artifact',id:'cost'}],value:{review:false}}}]);await r.commit('A',4,[record(13,2)]);eq((await r.read('A')).state.artifacts.map(x=>x.status),['stale','stale']);eq((await r.read('A')).state.artifacts[0].value.cost,1.2)});
  await test('reload through new repository handle preserves journal',async()=>{const x=await createRepository('ristolab-enterprise-review-test').read('A');eq(x.generation,5);eq(x.operations.length,5);eq(x.state.records[0].revision,3)});
  await test('backup restores exact state to absent workspace',async()=>{const raw=await r.exportBackup('A');const restored=await t.restoreBackup(raw,{expectedBusinessId:'A'});eq(restored,await r.read('A'))});
  await test('backup cannot overwrite workspace',async()=>{const raw=await r.exportBackup('A');await rejects(()=>t.restoreBackup(raw,{expectedBusinessId:'A'}),'workspace_exists')});
  await test('backup scope mismatch rejected',async()=>{const raw=await r.exportBackup('A');await rejects(()=>t.restoreBackup(raw,{expectedBusinessId:'B'}),'backup_scope_mismatch')});
  await test('tampered payload rejected',async()=>{let x=JSON.parse(await r.exportBackup('A'));x.payload=x.payload.replace('Bistro Ave','Altered');await rejects(()=>t.restoreBackup(JSON.stringify(x),{expectedBusinessId:'A'}),'checksum_mismatch')});
  await test('legacy preview is read only and preserves originals',async()=>{const ar={schema:'ristolab.recipe-archive/1',recipes:[{id:'r',ingredients:[{name:'Pasta'}],subrecipes:[]}]},su={schema:'ristolab.supplier-links/1',currency:'EUR',priceBasis:'net_excluding_vat',products:[{id:'p'}],links:[{recipeId:'r',index:0,ingredientName:'Pasta',productId:'p'}]};const before=await r.read('B'),p=await r.preflightLegacy('B',ar,su,[{recipeId:'r',index:0,ingredientId:'i'}]);eq(p.status,'REVIEW_REQUIRED');eq(p.original.archive,ar);eq(await r.read('B'),before)});
  return done;
 });
 for(const x of results)console.log('PASS',x);assert.equal(results.length,12);
 await page.reload();assert.equal(await page.evaluate(async()=>{const {createRepository}=await import('/storage.mjs');return (await createRepository('ristolab-enterprise-review-test').read('A')).generation}),5);console.log('PASS actual page reload');
 await ctx.close();
}finally{await browser.close();await new Promise(r=>server.close(r))}
