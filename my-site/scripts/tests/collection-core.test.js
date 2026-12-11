const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../../assets/js/collection-core');

function memory() {
  const map = new Map();
  return {getItem: k => map.has(k) ? map.get(k) : null, setItem: (k,v) => map.set(k,v)};
}
const item = {url:'/閱讀.html',title:'閱讀摘要',date:'2024-02-01'};
test('canonical local URLs; reject external, traversal and malformed paths', () => {
  assert.equal(core.canonicalPath(item.url), '/%E9%96%B1%E8%AE%80.html');
  for (const url of ['//evil.example','https://evil.example','/../other','/%2e%2e/other','/a%2fb','/a\\b','/a?x','/a#x','/%zz','/']) assert.equal(core.canonicalPath(url), null, url);
});
test('save, reload, deduplicate, remove, and isolate site base paths', () => {
  const store = memory();
  assert.equal(core.toggle(store,'/wordpress',item,1).saved,true);
  assert.equal(core.load(store,'/wordpress').length,1);
  assert.equal(core.load(store,'').length,0);
  assert.equal(core.toggle(store,'/wordpress',{...item,url:core.canonicalPath(item.url)},2).saved,false);
  assert.deepEqual(core.load(store,'/wordpress'),[]);
});
test('storage failures do not report successful saves', () => {
  const store = {getItem:()=>null,setItem:()=>{throw Error('quota');}};
  assert.throws(()=>core.toggle(store,'',item,1), /quota/);
  assert.throws(()=>core.parse('not-json'));
  assert.deepEqual(core.parse(JSON.stringify([item,item,{url:'//bad',title:'bad'}])).map(x=>x.title),['閱讀摘要']);
});
test('bounded collection', () => {
  const store = memory();
  const entries = Array.from({length:core.LIMIT},(_,i)=>({...item,url:'/post-'+i}));
  store.setItem(core.key(''),JSON.stringify(entries));
  assert.throws(()=>core.toggle(store,'',item,1), /Collection full/);
  assert.equal(core.toggle(store,'',entries[0],1).items.length,core.LIMIT-1);
});
test('rediscover older entries without duplicates, honor book scope and prior batch', () => {
  const entries = Array.from({length:16},(_,i)=>({url:'/p'+i,title:'Post '+i,date:'2024-01-'+String(i+1).padStart(2,'0'),book:i%2===0}));
  const first = core.choose(entries,'all',[],3,()=>0);
  assert.equal(first.length,3);
  assert.ok(first.every(x=>Number(x.url.slice(2))<8));
  const second = core.choose(entries,'all',first.map(x=>x.url),3,()=>0);
  assert.ok(second.every(x=>!first.some(y=>y.url===x.url)));
  const books = core.choose(entries,'books',[],3,()=>0);
  assert.ok(books.every(x=>x.book));
  assert.equal(new Set(books.map(x=>x.url)).size,3);
  assert.deepEqual(core.choose([],'all',[],3,()=>0),[]);
});

test('export and merge backup across bases, preserve existing metadata and deduplicate', () => {
  const source=memory(), dest=memory();
  core.toggle(source,'/wordpress',item,123);
  const other={url:'/other.html',title:'其他',date:'2026-01-01'};
  core.toggle(source,'/wordpress',other,456);
  core.toggle(dest,'',{...item,title:'Existing title'},789);
  const backup=core.exportBackup(source,'/wordpress');
  const result=core.importBackup(dest,'',backup);
  assert.equal(result.added,1);
  assert.equal(result.skipped,1);
  assert.equal(core.load(dest,'')[0].title,'Existing title');
  assert.equal(core.importBackup(dest,'',backup).added,0);
});
test('reject malformed, unsupported and unsafe backups without changing storage', () => {
  const store=memory();
  core.toggle(store,'',item,1);
  const before=store.getItem(core.key(''));
  const wrap=items=>JSON.stringify({format:'leo-reading-collection',version:1,items:items.map(entry=>({savedAt:1,...entry}))});
  for (const raw of ['not-json','[]',JSON.stringify({format:'leo-reading-collection',version:2,items:[]}),wrap([{...item,url:'//evil.test'}]),wrap([{...item,url:'/%252e%252e/other'}]),wrap([item,{...item,title:''}]),wrap([{...item,date:'not-a-date'}]),wrap([{...item,savedAt:-1}]),'x'.repeat(core.MAX_BACKUP_BYTES+1)]) {
    assert.throws(()=>core.importBackup(store,'',raw),/Invalid backup/);
    assert.equal(store.getItem(core.key('')),before);
  }
});
test('over-limit or failed storage writes do not partially import', () => {
  const store=memory();
  const entries=Array.from({length:core.LIMIT},(_,i)=>({...item,url:'/p'+i}));
  store.setItem(core.key(''),JSON.stringify(entries));
  const source=memory();
  core.toggle(source,'',item,1);
  const backup=core.exportBackup(source,'');
  const before=store.getItem(core.key(''));
  assert.throws(()=>core.importBackup(store,'',backup),/Collection full/);
  assert.equal(store.getItem(core.key('')),before);
  assert.throws(()=>core.importBackup({getItem:()=>null,setItem:()=>{throw Error('quota');}},'',backup),/quota/);
});

test('legacy metadata is normalized and safe percent-encoded filenames survive backups', () => {
  const store = memory();
  const input = [
    {url:'/post%25.html',title:'百分比',date:'2026-02-30',savedAt:-1},
    {url:'/category/%25e9%2596%25b1.html',title:'Legacy encoded slug',date:'2024-02-29'},
    {url:'/p3',title:' '.repeat(1000)+'Title',date:'',savedAt:3},
  ];
  store.setItem(core.key(''), JSON.stringify(input));
  const normalized = core.load(store,'');
  assert.equal(normalized.length,3);
  assert.equal(normalized[0].date,'');
  assert.equal(normalized[0].savedAt,0);
  assert.equal(normalized[1].date,'2024-02-29');
  assert.equal(normalized[2].title,'Title');
  const fresh = memory();
  assert.deepEqual(core.importBackup(fresh,'',core.exportBackup(store,'')).items,normalized);
  assert.equal(store.getItem(core.key('')),JSON.stringify(input));
});

test('reject nested dangerous escapes and bound both raw and encoded paths', () => {
  for (const url of [
    '/%252e%252e/other','/%25%32%65%25%32%65/other','/a%252fother',
    '/a%255cother','/a%2500','/a%0a','/a%257f','/a%01','/a%FF',
    '/'+ 'a'.repeat(2000),'/'+ '閱'.repeat(224),
  ]) assert.equal(core.canonicalPath(url),null,url.slice(0,80));
  for (const url of ['/post%25.html','/%25e9%2596%25b1.html','/閱讀.html','/a%20b']) {
    const canonical=core.canonicalPath(url);
    assert.ok(canonical,url);
    assert.equal(core.canonicalPath(canonical),canonical);
  }
  const store=memory();
  const input={url:'/valid',title:'valid',date:'2026-02-29'};
  const saved=core.toggle(store,'',input,-4);
  assert.equal(saved.items[0].date,'');
  assert.equal(saved.items[0].savedAt,0);
  const before=store.getItem(core.key(''));
  const bad={format:'leo-reading-collection',version:1,items:[{...input,savedAt:0}]};
  assert.throws(()=>core.importBackup(store,'',JSON.stringify(bad)),/Invalid backup/);
  assert.equal(store.getItem(core.key('')),before);
});

test('maximum-size normalized collection exports within the v1 import byte limit', () => {
  const store=memory();
  // A control character occupies six JSON bytes; this is a worst-case title.
  const entries=Array.from({length:core.LIMIT},(_,i)=>({
    url:'/'+String(i).padStart(3,'0')+'a'.repeat(1996),
    title:'\u0001'.repeat(1000),date:'2024-02-29',savedAt:Number.MAX_VALUE,
  }));
  store.setItem(core.key(''),JSON.stringify(entries));
  const backup=core.exportBackup(store,'');
  assert.ok(Buffer.byteLength(backup,'utf8')<=core.MAX_BACKUP_BYTES);
  assert.deepEqual(core.importBackup(memory(),'',backup).items,entries);
});
