import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
const root='http://127.0.0.1:4330/risto-lab/instructor/';
const path=(x:string)=>root+x+'/?enterprise=review';
async function create(page:any,name:string){await page.locator('#en-name').fill(name);await page.locator('#en-create').click();await expect(page.locator('#en-status')).toContainText(name);await expect(page.locator('#en-save')).toBeEnabled();return await page.locator('#en-activity').inputValue()}
async function open(page:any,id:string){await page.locator('#en-activity').selectOption(id);await page.locator('#en-open').click();await expect(page.locator('#en-open')).toBeEnabled();await expect(page.locator('#en-status')).toContainText(/Attività aperta|Ricettario modificato|Business opened|Recipe archive changed|Actividad abierta|Recetario modificado/)}
async function exportFile(page:any,id:string){const d=page.waitForEvent('download');await page.locator(id).click();const f=await (await d).path();return JSON.parse(await readFile(f,'utf8'))}
test('native review: activities, actual recipe to supplier handoff, conflicts, stale links, backup',async({page,context})=>{
 page.on('dialog',d=>d.accept());await page.goto(path('recipe-manager'));await expect(page.locator('#en-title')).toBeVisible();const a=await create(page,'QA Alpha');expect(a).not.toBe('');
 await page.locator('#sample').click();await page.locator('#en-save').click();await expect(page.locator('#en-status')).toContainText('v1');
 const second=await context.newPage();second.on('dialog',d=>d.accept());await second.goto(path('supplier-manager'));await open(second,a);
 await expect(second.locator('#needs')).toContainText('spaghetti');await second.locator('#new').click();await second.locator('[data-k=name]').fill('QA Spaghetti');await second.locator('[data-k=name]').press('Tab');const sel=second.locator('#needs select[data-link]').first();await expect(sel.locator('option')).toHaveCount(2);await sel.selectOption({index:1});await expect(second.locator('#en-save')).toBeDisabled();await second.locator('#en-review').check();await second.locator('#en-save').click();await expect(second.locator('#en-status')).toContainText('v2');
 // The first page's generation is now stale; do not overwrite supplier state.
 await page.locator('#editor [data-field=name]').fill('QA Changed');await page.locator('#editor [data-field=name]').press('Tab');await page.locator('#en-save').click();await expect(page.locator('#en-status')).toContainText('generation_conflict');
 await open(page,a);await expect(page.locator('#en-status')).toContainText('v2');await expect(page.locator('#editor [data-field=name]')).toHaveValue('Pasta al pomodoro');await page.locator('#editor [data-field=name]').fill('QA Changed');await page.locator('#editor [data-field=name]').press('Tab');await page.locator('#en-save').click();await expect(page.locator('#en-status')).toContainText('v3');
 await second.reload();await open(second,a);await expect(second.locator('#en-refresh')).toBeVisible();await expect(second.locator('#en-save')).toBeDisabled();await expect(second.locator('#needs')).toContainText('QA Changed');expect((await exportFile(second,'#export')).links).toEqual([]);
 await second.locator('#en-refresh').click();await expect(second.locator('#en-refresh')).toBeHidden();await second.locator('#en-review').check();await second.locator('#en-save').click();await expect(second.locator('#en-status')).toContainText('v4');
 const backup=await exportFile(second,'#en-backup');const payload=JSON.parse(backup.payload);expect(payload.businessId).toBe(a);expect(payload.operations.length).toBe(4);expect(payload.operations[1].data.payload.session.links.length).toBe(1);expect(payload.operations[3].data.payload.session.links.length).toBe(0);
 const b=await create(page,'QA Beta');expect(b).not.toBe(a);expect((await exportFile(page,'#save')).recipes).toEqual([]);
 await second.reload();await open(second,b);expect((await exportFile(second,'#export')).products).toEqual([]);await open(second,a);expect((await exportFile(second,'#export')).products.length).toBe(1);
});
test('native legacy path unchanged without explicit review query',async({page})=>{
 await page.goto(root+'recipe-manager/');await expect(page.locator('#en-title')).toHaveCount(0);await page.locator('#sample').click();expect((await exportFile(page,'#save')).recipes[0].name).toBe('Pasta al pomodoro');
 await page.goto(root+'supplier-manager/');await expect(page.locator('#en-title')).toHaveCount(0);await expect(page.locator('#new')).toBeVisible();
});
test('legacy JSON archives enter only the explicitly selected business, backup restores only absent activity',async({page,context,browser})=>{
 page.on('dialog',d=>d.accept());await page.goto(path('recipe-manager'));await expect(page.locator('#en-title')).toBeVisible();const a=await create(page,'QA Legacy');
 // Use the real native export as a fixture, then reimport through the real native input.
 await page.locator('#sample').click();const legacy=await exportFile(page,'#save');legacy.recipes[0].name='Legacy QA';
 await page.locator('#file').setInputFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))});
 await expect(page.locator('#editor [data-field=name]')).toHaveValue('Legacy QA');
 await page.locator('#en-save').click();await expect(page.locator('#en-status')).toContainText('v1');
 const second=await context.newPage();second.on('dialog',d=>d.accept());await second.goto(path('supplier-manager'));await open(second,a);
 await second.locator('#new').click();await second.locator('[data-k=name]').fill('QA Product');await second.locator('[data-k=name]').press('Tab');
 const session=await exportFile(second,'#save');session.products[0].name='Legacy Product';
 await second.locator('#open').click();await second.locator('#file').setInputFiles({name:'supplier-session.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(session))});await expect(second.locator('[data-k=name]')).toHaveValue('Legacy Product');
 await second.locator('#en-review').check();await second.locator('#en-save').click();await expect(second.locator('#en-status')).toContainText('v2');
 const backup=await exportFile(second,'#en-backup'),file={name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))};
 await second.locator('#en-restore-file').setInputFiles(file);await expect(second.locator('#en-status')).toContainText('workspace_exists');
 const clean=await browser.newContext();try{
   const fresh=await clean.newPage();fresh.on('dialog',d=>d.accept());await fresh.goto(path('recipe-manager'));await expect(fresh.locator('#en-title')).toBeVisible();
   await fresh.locator('#en-restore-file').setInputFiles(file);await expect(fresh.locator('#en-status')).toContainText('v2');
   expect(await fresh.locator('#en-activity').inputValue()).toBe(a);expect((await exportFile(fresh,'#save')).recipes[0].name).toBe('Legacy QA');
   await fresh.goto(path('supplier-manager'));await open(fresh,a);expect((await exportFile(fresh,'#export')).products[0].name).toBe('Legacy Product');
 }finally{await clean.close()}
});
