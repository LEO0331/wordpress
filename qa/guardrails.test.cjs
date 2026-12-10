const test = require('node:test');
const assert = require('node:assert/strict');
const { ESLint } = require('eslint');

const eslint = new ESLint();
async function ruleIds(code, filePath) {
  const [result] = await eslint.lintText(code, { filePath });
  assert.equal(result.fatalErrorCount, 0, JSON.stringify(result.messages));
  return result.messages.map(message => message.ruleId);
}

test('DOM and network access do not leak into pure core modules', async () => {
  for (const name of ['collection-core', 'discovery-core']) {
    const filePath = 'my-site/assets/js/' + name + '.js';
    assert.ok((await ruleIds('document.querySelector("a");', filePath)).includes('no-restricted-globals'));
    assert.ok((await ruleIds('globalThis.fetch("/index.json");', filePath)).includes('no-restricted-properties'));
    assert.deepEqual(await ruleIds('module.exports = storage => storage.getItem("key");', filePath), []);
  }
});

test('untrusted HTML sinks and direct bookmark storage writes are rejected', async () => {
  const filePath = 'my-site/assets/js/site-search.js';
  for (const source of [
    'document.body.innerHTML = location.hash;',
    'document.body["outerHTML"] = location.hash;',
    'document.body.insertAdjacentHTML("beforeend", location.hash);',
    'localStorage.setItem("key", "value");',
    'window.localStorage["removeItem"]("key");',
  ]) {
    assert.ok((await ruleIds(source, filePath)).includes('no-restricted-syntax'), source);
  }
  assert.deepEqual(await ruleIds('document.body.textContent = location.hash;', filePath), []);
  assert.deepEqual(await ruleIds('window.CollectionCore.load(window.localStorage, "");', filePath), []);
  assert.deepEqual(await ruleIds('localStorage.setItem("reading-sounds-volume", "20");',
    'my-site/assets/js/reading-sounds.js'), []);
});
