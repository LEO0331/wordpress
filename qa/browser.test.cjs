/* Browser integration tests against the built project-site path. */
const {test,before,after} = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const axe = require('axe-core');
const root = path.resolve(__dirname,'../my-site/_site');
const base = '/wordpress/';
const results = path.resolve(__dirname,'../qa-results');
let browser, server, origin, catalog;

const mime = {'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css',
  '.json':'application/json','.webmanifest':'application/manifest+json','.xml':'application/xml',
  '.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp',
  '.svg':'image/svg+xml','.avif':'image/avif'};

before(async()=>{
  catalog=JSON.parse(await fs.readFile(path.join(root,'reading-catalog.json'),'utf8'));
  assert.ok(catalog.length);
  await fs.mkdir(results,{recursive:true});
  server=http.createServer(async(req,res)=>{
    try {
      const url=new URL(req.url,'http://localhost');
      if(!url.pathname.startsWith(base)) {res.writeHead(404).end();return;}
      const file=path.resolve(root,decodeURIComponent(url.pathname.slice(base.length)));
      if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(404).end();return;}
      const stat=await fs.stat(file);
      if(stat.isDirectory()&&!url.pathname.endsWith('/')) {
        res.writeHead(301,{Location:url.pathname+'/'+url.search}).end();return;
      }
      const target=stat.isDirectory()?path.join(file,'index.html'):file;
      const body=await fs.readFile(target);
      res.writeHead(200,{'Content-Type':mime[path.extname(target)]||'application/octet-stream'}).end(body);
    }catch(_){res.writeHead(404).end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true});
});
after(async()=>{
  if(browser) await browser.close();
  if(server) await new Promise(resolve=>server.close(resolve));
});
function url(relative=''){return origin+base+relative.replace(/^\//,'');}
async function withPage(name,fn,options={}){
  const context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce',serviceWorkers:'block',...options});
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  const page=await context.newPage();
  try {await fn(page,context);}
  catch(error){await page.screenshot({path:path.join(results,name+'.png'),fullPage:true}).catch(()=>{});throw error;}
  finally{await context.close();}
}
async function go(page,relative=''){
  const response=await page.goto(url(relative),{waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200,relative);
}
async function visible(locator){await locator.waitFor({state:'visible'});}
function articleHref(entry){return new URL(url(entry.url)).pathname;}

test('homepage skip link, direct navigation, carousel and rediscovery',async()=>{
  await withPage('homepage',async(page)=>{
    await go(page);
    await page.keyboard.press('Tab');
    assert.equal(await page.locator(':focus').getAttribute('class'),'skip-link');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator(':focus').getAttribute('id'),'main-content');
    const navigation = page.locator('.archive-navigation');
    const links = navigation.locator('a');
    assert.equal(await links.count(), 9);
    for (const destination of ['stats/', 'categories/', 'about/']) {
      await visible(navigation.locator('a[href="/wordpress/' + destination + '"]'));
    }
    assert.equal(await navigation.locator('details, summary').count(), 0);
    const rows = await links.evaluateAll(items => items.map(item => Math.round(item.getBoundingClientRect().top)));
    assert.equal(new Set(rows).size, 1, 'desktop primary navigation should share one row');
    const track=page.locator('#book-carousel-track');
    const next=page.locator('[data-carousel-next]');
    await visible(next);
    assert.ok((await next.getAttribute('aria-label')).includes('下一組'));
    assert.ok((await page.locator('[data-carousel-prev]').getAttribute('aria-label')).includes('上一組'));
    await next.click();
    await page.waitForFunction(()=>document.querySelector('#book-carousel-track').scrollLeft>0);
    assert.ok(await track.evaluate(el=>el.scrollLeft>0));
    const before=await page.locator('#rediscover-list a').evaluateAll(links=>links.map(a=>a.href));
    await page.locator('#rediscover-scope').selectOption('books');
    await page.locator('[data-rediscover-next]').click();
    await page.waitForFunction(()=>document.querySelector('[data-rediscover-status]').textContent.includes('已更新'));
    const actual=await page.locator('#rediscover-list a').evaluateAll(links=>links.map(a=>a.pathname));
    const books=new Set(catalog.filter(x=>x.book).map(articleHref));
    assert.equal(actual.length,3);
    assert.equal(new Set(actual).size,3);
    assert.ok(actual.every(href=>books.has(href)));
    assert.ok(actual.every(href=>!before.includes(origin+href)));
    // The real archive currently has collapsed content; fail if its control
    // disappears rather than silently skipping the pagination assertion.
    const list=page.locator('.js-paginated-list').filter({has:page.locator('.paged-item.is-collapsed')}).first();
    assert.ok(await list.count(),'homepage needs a paginated list');
    const more=page.locator('.js-load-more[aria-controls="'+await list.getAttribute('id')+'"]');
    await visible(more);
    const hidden=list.locator('.paged-item.is-collapsed');
    const remaining=await hidden.count();
    const batch=Number(await list.getAttribute('data-batch'));
    const firstHref=await hidden.first().locator('a[href]').first().getAttribute('href');
    await more.click();
    assert.equal(await hidden.count(),Math.max(0,remaining-batch));
    assert.equal(await page.locator(':focus').getAttribute('href'),firstHref);
  });
});

test('search finds bilingual content and handles repeated and missing queries',async()=>{
  await withPage('search',async(page)=>{
    await go(page);
    await page.locator('#home-search-input').fill('投資 ETF');
    await page.locator('.home-search button').click();
    await page.waitForURL('**/search/?q=*');
    await visible(page.locator('#site-search-results li').first());
    assert.ok((await page.locator('#site-search-status').textContent()).includes('找到'));
    await page.locator('#site-search-input').fill('投資');
    await page.locator('#site-search-form button').click();
    await visible(page.locator('#site-search-results li').first());
    assert.ok(await page.locator('#site-search-results li').count()>0);
    await page.locator('#site-search-input').fill('zzzz_no_archive_match_1234567');
    await page.locator('#site-search-form button').click();
    await page.waitForFunction(()=>document.querySelector('#site-search-status').textContent.includes('找不到'));
    assert.equal(await page.locator('#site-search-results li').count(),0);
  });
});

test('controlled homepage and search pagination fixtures exercise every batch',async()=>{
  await withPage('pagination',async(page,context)=>{
    const fixtureUrl=url('qa-pagination-fixture/');
    const items=Array.from({length:7},(_,i)=>'<li class="paged-item'+(i>=2?' is-collapsed':'')+'"><a href="#p'+i+'">Post '+i+'</a></li>').join('');
    await page.route(fixtureUrl,route=>route.fulfill({contentType:'text/html',body:
      '<!doctype html><html lang="zh-Hant"><head><link rel="stylesheet" href="'+url('assets/main.css')+'"><script defer src="'+url('assets/js/home-pagination.js')+'"></script></head><body>'+
      '<ul id="fixture-list" data-batch="2">'+items+'</ul><button class="js-load-more" aria-controls="fixture-list" hidden>More</button></body></html>'}));
    await go(page,'qa-pagination-fixture/');
    const more=page.locator('.js-load-more');
    const collapsed=page.locator('#fixture-list .is-collapsed');
    await visible(more);
    assert.equal(await collapsed.count(),5);
    assert.equal(await collapsed.first().isVisible(),false);
    for(const [remaining,focus] of [[3,'#p2'],[1,'#p4'],[0,'#p6']]){
      await more.click();
      assert.equal(await collapsed.count(),remaining);
      assert.equal(await page.locator(':focus').getAttribute('href'),focus);
    }
    assert.equal(await more.isVisible(),false);
    assert.equal(await page.locator('#fixture-list li:visible').count(),7);

    // Serve a fixed 45-result index to the real search UI, independent of
    // current WordPress content and search-ranking tie behavior.
    const entries=Array.from({length:45},(_,i)=>({
      url:'/qa-result-'+String(i).padStart(2,'0')+'.html',title:'Fixture '+i,
      date:'2024-01-01',categories:[],tags:[],body:'paginationfixture',
    }));
    await context.route(url('search-index.json'),route=>route.fulfill({json:entries}));
    await go(page,'search/?q=paginationfixture');
    const rows=page.locator('#site-search-results li');
    const next=page.locator('#site-search-more');
    await visible(rows.first());
    assert.equal(await rows.count(),20);
    await visible(next);
    await next.click();
    assert.equal(await rows.count(),40);
    assert.equal(await page.locator(':focus').getAttribute('href'),await rows.nth(20).locator('a').getAttribute('href'));
    await visible(next);
    await next.click();
    assert.equal(await rows.count(),45);
    assert.equal(await page.locator(':focus').getAttribute('href'),await rows.nth(40).locator('a').getAttribute('href'));
    assert.equal(await next.isVisible(),false);
    const hrefs=await rows.locator('a').evaluateAll(links=>links.map(link=>link.getAttribute('href')));
    assert.equal(new Set(hrefs).size,45);
    assert.ok((await page.locator('#site-search-status').textContent()).includes('已顯示 45 篇'));
  });
});

test('book filters survive navigation, reload and reset',async()=>{
  await withPage('book-filters',async(page)=>{
    await go(page,'books/');
    await visible(page.locator('#book-library-filters'));
    const cards=page.locator('#book-archive-list > li');
    const count=await cards.count();
    const category=await page.locator('#book-category option').nth(1).getAttribute('value');
    await page.locator('#book-category').selectOption(category);
    await page.locator('#book-sort').selectOption('oldest');
    const visibleCards=page.locator('#book-archive-list > li:not([hidden])');
    assert.ok(await visibleCards.count()>0);
    assert.ok(await visibleCards.count()<=count);
    assert.equal(new URL(page.url()).searchParams.get('category'),category);
    const href=await visibleCards.first().locator('a').getAttribute('href');
    await visibleCards.first().locator('a').click();
    await page.waitForURL(new URL(href,origin).href);
    await page.goBack();
    await visible(page.locator('#book-library-filters'));
    assert.equal(await page.locator('#book-category').inputValue(),category);
    await page.reload();
    await visible(page.locator('#book-library-filters'));
    assert.equal(await page.locator('#book-sort').inputValue(),'oldest');
    await page.locator('#book-library-filters button[type=reset]').click();
    await page.waitForFunction(()=>!new URL(location.href).searchParams.has('category'));
    assert.equal(await visibleCards.count(),count);
  });
});

test('bookmark persistence, export, cross-context import, duplicate and invalid backups',async()=>{
  let exported;
  await withPage('bookmark-export',async(page)=>{
    await go(page,'books/');
    const bookmark=page.locator('[data-bookmark-url]').first();
    await visible(bookmark);
    await bookmark.click();
    assert.equal(await bookmark.getAttribute('aria-pressed'),'true');
    await page.reload();
    await visible(bookmark);
    assert.equal(await bookmark.getAttribute('aria-pressed'),'true');
    await go(page,'collection/');
    await visible(page.locator('#collection-list li'));
    assert.equal(await page.locator('#collection-list li').count(),1);
    const downloadPromise=page.waitForEvent('download');
    await page.locator('[data-export-collection]').click();
    const download=await downloadPromise;
    exported=await fs.readFile(await download.path());
    assert.equal(JSON.parse(exported).items.length,1);
  });
  await withPage('bookmark-import',async(page)=>{
    await go(page,'collection/');
    const input=page.locator('#collection-import-file');
    await visible(input);
    async function upload(buffer){
      await input.setInputFiles({name:'backup.json',mimeType:'application/json',buffer});
      await page.locator('[data-import-submit]').click();
      await page.waitForFunction(()=>!document.querySelector('#collection-import-file').disabled&&!document.querySelector('#collection-import-file').files.length);
    }
    await upload(exported);
    assert.equal(await page.locator('#collection-list li').count(),1);
    await upload(exported);
    assert.equal(await page.locator('#collection-list li').count(),1);
    await upload(Buffer.from('{"invalid":true}'));
    assert.ok((await page.locator('[data-collection-status]').textContent()).includes('無法匯入'));
    assert.equal(await page.locator('#collection-list li').count(),1);
    await page.locator('[data-remove-bookmark]').click();
    assert.equal(await page.locator('#collection-list li').count(),0);
    assert.equal(await page.locator(':focus').getAttribute('id'),'collection-count');
  });
});

test('320px reflow and static content without JavaScript',async()=>{
  await withPage('mobile',async(page)=>{
    for(const relative of ['','books/','search/','collection/','stats/']){
      await go(page,relative);
      await page.evaluate(()=>document.fonts.ready);
      const width=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth}));
      assert.ok(width.scroll<=width.client+1,relative+' horizontal overflow '+JSON.stringify(width));
      const group = page.locator('.archive-nav-group a');
      assert.equal(await group.count(), 3);
      for (const link of await group.all()) await visible(link);
      const rows = await group.evaluateAll(items => items.map(item => Math.round(item.getBoundingClientRect().top)));
      assert.equal(new Set(rows).size, 1, 'the three additional links stay together on mobile');
    }
  },{viewport:{width:320,height:760}});
  await withPage('no-js',async(page)=>{
    await go(page);
    const items=page.locator('.paged-item.is-collapsed');
    assert.ok(await items.count()>0);
    await visible(items.first());
    await go(page,'books/');
    assert.ok(await page.locator('#book-archive-list > li').count()>0);
    await visible(page.locator('#book-archive-list > li').first());
  },{javaScriptEnabled:false});
});

test('offline service worker serves cached pages and navigation-only fallback',async()=>{
  await withPage('offline',async(page,context)=>{
    await go(page,'archive/');
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await go(page,'archive/');
    await page.waitForFunction(async()=>!!(await caches.match(location.href)));
    await context.setOffline(true);
    await page.reload({waitUntil:'domcontentloaded'});
    assert.ok((await page.locator('h1').textContent()).includes('文章彙整'));
    await page.goto(url('uncached-offline-test/'),{waitUntil:'domcontentloaded'});
    assert.equal(await page.locator('h1').textContent(),'目前離線');
    assert.equal(await page.evaluate(async()=>{
      try {await fetch('../search-index.json');return 'unexpected response';} catch(_){return 'network error';}
    }),'network error');
  },{serviceWorkers:'allow'});
});

test('axe-core WCAG A/AA checks for application pages and an article',async()=>{
  await withPage('accessibility',async(page)=>{
    const sample=catalog.find(x=>x.book);
    const paths=['','books/','search/','collection/','stats/',sample.url];
    const violations=[];
    for(const relative of paths){
      await go(page,relative);
      await page.evaluate(()=>document.fonts.ready);
      await page.addScriptTag({content:axe.source});
      const report=await page.evaluate(async()=>await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}));
      for(const v of report.violations) violations.push({page:relative||'/',id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))});
    }
    await fs.writeFile(path.join(results,'axe-report.json'),JSON.stringify(violations,null,2));
    assert.deepEqual(violations,[],'Accessibility violations; see qa-results/axe-report.json');
  });
});
