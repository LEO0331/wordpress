const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../../assets/js/discovery-core');
const books = [
  { title: '持續買進 ETF', categories: ['投資', '商業理財'], tags: ['理財'], date: '2026-08-16', body: '長期投資的紀律', url: '/a' },
  { title: 'Why We Die', categories: ['生醫新知'], tags: [], date: '2026-09-05', body: 'ETF is an unrelated example', url: '/b' },
  { title: '投資思考', categories: ['投資'], tags: ['ETF'], date: '2024-01-01', body: '投資的長期報酬', url: '/c' }
];
test('Chinese and case-insensitive English with width normalization', () => {
  assert.deepEqual(core.search(core.prepare(books), '投資 ＥＴＦ').map(x => x.url), ['/a', '/c']);
});
test('title outranks body; missing and empty queries return no matches', () => {
  assert.equal(core.search(core.prepare(books), 'ETF')[0].url, '/a');
  assert.deepEqual(core.search(core.prepare(books), 'unknown'), []);
  assert.deepEqual(core.search(core.prepare(books), '   '), []);
});
test('category, year and multiword filters combine without mutating source', () => {
  assert.deepEqual(core.filterBooks(books, {category:'商業理財',year:'2026',query:'etf 投資'}).map(x=>x.url), ['/a']);
  assert.deepEqual(core.filterBooks(books, {category:'投資',year:'2024',query:''}).map(x=>x.url), ['/c']);
  assert.deepEqual(core.filterBooks(books, {sort:'oldest'}).map(x=>x.url), ['/c','/a','/b']);
  assert.deepEqual(core.filterBooks(books, {sort:'newest'}).map(x=>x.url), ['/b','/a','/c']);
  assert.equal(core.filterBooks(books, {sort:'title'}).length, 3);
  assert.deepEqual(books.map(x=>x.url), ['/a','/b','/c']);
});
test('snippet centers on body match and handles Unicode', () => {
  const body = '前'.repeat(180) + '投資' + '後'.repeat(180);
  assert.ok(core.snippet(body, '投資', 100).includes('投資'));
  assert.ok(core.snippet(body, '投資', 100).startsWith('…'));
  assert.equal(core.snippet('短文', '短', 100), '短文');
});

test('repeated field matches do not inflate relevance; newer date breaks ties', () => {
  const entries = [
    { title: '投資思考', categories: ['投資'], tags: ['投資', 'ETF'], body: '投資 ETF', date: '2024-01-01', url: '/old' },
    { title: 'ETF 指南', categories: ['投資'], tags: [], body: '', date: '2026-01-01', url: '/new' },
    { title: '其他主題', categories: ['投資'], tags: ['ETF'], body: '投資 ETF', date: '2026-12-01', url: '/metadata' }
  ];
  assert.deepEqual(core.search(core.prepare(entries), '投資 ETF').map(x => x.url),
    ['/new', '/old', '/metadata']);
});
test('complete title phrase outranks split field matches', () => {
  const entries = [
    { title: '投資 ETF', date: '2024-01-01', url: '/phrase' },
    { title: 'ETF 的投資策略', date: '2026-01-01', url: '/split' },
    { title: '投資', tags: ['ETF'], date: '2026-12-01', url: '/topic' }
  ];
  assert.deepEqual(core.search(core.prepare(entries), '投資 ETF').map(x => x.url),
    ['/phrase', '/split', '/topic']);
});

test('book filters round trip through shareable URLs and reject unavailable values', () => {
  const state = {query:'投資 ETF',category:'商業理財',year:'2026',sort:'title'};
  const encoded = core.writeBookFilters('?source=home', state);
  assert.deepEqual(core.readBookFilters(encoded,['商業理財'],['2026']),state);
  assert.equal(new URLSearchParams(encoded).get('source'),'home');
  assert.deepEqual(core.readBookFilters('?category=bad&year=1900&sort=bad',['商業理財'],['2026']),{query:'',category:'',year:'',sort:'newest'});
  assert.equal(core.writeBookFilters(encoded,{query:'',category:'',year:'',sort:'newest'}),'source=home');
  assert.equal(core.readBookFilters('?q='+'x'.repeat(300),[],[]).query.length,200);
});
