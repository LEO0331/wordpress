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

From the repository root, with Node 20+ and the production build present:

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
