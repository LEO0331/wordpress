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
