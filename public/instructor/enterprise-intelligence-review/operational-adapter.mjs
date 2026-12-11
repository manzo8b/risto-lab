// T07: snapshot handoffs. Native engines remain authoritative; no automatic food-safety decisions.
import {RECIPES,SUPPLIERS,readNative} from './native-adapter.mjs';
import {runCost} from '../food-cost-calculator/adapter.mjs';
import {importCostRuns,blank,report} from '../menu-engineering-dashboard/model.mjs';
const require=(ok,code)=>{if(!ok)throw Error(code)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),clone=x=>structuredClone(x);
const record=(r,type,id)=>r.state.records.find(x=>x.type===type&&x.recordId===id);
const dep=r=>({kind:'record',type:r.type,id:r.recordId,revision:r.revision});
const artDep=a=>({kind:'artifact',id:a.id});
export function source(row,withSupplier=false){
 const ar=record(row,'recipe',RECIPES);require(ar,'recipe_archive_missing');
 const archive=readNative(row,'recipe').data;require(archive.recipes.length,'recipe_archive_empty');
 if(!withSupplier)return {archive,deps:[dep(ar)]};
 const sr=record(row,'product',SUPPLIERS),s=readNative(row,'supplier');
 require(sr&&!s.stale,'supplier_missing_or_stale');
 return {archive,supplier:{schema:'ristolab.supplier-links/1',currency:'EUR',priceBasis:'net_excluding_vat',products:s.data.products,links:s.data.links},deps:[dep(ar),dep(sr)]};
}
export function costInputs(row){return source(row,true)}
export function costArtifact(row,run,id){
 const x=source(row,true);require(run?.schema==='ristolab.cost-run/1'&&same(run.inputs.archive,x.archive)&&same(run.inputs.supplier,x.supplier),'cost_source_mismatch');
 const fresh=runCost(x.archive,x.supplier,run.recipeId,run.inputs.options);
 require(same(fresh,run),'cost_recompute_mismatch');
 require(fresh.result.cost!==null&&fresh.metrics.perPortion!==null&&fresh.metrics.netRevenue!==null&&!fresh.excluded.length,'cost_incomplete');
 return {kind:'artifact',data:{artifactId:id,kind:'cost-run',dependencies:x.deps,value:fresh}};
}
export function currentCosts(row){
 const items=row.state.artifacts.filter(a=>a.kind==='cost-run'&&a.status==='current');
 const last=new Map();for(const a of items)last.set(a.value.recipeId,a);
 return [...last.values()];
}
export function menuInputs(row){const a=currentCosts(row);require(a.length,'no_current_costs');const groups=new Map();for(const x of a){const r=x.value.inputs.archive.recipes.find(r=>r.id===x.value.recipeId);const g=groups.get(r.category)||[];g.push(x);groups.set(r.category,g)}return [...groups].map(([category,artifacts])=>({category,artifacts}))}
export function menuArtifact(row,session,ids,id){
 const a=ids.map(i=>row.state.artifacts.find(x=>x.id===i&&x.kind==='cost-run'&&x.status==='current'));require(a.length&&a.every(Boolean)&&new Set(ids).size===ids.length,'stale_or_missing_cost');
 const expected=importCostRuns(blank(),a.map(x=>x.value));
 require(session.rows.length===expected.rows.length&&session.category===expected.category,'menu_scope_mismatch');
 for(const r of session.rows){const e=expected.rows.find(x=>x.id===r.id);require(e&&['name','net','cost','origin','sourceCategory','asOf','statuses','reference'].every(k=>same(r[k],e[k])),'menu_cost_changed')}
 // Preserve native simulation status, source evidence and operator sales; no claim of actual period results.
 const value=report({...session,simulation:true});
 return {kind:'artifact',data:{artifactId:id,kind:'menu-report',dependencies:a.map(artDep),value}};
}
export function currentMenus(row){return row.state.artifacts.filter(a=>a.kind==='menu-report'&&a.status==='current')}
export function allergenDraft(row){
 const {archive}=source(row);const by=new Map(archive.recipes.map(r=>[r.id,r]));
 function flatten(r,path=new Set()){require(r&&!path.has(r.id),'invalid_recipe_graph');const p=new Set(path);p.add(r.id);return [...r.ingredients.map(i=>({name:i.name,provenance:i.provenance})),...r.subrecipes.flatMap(s=>flatten(by.get(s.id),p).map(i=>({...i,provenance:'proposed'})))]}
 const cell=x=>'"'+String(x??'').replaceAll('"','""')+'"';
 const rows=[['ID','Categoría','Plato','Ingredientes declarados (carta/ficha)','Ingredientes propuestos (no confirmados)','Verificación / discrepancia','Fuente Canva','Estado','Idioma']];
 for(const r of archive.recipes){const f=flatten(r);require(r.name.trim()&&f.length&&f.every(i=>i.name.trim()),'incomplete_recipe');rows.push([r.id,r.category,r.name,f.filter(i=>i.provenance==='declared').map(i=>i.name).join('; '),f.filter(i=>i.provenance!=='declared').map(i=>i.name).join('; '),'Shared archive draft; verify composition, cross-contact and sources','RISTO-LAB enterprise review','Pendiente',r.foodLang])}
 return rows.map(r=>r.map(cell).join(',')).join('\r\n')
}
export function designDraft(row){
 const {archive}=source(row);
 return {items:archive.recipes.filter(r=>r.name.trim()).map(r=>{const l=['it','en','es'].includes(r.foodLang)?r.foodLang:'it';return {id:r.id,approved:false,name:{[l]:r.name},category:{[l]:r.category},description:{},grossPrice:null,allergenReview:{status:'pending'},translationReview:{}}}),purpose:'internal_draft_only'};
}
export function scenarioInput(row,id){const a=currentMenus(row).find(x=>x.id===id);require(a,'menu_report_missing_or_stale');const pct=a.value.result.foodCostPct;require(typeof pct==='number'&&Number.isFinite(pct)&&pct>=0&&pct<=100,'ratio_out_of_range');return pct}
