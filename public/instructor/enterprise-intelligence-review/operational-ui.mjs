// Explicit review-only handoff. No automatic write or certification.
import {createRepository} from './storage.mjs';
import {costInputs,costArtifact,menuInputs,menuArtifact,allergenDraft,designDraft,currentMenus,scenarioInput} from './operational-adapter.mjs';
export async function mountOperational(kind,port){
 const repo=createRepository(),host=document.querySelector('main')||document.querySelector('header'),root=document.createElement('section');root.className='enterprise-native-review';root.setAttribute('aria-labelledby','eo-title');
 const tr={it:['Archivio operativo · revisione','Attività','Fonte / categoria','Carica snapshot','Salva risultato nell’archivio','Sostituire il contenuto corrente?','Snapshot locale, non sincronizzato automaticamente. Ricaricare dopo ogni modifica a monte. Nessuna certificazione.','Caricato','Salvato','Seleziona attività'],en:['Operational archive · review','Business','Source / category','Load snapshot','Save result to archive','Replace current contents?','Local snapshot, not automatically synchronised. Reload after upstream changes. No certification.','Loaded','Saved','Select business'],es:['Archivo operativo · revisión','Actividad','Fuente / categoría','Cargar snapshot','Guardar resultado','¿Sustituir contenido actual?','Snapshot local, sin sincronización automática. Recarga tras cambios previos. Sin certificación.','Cargado','Guardado','Selecciona actividad']};
 const t=()=>tr[document.documentElement.lang]||tr.it;
 const el=(tag,id)=>{let e=document.createElement(tag);if(id)e.id='eo-'+id;return e};
 const title=el('h2','title'),note=el('p'),label=el('label'),select=el('select','activity'),subLabel=el('label'),choice=el('select','choice'),load=el('button','load'),save=el('button','save'),status=el('p','status');
 label.htmlFor=select.id;subLabel.htmlFor=choice.id;load.type=save.type='button';status.setAttribute('role','status');root.append(title,note,label,select,subLabel,choice,load,save,status);host.prepend(root);
 let row=null,ids=[],loaded=false,busy=false;
 const multi=['menu','scenario'].includes(kind),canSave=['cost','menu'].includes(kind);
 function draw(){let l=t();title.textContent=l[0];label.textContent=l[1];subLabel.textContent=l[2];load.textContent=l[3];save.textContent=l[4];note.textContent=l[6];subLabel.hidden=choice.hidden=!multi;save.hidden=!canSave;select.disabled=choice.disabled=busy;load.disabled=busy||!select.value||(multi&&!choice.value);save.disabled=busy||!loaded||!row||select.value!==row.businessId}
 function say(x){status.textContent=x}
 async function task(f){if(busy)return;busy=true;draw();try{await f()}catch(e){say(e.message)}finally{busy=false;draw()}}
 async function options(){loaded=false;row=null;ids=[];choice.replaceChildren();if(!select.value)return;row=await repo.read(select.value);if(kind==='menu')for(const g of menuInputs(row)){const o=new Option(g.category,g.category);choice.add(o)}if(kind==='scenario')for(const a of currentMenus(row)){choice.add(new Option(a.value.session.category+' · '+a.value.generatedAt,a.id))}}
 select.onchange=()=>task(options);choice.onchange=()=>{loaded=false;draw()};
 load.onclick=()=>task(async()=>{if(!confirm(t()[5]))return;loaded=false;row=await repo.read(select.value);
 if(kind==='cost')port.load(costInputs(row));
 if(kind==='menu'){const g=menuInputs(row).find(x=>x.category===choice.value);if(!g)throw Error('no_current_costs');ids=g.artifacts.map(x=>x.id);port.load(g.artifacts.map(x=>x.value))}
 if(kind==='allergen')port.load(allergenDraft(row));
 if(kind==='design')port.load(designDraft(row));
 if(kind==='scenario')port.load(scenarioInput(row,choice.value));
 loaded=true;say(t()[7]+' · '+row.name+' · v'+row.generation)});
 save.onclick=()=>task(async()=>{const fresh=await repo.read(row.businessId);if(fresh.generation!==row.generation)throw Error('generation_conflict');const id=crypto.randomUUID(),op=kind==='cost'?costArtifact(fresh,port.read(),id):menuArtifact(fresh,port.read(),ids,id);row=await repo.commit(row.businessId,row.generation,[op]);say(t()[8]+' · '+row.name+' · v'+row.generation)});
 select.add(new Option(t()[9],''));for(const r of await repo.listActivities())select.add(new Option(r.name,r.businessId));new MutationObserver(draw).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});draw()
}
