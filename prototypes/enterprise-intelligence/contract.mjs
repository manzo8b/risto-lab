// Experimental pure contract — NOT connected to production, not security enforcement.
function id(x){return typeof x==="string"&&x.trim()===x&&x.length>0&&x.length<=200}

function check(ok,msg){if(!ok)throw new Error(msg)}

function clone(x){return JSON.parse(JSON.stringify(x,(_k,v)=>{check(typeof v!=="number"||Number.isFinite(v),"nonfinite");check(typeof v!=="undefined"&&typeof v!=="function"&&typeof v!=="symbol"&&typeof v!=="bigint","non_json");return v}))}

function key(type,id){return JSON.stringify([type,id])}

function scoped(s,b){check(s?.schema==="ristolab.enterprise-contract/1"&&id(b)&&s.businessId===b,"scope_mismatch")}

function newWorkspace(businessId,demo=false){check(id(businessId)&&typeof demo==="boolean","invalid_scope");return {schema:"ristolab.enterprise-contract/1",businessId,demo,records:[],artifacts:[]}}

function putRecord(s,b,{type,recordId,expectedRevision,payload}){
 scoped(s,b);check(["recipe","product","supplier","price","sale","composition","menu"].includes(type)&&id(recordId),"invalid_record");
 check(Number.isSafeInteger(expectedRevision)&&expectedRevision>=0,"invalid_revision");
 const n=clone(s),old=n.records.find(r=>r.type===type&&r.recordId===recordId);
 check((old?.revision??0)===expectedRevision,"revision_conflict");
 check(expectedRevision<Number.MAX_SAFE_INTEGER,"revision_overflow");
 const next={businessId:b,type,recordId,revision:expectedRevision+1,payload:clone(payload)};
 if(old)n.records[n.records.indexOf(old)]=next;else n.records.push(next);
 const invalid=new Set();
 let changed=true;
 while(changed){changed=false;for(const a of n.artifacts){if(a.status!=="current")continue;const obsolete=a.dependencies.some(d=>d.kind==="record"?d.type===type&&d.id===recordId&&d.revision!==next.revision:invalid.has(d.id));if(obsolete){a.status="stale";invalid.add(a.id);changed=true}}}
 return n;
}

function addArtifact(s,b,{artifactId,kind,dependencies,value}){
 scoped(s,b);check(id(artifactId)&&id(kind)&&Array.isArray(dependencies)&&dependencies.length>0&&!s.artifacts.some(a=>a.id===artifactId),"invalid_artifact");
 const seen=new Set();
 for(const d of dependencies){check(d&&id(d.id)&&["record","artifact"].includes(d.kind),"invalid_dependency");
 const k=key(d.kind,d.kind==="record"?key(d.type,d.id):d.id);check(!seen.has(k),"duplicate_dependency");seen.add(k);
 if(d.kind==="record"){const r=s.records.find(r=>r.type===d.type&&r.recordId===d.id);check(r?.businessId===b&&r.revision===d.revision,"stale_or_missing_record")}
 else{const a=s.artifacts.find(a=>a.id===d.id);check(a?.businessId===b&&a.status==="current","stale_or_missing_artifact")}
 }
 const n=clone(s);n.artifacts.push({id:artifactId,businessId:b,kind,dependencies:clone(dependencies),value:clone(value),status:"current"});return n;
}

function migrationPreview(b,archive,supplier,lineMap){
 check(id(b),"invalid_scope");
 check(archive?.schema==="ristolab.recipe-archive/1"&&supplier?.schema==="ristolab.supplier-links/1"&&supplier.currency==="EUR"&&supplier.priceBasis==="net_excluding_vat"&&[archive.recipes,supplier.products,supplier.links,lineMap].every(Array.isArray),"invalid_schema");
 const original={archive:clone(archive),supplier:clone(supplier)};
 const recipes=new Map(),products=new Map(),lines=new Map(),mappedIds=new Set(),linked=new Set(),links=[];
 for(const r of archive.recipes){check(id(r?.id)&&!recipes.has(r.id)&&Array.isArray(r.ingredients)&&Array.isArray(r.subrecipes),"invalid_recipe");recipes.set(r.id,r);for(const l of r.ingredients)check(l&&typeof l.name==="string"&&l.name.trim(),"invalid_ingredient")}
 for(const p of supplier.products){check(id(p?.id)&&!products.has(p.id),"invalid_product");products.set(p.id,p)}
 const visited=new Set(),active=new Set();
 function visit(rid){check(recipes.has(rid)&&!active.has(rid),"cycle_or_missing_subrecipe");if(visited.has(rid))return;active.add(rid);for(const s of recipes.get(rid).subrecipes)visit(s.id);active.delete(rid);visited.add(rid)}
 for(const rid of recipes.keys())visit(rid);
 for(const m of lineMap){const r=recipes.get(m.recipeId),k=key(m.recipeId,m.index);check(r&&Number.isInteger(m.index)&&m.index>=0&&m.index<r.ingredients.length&&id(m.ingredientId)&&!lines.has(k)&&!mappedIds.has(m.ingredientId),"invalid_line_mapping");lines.set(k,m.ingredientId);mappedIds.add(m.ingredientId)}
 const lineCount=[...recipes.values()].reduce((n,r)=>n+r.ingredients.length,0);
 check(lines.size===lineCount,"mapping_incomplete");
 for(const l of supplier.links){const k=key(l.recipeId,l.index),r=recipes.get(l.recipeId);check(Number.isInteger(l.index)&&r?.ingredients[l.index]?.name===l.ingredientName&&products.has(l.productId)&&lines.has(k)&&!linked.has(k),"invalid_legacy_link");linked.add(k);links.push({businessId:b,recipeId:l.recipeId,ingredientId:lines.get(k),productId:l.productId,legacyIndex:l.index})}
 return {schema:"ristolab.enterprise-migration-preview/1",businessId:b,status:"REVIEW_REQUIRED",counts:{recipes:recipes.size,products:products.size,ingredients:lineCount,links:links.length,unlinked:lineCount-linked.size},lineMap:clone(lineMap),links,original};
}
export {newWorkspace,putRecord,addArtifact,migrationPreview};
