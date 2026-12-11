const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../../sw.js'), 'utf8');

function harness(scope = '/wordpress/') {
  const origin = 'https://example.test';
  const listeners = {};
  const data = new Map();
  let network = async () => new Response('ok', {headers:{'content-type':'text/html'}});
  const key = request => typeof request === 'string' ? request : request.url;
  const caches = {
    keys: async () => [...data.keys()],
    delete: async name => data.delete(name),
    open: async name => {
      if (!data.has(name)) data.set(name,new Map());
      const entries = data.get(name);
      return {match: async req => entries.get(key(req))?.clone(),
        put: async (req,res) => entries.set(key(req),res.clone()),
        delete: async req => entries.delete(key(req)),
        keys: async () => [...entries.keys()].map(url=>({url}))};
    }
  };
  const self = {registration:{scope:origin+scope}, addEventListener:(n,fn)=>listeners[n]=fn,
    skipWaiting:async()=>{},clients:{claim:async()=>{}}};
  vm.runInNewContext(source,{self,caches,URL,Response,fetch:(...a)=>network(...a)});
  async function lifecycle(name) {
    let done;
    listeners[name]({waitUntil:p=>{done=p;}});
    await done;
  }
  async function request(path, options={}) {
    let response, done;
    const url = path.startsWith('https:') ? path : origin+path;
    listeners.fetch({request:{url,method:'GET',mode:'cors',headers:new Headers(),...options},
      respondWith:p=>{response=p;},waitUntil:p=>{done=p;}});
    if (!response) return undefined;
    const result = await response;
    await done;
    return result;
  }
  return {data,caches,lifecycle,request,setNetwork:fn=>{network=fn;},prefix:'leo-blog:'+scope+':v3:'};
}
test('activation removes only old owned caches and install stores offline page', async()=>{
  const h=harness();
  for(const name of ['unrelated-project','leo-blog:/other/:v2:pages','leo-blog:/wordpress/:v2:pages','leo-blog-cache-v2']) await h.caches.open(name);
  await h.lifecycle('install'); await h.lifecycle('activate');
  assert.ok(h.data.has('unrelated-project'));
  assert.ok(h.data.has('leo-blog:/other/:v2:pages'));
  assert.ok(!h.data.has('leo-blog:/wordpress/:v2:pages'));
  assert.ok(!h.data.has('leo-blog-cache-v2'));
  assert.ok(h.data.has(h.prefix+'offline'));
});
test('network-first, bounded pages and navigation-only fallback', async()=>{
  const h=harness();
  await h.lifecycle('install');
  for(let i=0;i<30;i++) await h.request('/wordpress/post-'+i,{mode:'navigate'});
  assert.equal(h.data.get(h.prefix+'pages').size,24);
  h.setNetwork(async()=>{throw Error('offline');});
  assert.equal(await (await h.request('/wordpress/post-29',{mode:'navigate'})).text(),'ok');
  assert.equal(await (await h.request('/wordpress/missing',{mode:'navigate'})).text(),'ok');
  assert.equal((await h.request('/wordpress/search-index.json')).type,'error');
  assert.equal((await h.request('/wordpress/assets/main.css')).type,'error');
});
test('failed and wrong-type responses not cached; out-of-scope and originals bypass', async()=>{
  const h=harness();
  h.setNetwork(async()=>new Response('missing',{status:404,headers:{'content-type':'text/html'}}));
  assert.equal((await h.request('/wordpress/not-found',{mode:'navigate'})).status,404);
  assert.equal(h.data.has(h.prefix+'pages'),false);
  h.setNetwork(async()=>new Response('html',{headers:{'content-type':'text/html'}}));
  await h.request('/wordpress/search-index.json');
  assert.equal(h.data.has(h.prefix+'indexes'),false);
  for(const path of ['/other/page','https://external.test/x','/wordpress/assets/images/original.jpg','/wordpress/assets/main.css?v=1']) assert.equal(await h.request(path),undefined);
});
test('content-addressed images cache-first; mutable indexes network-first',async()=>{
  const h=harness();let calls=0;
  const url='/wordpress/assets/images/display/'+'a'.repeat(32)+'.webp';
  h.setNetwork(async()=>{calls++;return new Response('image',{headers:{'content-type':'image/webp'}});});
  await h.request(url);await h.request(url);assert.equal(calls,1);
  h.setNetwork(async()=>new Response(String(++calls),{headers:{'content-type':'application/json'}}));
  assert.equal(await (await h.request('/wordpress/reading-catalog.json')).text(),'2');
  assert.equal(await (await h.request('/wordpress/reading-catalog.json')).text(),'3');
});
test('root deployment remains isolated and cache failures do not block network',async()=>{
  const h=harness('/');
  h.caches.open=async()=>{throw Error('quota');};
  assert.equal(await (await h.request('/post',{mode:'navigate'})).text(),'ok');
  assert.equal(await h.request('https://other.test/post',{mode:'navigate'}),undefined);
});

test('concurrent successful cache writes honor every configured entry budget and preserve other scopes', async()=>{
  const h=harness();
  const outside=await h.caches.open('unrelated-cache');
  await outside.put('https://example.test/other',new Response('keep'));
  await h.lifecycle('install');
  h.setNetwork(async req=>{
    const path=new URL(typeof req==='string'?req:req.url).pathname;
    const type=path.endsWith('.webp')?'image/webp':path.endsWith('.js')?'application/javascript':path.endsWith('.json')?'application/json':'text/html';
    return new Response('ok',{headers:{'content-type':type}});
  });
  for(let batch=0;batch<5;batch++){
    const jobs=[];
    for(let i=0;i<25;i++){
      const n=batch*25+i;
      jobs.push(h.request('/wordpress/p'+n,{mode:'navigate'}));
      jobs.push(h.request('/wordpress/assets/js/p'+n+'.js'));
      jobs.push(h.request('/wordpress/assets/images/display/'+n.toString(16).padStart(32,'0')+'.webp'));
    }
    jobs.push(h.request('/wordpress/search-index.json'),h.request('/wordpress/reading-catalog.json'));
    await Promise.all(jobs);
    for(const [kind,max] of Object.entries({pages:24,assets:32,indexes:2,images:96})){
      assert.ok(h.data.get(h.prefix+kind).size<=max,kind+' exceeded budget');
    }
  }
  for(const [kind,max] of Object.entries({pages:24,assets:32,indexes:2,images:96})){
    assert.equal(h.data.get(h.prefix+kind).size,max);
  }
  assert.equal(h.data.get(h.prefix+'offline').size,1);
  assert.equal(await (await outside.match('https://example.test/other')).text(),'keep');
});
