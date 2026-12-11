import globals from 'globals';

const browserFiles = ['my-site/assets/js/*.js'];
const coreFiles = ['my-site/assets/js/collection-core.js', 'my-site/assets/js/discovery-core.js'];
const correctness = {
  'no-undef': 'error',
  'no-unreachable': 'error',
  'no-dupe-keys': 'error',
  'no-duplicate-case': 'error',
  'no-func-assign': 'error',
  'no-const-assign': 'error',
  'no-unsafe-finally': 'error',
  'no-eval': 'error',
  'no-implied-eval': 'error',
};
const htmlSinks = [
  { selector: "MemberExpression[property.name=/^(innerHTML|outerHTML|insertAdjacentHTML)$/]", message: 'Use DOM construction and textContent, not raw HTML sinks.' },
  { selector: "MemberExpression[computed=true][property.value=/^(innerHTML|outerHTML|insertAdjacentHTML)$/]", message: 'Use DOM construction and textContent, not raw HTML sinks.' },
  { selector: "MemberExpression[object.name='document'][property.name=/^(write|writeln)$/]", message: 'Do not write raw document HTML.' },
];
const directStorage = [
  { selector: "CallExpression[callee.object.name='localStorage'][callee.property.name=/^(getItem|setItem|removeItem|clear)$/]", message: 'Pass bookmark storage to CollectionCore; do not manipulate it in UI modules.' },
  { selector: "CallExpression[callee.object.property.name='localStorage'][callee.property.name=/^(getItem|setItem|removeItem|clear)$/]", message: 'Pass bookmark storage to CollectionCore; do not manipulate it in UI modules.' },
  { selector: "CallExpression[callee.object.name='localStorage'][callee.property.value=/^(getItem|setItem|removeItem|clear)$/]", message: 'Pass bookmark storage to CollectionCore; do not manipulate it in UI modules.' },
  { selector: "CallExpression[callee.object.property.name='localStorage'][callee.property.value=/^(getItem|setItem|removeItem|clear)$/]", message: 'Pass bookmark storage to CollectionCore; do not manipulate it in UI modules.' },
];

export default [
  { ignores: ['my-site/_site/**', 'qa-results/**', '.qa-tools/**', '.lighthouseci/**'] },
  {
    files: browserFiles,
    languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: globals.browser },
    rules: {
      ...correctness,
      'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'all', caughtErrorsIgnorePattern: '^_' }],
      'no-restricted-syntax': ['error', ...htmlSinks],
    },
  },
  {
    files: coreFiles,
    languageOptions: { globals: { module: 'readonly' } },
    rules: {
      'no-restricted-globals': ['error', 'document', 'window', 'localStorage', 'sessionStorage', 'fetch', 'navigator'],
      'no-restricted-properties': ['error',
        { object: 'globalThis', property: 'document' },
        { object: 'globalThis', property: 'window' },
        { object: 'globalThis', property: 'localStorage' },
        { object: 'globalThis', property: 'sessionStorage' },
        { object: 'globalThis', property: 'fetch' },
        { object: 'globalThis', property: 'navigator' },
      ],
    },
  },
  {
    files: browserFiles,
    // Reading sounds stores its unrelated volume preference; the core accepts injected storage.
    ignores: [...coreFiles, 'my-site/assets/js/reading-sounds.js'],
    rules: { 'no-restricted-syntax': ['error', ...htmlSinks, ...directStorage] },
  },
  {
    files: ['my-site/sw.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: globals.serviceworker },
    rules: correctness,
  },
  {
    files: ['my-site/scripts/tests/*.test.js', 'qa/*.cjs'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'commonjs', globals: globals.node },
    rules: correctness,
  },
  {
    // Playwright serializes evaluate/waitForFunction callbacks into the browser.
    // Keep the extra globals scoped to this hybrid Node/browser test file.
    files: ['qa/browser.test.cjs'],
    languageOptions: {
      globals: { document: 'readonly', window: 'readonly', location: 'readonly', caches: 'readonly', navigator: 'readonly' },
    },
  },
];
