import {newWorkspace,putRecord,addArtifact,migrationPreview} from './contract.mjs';
function contractTests(){
 let passed=[];
 function test(name,fn){fn();passed.push(name)}
 function eq(a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw Error("assertion failed: "+JSON.stringify([a,b]))}
 function throws(fn,msg){try{fn()}catch(e){if(e.message===msg)return;throw e}throw Error("expected "+msg)}
 const a=newWorkspace("A"),b=newWorkspace("B");
 const p={type:"product",recordId:"p",expectedRevision:0,payload:{price:10}};
 const a1=putRecord(a,"A",p),b1=putRecord(b,"B",p);
 const dep={kind:"record",type:"product",id:"p",revision:1};
 const a2=addArtifact(a1,"A",{artifactId:"cost1",kind:"cost",dependencies:[dep],value:{cost:1.25}});
 const a3=addArtifact(a2,"A",{artifactId:"menu1",kind:"menu",dependencies:[{kind:"artifact",id:"cost1"}],value:{approved:false}});
 const a4=putRecord(a3,"A",{...p,expectedRevision:1,payload:{price:12}});
 test("new activity empty; previous untouched",()=>{eq(a.records,[]);eq(b.records,[]);eq(a1.records.length,1)});
 test("same record id in separate activity",()=>eq([a1.records[0].businessId,b1.records[0].businessId],["A","B"]));
 test("cross activity rejected",()=>throws(()=>putRecord(a1,"B",p),"scope_mismatch"));
 test("optimistic revision rejects stale write",()=>throws(()=>putRecord(a1,"A",p),"revision_conflict"));
 test("historical value and immutability",()=>{eq(a3.artifacts[0].value.cost,1.25);eq(a4.artifacts[0].value.cost,1.25);eq(a3.artifacts[0].status,"current")});
 test("transitive stale cascade",()=>eq(a4.artifacts.map(x=>x.status),["stale","stale"]));
 test("stale dependency rejected",()=>throws(()=>addArtifact(a4,"A",{artifactId:"x",kind:"cost",dependencies:[dep],value:2}),"stale_or_missing_record"));
 test("stale artifact rejected",()=>throws(()=>addArtifact(a4,"A",{artifactId:"x",kind:"menu",dependencies:[{kind:"artifact",id:"cost1"}],value:2}),"stale_or_missing_artifact"));
 test("nonfinite rejected",()=>throws(()=>putRecord(a,"A",{...p,payload:{price:Infinity}}),"nonfinite"));
 test("null distinguished from zero",()=>{const x=putRecord(a,"A",{...p,payload:{price:null}});const y=putRecord(x,"A",{...p,expectedRevision:1,payload:{price:0}});eq(x.records[0].payload.price,null);eq(y.records[0].payload.price,0)});
 const ar={schema:"ristolab.recipe-archive/1",recipes:[{id:"r",ingredients:[{name:"Pasta"},{name:"Pasta"}],subrecipes:[]}]};
 const su={schema:"ristolab.supplier-links/1",currency:"EUR",priceBasis:"net_excluding_vat",products:[{id:"p"}],links:[{recipeId:"r",index:0,ingredientName:"Pasta",productId:"p"}]};
 const lm=[{recipeId:"r",index:0,ingredientId:"i1"},{recipeId:"r",index:1,ingredientId:"i2"}];
 test("migration preview no implicit write",()=>{const x=migrationPreview("A",ar,su,lm);eq(x.status,"REVIEW_REQUIRED");eq(x.counts.unlinked,1);eq(x.links[0].ingredientId,"i1");eq(a.records,[]);eq(x.original.archive,ar)});
 test("same name distinguished by reviewed line map",()=>eq(migrationPreview("A",ar,su,lm).lineMap.map(x=>x.ingredientId),["i1","i2"]));
 test("missing mapping rejected",()=>throws(()=>migrationPreview("A",ar,su,lm.slice(0,1)),"mapping_incomplete"));
 test("duplicate mapping rejected",()=>throws(()=>migrationPreview("A",ar,su,[lm[0],{...lm[1],ingredientId:"i1"}]),"invalid_line_mapping"));
 test("incorrect legacy link rejected",()=>throws(()=>migrationPreview("A",ar,{...su,links:[{...su.links[0],ingredientName:"other"}]},lm),"invalid_legacy_link"));
 test("cycle rejected",()=>throws(()=>migrationPreview("A",{...ar,recipes:[{...ar.recipes[0],subrecipes:[{id:"r"}]}]},su,lm),"cycle_or_missing_subrecipe"));
 return passed;
}
const results=contractTests(); for(const name of results) console.log('PASS',name); console.log(results.length+' reference tests passed');
