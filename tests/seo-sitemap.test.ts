import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';

test('sitemap preserves standalone filenames and excludes noindex, unlisted and 404 pages',()=>{
  const cwd=mkdtempSync(join(tmpdir(),'risto-seo-'));
  try{
    const fixtures:Record<string,string>={
      'index.html':'<h1>Home</h1>',
      'programmi/index.html':'<h1>Programmi</h1>',
      'risorse/index.html':'<h1>Risorse</h1>',
      'formazione/index.html':'<h1>Formazione</h1>',
      'area-docente/index.html':'<h1>Guida docente</h1>',
      'materiali/mise-en-place-masterclass.html':'<h1>Masterclass</h1>',
      'atelier/unlisted/index.html':'<h1>Unlisted</h1>',
      'instructor/private/index.html':'<meta name="robots" content="noindex,follow">',
      '404.html':'<h1>Pagina non trovata</h1>'
    };
    for(const [path,html] of Object.entries(fixtures)){
      const target=join(cwd,'dist',path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,html);
    }
    execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/generate-seo.mjs',import.meta.url))],{cwd});
    const xml=readFileSync(join(cwd,'dist/sitemap.xml'),'utf8');
    const urls=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(match=>match[1]);
    assert.equal(urls.length,6);
    assert.ok(urls.includes('https://marcelojfc.github.io/risto-lab/materiali/mise-en-place-masterclass.html'));
    assert.ok(!urls.some(url=>/atelier|private|404/.test(url)));
    for(const url of urls){
      const path=url.replace('https://marcelojfc.github.io/risto-lab/','');
      assert.ok(existsSync(join(cwd,'dist',path.endsWith('/')||!path?path+'index.html':path)),url);
    }
  }finally{rmSync(cwd,{recursive:true,force:true});}
});
