const test = require('node:test');
const assert = require('node:assert/strict');
const collection = require('../../assets/js/collection-core');
const discovery = require('../../assets/js/discovery-core');

// Deterministic, bounded generated cases. Seeds are recorded in test names and
// can be replayed without adding a package or relying on Math.random().
function random(seed) {
  let state=seed>>>0;
  return limit => {
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return Math.floor(state/4294967296*limit);
  };
}
function memory() {
  const map=new Map();
  return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
}
const seeds=[0x12345678,0x9e3779b9,0xdecafbad,0xabcdef01];
// Delimit literal percent tokens so adjacent random ASCII digits cannot
// accidentally create nested control escapes in the valid-input generator.
const alphabet=['a','Z','0','閱','讀','é','🙂','%25-','%E9%96%B1','%20','-','_'];
function word(next) {
  return Array.from({length:1+next(10)},()=>alphabet[next(alphabet.length)]).join('');
}
function record(next,i) {
  return {url:'/category-'+i+'/'+word(next)+'.html',title:'Book '+word(next),
    date:next(2)?'2024-02-29':'',savedAt:next(100000)};
}
function wrap(items) {
  return JSON.stringify({format:'leo-reading-collection',version:1,items});
}

for (const seed of seeds) {
  test('generated canonical URL and backup round trips; seed '+seed,()=>{
    const next=random(seed), source=memory();
    for(let i=0;i<125;i++){
      const entry=record(next,i);
      const canonical=collection.canonicalPath(entry.url);
      assert.ok(canonical,entry.url);
      assert.equal(collection.canonicalPath(canonical),canonical,entry.url);
      assert.equal(collection.toggle(source,'/wordpress',entry,entry.savedAt).saved,true);
    }
    const expected=collection.load(source,'/wordpress');
    const dest=memory(), backup=collection.exportBackup(source,'/wordpress');
    assert.deepEqual(collection.importBackup(dest,'',backup).items,expected);
    assert.equal(collection.importBackup(dest,'',backup).added,0);
    assert.deepEqual(collection.load(dest,''),expected);
  });

  test('generated unsafe and malformed paths cannot enter collection; seed '+seed,()=>{
    const next=random(seed), store=memory();
    const dangerous=['..','%2e%2e','%252e%252e','%25%32%65%25%32%65','%2f','%252f','%5c','%255c','%00','%2500','%0d','%257f','%zz','%FF','\\'];
    for(let i=0;i<125;i++){
      const entry=record(next,i);
      // Choose arbitrary prefixes/suffixes but keep the hostile segment intact.
      const url='/'+word(next)+'/'+dangerous[next(dangerous.length)]+'/'+word(next);
      assert.equal(collection.canonicalPath(url),null,url);
      const before=store.getItem(collection.key(''));
      assert.throws(()=>collection.toggle(store,'',{...entry,url},i),/Invalid article/);
      assert.throws(()=>collection.importBackup(store,'',wrap([{...entry,url}])),/Invalid backup/);
      assert.equal(store.getItem(collection.key('')),before);
    }
  });

  test('bookmark storage agrees with independent sequence model; seed '+seed,()=>{
    const next=random(seed), store=memory();
    const bases=['','/wordpress'];
    const model=[[],[]];
    const items=Array.from({length:24},(_,i)=>({url:'/p'+i,title:'Post '+i,date:'2024-02-29',savedAt:i}));
    for(let step=0;step<200;step++){
      const side=next(2), base=bases[side], item=items[next(items.length)];
      const op=next(4);
      if(op===0){
        const index=model[side].findIndex(x=>x.url===item.url);
        const exists=index>=0;
        if(exists)model[side].splice(index,1);
        else model[side].unshift({...item,savedAt:step});
        const actual=collection.toggle(store,base,item,step);
        assert.equal(actual.saved,!exists);
        assert.deepEqual(actual.items,model[side]);
      }else if(op===1){
        const incoming=Array.from({length:1+next(6)},()=>items[next(items.length)]);
        let added=0;
        for(const value of incoming){
          if(!model[side].some(x=>x.url===value.url)){model[side].push({...value});added++;}
        }
        const actual=collection.importBackup(store,base,wrap(incoming));
        assert.equal(actual.added,added);
        assert.equal(actual.skipped,incoming.length-added);
      }else if(op===2){
        const before=store.getItem(collection.key(base));
        assert.throws(()=>collection.importBackup(store,base,wrap([item,{...item,savedAt:-1}])),/Invalid backup/);
        assert.equal(store.getItem(collection.key(base)),before);
      }else{
        assert.deepEqual(collection.importBackup(memory(),'',collection.exportBackup(store,base)).items,model[side]);
      }
      for(let i=0;i<2;i++)assert.deepEqual(collection.load(store,bases[i]),model[i],'step '+step);
    }
  });

  test('generated search and filter results agree with membership oracle; seed '+seed,()=>{
    const next=random(seed);
    const vocabulary=['投資','ETF','閱讀','科學','財務'];
    const norm=value=>String(value).normalize('NFKC').toLowerCase().trim();
    const choose=()=>vocabulary[next(vocabulary.length)];
    for(let trial=0;trial<75;trial++){
      const entries=Array.from({length:25},(_,i)=>({
        url:'/p'+i,title:choose()+' '+choose(),categories:[choose()],tags:[choose()],
        body:choose()+' '+choose(),date:next(2)?'2024-01-01':'2025-01-01',
      }));
      const original=JSON.stringify(entries);
      const terms=[choose(),choose()].map(norm);
      const query=terms.join(' ');
      const expected=entries.filter(e=>terms.every(t=>[e.title,e.categories.join(' '),e.tags.join(' '),e.body].some(field=>norm(field).includes(t)))).map(e=>e.url).sort();
      const actual=discovery.search(discovery.prepare(entries),query).map(e=>e.url).sort();
      assert.deepEqual(actual,expected);
      const category=choose(),year=next(2)?'2024':'2025';
      const filters={query,category,year,sort:'oldest'};
      const books=discovery.filterBooks(entries,filters);
      const expectedBooks=entries.filter(e=>e.categories.includes(category)&&e.date.startsWith(year)&&
        terms.every(t=>norm([e.title,...e.categories,...e.tags,e.date].join(' ')).includes(t))).map(e=>e.url).sort();
      assert.deepEqual(books.map(e=>e.url).sort(),expectedBooks);
      assert.ok(books.every((e,i)=>i===0||books[i-1].date<=e.date));
      assert.deepEqual(discovery.readBookFilters(discovery.writeBookFilters('source=home',filters),[category],[year]),filters);
      assert.equal(JSON.stringify(entries),original);
    }
  });
}
