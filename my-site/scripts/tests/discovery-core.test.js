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
