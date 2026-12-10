// T06: explicit native-session bridge, isolated review namespace. No implicit migration.
import {migrationPreview} from './contract.mjs';
export const RECIPES='native-recipe-archive', SUPPLIERS='native-supplier-session';
const clone=x=>JSON.parse(JSON.stringify(x));
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const need=(ok,code)=>{if(!ok)throw Error(code)};
const find=(row,type,id)=>row.state.records.find(r=>r.type===type&&r.recordId===id);
const recipeRecord=row=>find(row,'recipe',RECIPES);
const supplierRecord=row=>find(row,'product',SUPPLIERS);
const emptyArchive=()=>({schema:'ristolab.recipe-archive/1',version:'1.0.0',purpose:'experimental_internal_only',recipes:[]});
function checkRecipe(a){
 need(a?.schema==='ristolab.recipe-archive/1'&&Array.isArray(a.recipes),'invalid_recipe_archive');
 const blank={schema:'ristolab.supplier-links/1',currency:'EUR',priceBasis:'net_excluding_vat',products:[],links:[]};
 // Mapping is snapshot-local evidence, not durable ingredient identity across edits.
 const lineMap=a.recipes.flatMap((r,i)=>{need(Array.isArray(r?.ingredients),'invalid_ingredient');return r.ingredients.map((_,j)=>({recipeId:r.id,index:j,ingredientId:'snapshot:'+i+':'+j}))});
 migrationPreview('validation',a,blank,lineMap);return lineMap;
}
export function readNative(row,kind){
 const ar=recipeRecord(row),su=supplierRecord(row),archive=ar?.payload??emptyArchive();
 if(kind==='recipe')return {data:clone(archive),stale:false};
 need(kind==='supplier','invalid_module');
 if(!su)return {data:{schema:'ristolab.supplier-session/1',version:'1.0.0',purpose:'experimental_internal_only',recipes:clone(archive.recipes),products:[],links:[]},stale:false};
 const stale=su.payload.recipeRevision!==(ar?.revision??0)||!eq(su.payload.session.recipes,archive.recipes);
 return {data:clone(su.payload.session),stale,currentRecipes:clone(archive.recipes)};
}
export function refreshSupplier(row){
 const old=readNative(row,'supplier');need(old.stale,'not_stale');
 // Preserve prior session in journal; clear ALL links in new draft, never remap by name/index.
 return {...old.data,recipes:old.currentRecipes,links:[]};
}
export function planSave(row,kind,data,{reviewLinks=false}={}){
 const ar=recipeRecord(row),su=supplierRecord(row),archive=ar?.payload??emptyArchive();
 if(kind==='recipe'){
  checkRecipe(data);
  if(eq(data,archive))return [];
  return [{kind:'record',data:{type:'recipe',recordId:RECIPES,expectedRevision:ar?.revision??0,payload:clone(data)}}];
 }
 need(kind==='supplier','invalid_module');
 need(data?.schema==='ristolab.supplier-session/1'&&Array.isArray(data.products)&&Array.isArray(data.links)&&Array.isArray(data.recipes),'invalid_supplier_session');
 need(eq(data.recipes,archive.recipes),'recipe_snapshot_mismatch');
 need(reviewLinks===true,'link_review_required');
 const lineMap=checkRecipe(archive);
 const supplier={schema:'ristolab.supplier-links/1',currency:'EUR',priceBasis:'net_excluding_vat',products:data.products,links:data.links};
 const reviewed=migrationPreview(row.businessId,archive,supplier,lineMap);
 const payload={recipeRevision:ar?.revision??0,session:clone(data),mapping:reviewed.links,review:'OPERATOR_DECLARED_NOT_FOOD_SAFETY_APPROVAL'};
 if(su&&eq(su.payload,payload))return [];
 return [{kind:'record',data:{type:'product',recordId:SUPPLIERS,expectedRevision:su?.revision??0,payload}}];
}
export async function saveNative(repo,b,generation,kind,data,options){
 const row=await repo.read(b);need(row.generation===generation,'generation_conflict');
 const ops=planSave(row,kind,data,options);
 return ops.length?repo.commit(b,generation,ops):row;
}
