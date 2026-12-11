# Maintenance runbook

## Release gates

- Verify **Workflow lint / workflow-lint**, **Lighthouse CI / lighthouse**, and **Browser QA / browser-qa** are green before merging.
- Lighthouse retains its existing four 90-point thresholds on eight representative pages. Browser QA builds the production base path and uses pinned Playwright/axe-core versions in an isolated runner directory; it does not add browser dependencies to the published site.
- After merge, confirm the main-branch Pages deployment succeeded and open the public site. The archive sync commits directly to main with GITHUB_TOKEN and explicitly invokes deployment; do not configure a blanket PR-only rule without redesigning or authorizing that automation.
- If a run has no jobs, inspect workflow annotations. If a job fails, examine the first failing step, logs, Lighthouse artifacts or browser QA reports. Fix the root cause rather than reducing checks.

## Build locally

From my-site, install Bundler/Ruby and the image dependency in a Python virtual environment, then run:

```sh
bundle install
python -m pip install --only-binary=:all: -r scripts/requirements-images.txt
bash scripts/build_site.sh /wordpress https://leo0331.github.io
```

From the repository root, with Node 22 (>=22.13) and the production build present:

```sh
npm install --prefix /tmp/leo-browser-qa --no-save --package-lock=false --ignore-scripts playwright@1.65.2 axe-core@4.14.1
/tmp/leo-browser-qa/node_modules/.bin/playwright install chromium
NODE_PATH=/tmp/leo-browser-qa/node_modules node --test qa/browser.test.cjs
```

The test server binds loopback, uses an ephemeral port and serves the built site under /wordpress/. Browser contexts isolate storage. External requests are blocked for test determinism; public external content and actual network conditions require manual checks.

## Browser and accessibility review

Browser QA checks navigation, keyboard focus, carousel, random rediscovery, bilingual search, book-filter history, bookmark export/import, 320px reflow, no-JavaScript fallback, and offline navigation. axe-core checks representative application pages and a book article against WCAG A/AA rules. Automated checks do not establish WCAG conformance. Manually verify keyboard order, 200% zoom, screen-reader announcements, touch and mobile Safari, and imported article image descriptions on representative pages. Investigate any violations; do not blanket-disable rules.

## Styles and content ownership

assets/main.scss imports Minima then ordered feature partials under _sass/archive. Keep import order to preserve the existing cascade. Edit feature-specific styles in the corresponding partial. WordPress remains the source of imported articles; avoid manual edits to sync-owned post files. Generated thumbnails are confined to _site.

## Bookmark backups

The collection page exports a versioned JSON file; importing merges by canonical article path. Existing entries take precedence, duplicates are skipped, and invalid or over-capacity backups are rejected before storage changes. Files are processed locally, not uploaded. The 500-entry limit remains. Export periodically if bookmarks matter; clearing browser data otherwise removes them.

## Routine maintenance

- Weekly: confirm WordPress sync and Pages deployment, inspect source count and last successful check in the archive.
- Monthly: review dependency alerts and CI failures; test search, bookmarks and reading navigation after updates.
- Quarterly: test a real mobile browser, offline recovery, keyboard and screen-reader flows; review Lighthouse trends and cache budgets.
- Before changes to URLs, cache namespaces, backup format or build tooling: add migration/regression tests and preserve existing archive paths. Version cache names when the cache policy changes.

No recurring backend, user accounts or analytics are required.

## Source guardrails and fast feedback

Install the development-only tools from the repository root (Node 22 >=22.13, Python 3.12, Ruby 3.4, Bundler, make and actionlint 1.7.12):

```sh
npm ci --ignore-scripts --no-audit --no-fund
python -m pip install --only-binary=:all: -r requirements-dev.txt -r my-site/scripts/requirements.txt -r my-site/scripts/requirements-images.txt
(cd my-site && bundle install)
make check-fast
make build
make build-root
make browser-setup
make test-browser
```

`make lint-source` runs ESLint, strict JSDoc/checkJs for both domain cores, Ruff correctness/unused-import rules, Ruby syntax/warnings and shell syntax. `make lint` additionally runs actionlint. `make test` runs the Ruby, Python, JavaScript and lint-rule regression tests. `make check` combines fast checks with a production build and browser QA (browser setup is a separate one-time prerequisite). Lighthouse remains a separate CI quality gate. The existing Workflow lint check now enforces the source guardrails for PRs and main.

The npm lock contains only the new lint/type tooling and its dependency closure, copied from existing verified npm lock metadata: ESLint/globals from AssistantHub at 03f0d8459b7fbbe339230f31a4efa8978b89d3e9 and TypeScript from taipei-faith-map at de9fe52835cec9f80b9cb41c614f9cba4a0af8e7. Regenerate with npm install --package-lock-only when intentionally updating dependencies, then verify with npm ci. ESLint 9 is a transitional pinned baseline; move to a supported major with a verified lock in a separate dependency update. Ruby uses its native parser, not RuboCop. The existing exact-version Playwright, axe-core and Lighthouse installation paths are unchanged apart from Node 22; their transitive dependency locking remains a follow-up.

The lint rules cover direct unsafe HTML sinks, direct localStorage method calls in UI modules (the unrelated reading-sounds preference is exempt), and DOM/network access in the two cores. They are syntactic guardrails, not a security sandbox; they cannot prove absence of aliased/computed access. Type checks cover the two cores, not every DOM adapter or untrusted JSON payload. Do not treat them as a substitute for runtime validation or the generated invariant tests.

See AGENTS.md for repository ownership and review constraints.

## Bookmark and generated-test contracts

The v1 backup format, storage key and 500-item limit are unchanged. Bookmark save/load/import share one validator. Local legacy metadata with invalid dates or negative/non-finite timestamps normalizes to an empty date or zero, and titles are capped at 1,000 UTF-16 code units. URL paths are limited to 2,000 characters after encoding as well as before encoding. Valid literal-percent filenames (including legacy percent-encoded slugs) are supported; malformed escapes, nested encoded separators, control characters and traversal segments are rejected. Invalid stored records are filtered on read as before, not rewritten merely by opening the page; after a successful storage change filtered records will no longer be present. Export a backup before upgrading if a collection contains nonstandard hand-edited entries. Explicit imports reject malformed metadata before writing, retain existing records, and normalize safe encodings. Every normalized collection should round-trip through its own v1 export, including the maximum-size JSON representation.

`npm run test:js` includes deterministic generated URL fuzzing, round-trip properties, independent bookmark operation sequences and search/filter membership oracles (four fixed seeds; test names identify replay seeds). These tests use Node's built-in runner rather than adding a property-testing dependency; they do not provide automatic shrinking or exhaustive proofs. The VM service-worker harness checks concurrent writes across all four bounded caches. Browser QA now requires pagination controls to work on the real homepage and exercises fixed seven-item homepage and 45-result search fixtures, including final partial batches, focus and hidden controls. The actual bilingual search remains independently tested. Both local `make test` and Lighthouse CI run the complete JavaScript suite. No production dependencies, WordPress post files or Lighthouse/axe quality thresholds change.

## Architecture and release checks

Homepage editorial decisions now live in `_plugins/home_curation.rb`, using Jekyll's existing newest-first document comparator, preferred cover title, configured pins, investment priority, travel/practical priority and URL deduplication. The four home includes render selection results or the unchanged sidebar. Ruby golden cases and `check_home_curation.py` validate selection, output uniqueness and pagination; the site still works without JavaScript. Build tools under `my-site/scripts` are excluded from published output.

The weekly sync prepares the archive patch only after importer tests, the production build and output validators, Ruby/JavaScript tests and the same Chromium/axe regression suite as PR Browser QA have passed. Its write job is unchanged in scope: only allowlisted content is committed; a concurrent main update still rejects a non-fast-forward push. Lighthouse remains a separate feature PR/main gate and is not repeated in the sync job. The sync is not an atomic deploy transaction: if deployment or public verification fails after the content commit, inspect the run and redeploy the verified commit (or revert a faulty content change).

The reusable Pages deployment stamps `release.json` with the exact checked-out commit and SHA-256 hashes of nine public resources. After deployment, a read-only job retries live HTTP checks of that manifest and the actual bytes of the homepage, archive, search, books, collection, statistics, both JSON indexes and CSS. This detects stale or mixed releases rather than merely accepting HTTP 200. It does not collect visitor data or add a runtime service. The expected base URL is this repository's current GitHub Pages URL; update the explicit constant in `qa/release_smoke.py` if the public domain changes. A smoke failure is a failed release verification, not an automatic rollback; a concurrent deployment may supersede an older run. Unit tests use in-memory responses. For manual verification of an already stamped release:

```sh
python qa/release_smoke.py verify FULL_COMMIT_SHA
```

Review Browser QA and smoke logs after the next actual scheduled sync. Do not trigger a sync from a feature branch or weaken the allowlisted commit path.
