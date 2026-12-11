# Repository instructions

## Architecture and ownership

- Keep production static: Jekyll, Liquid, SCSS and dependency-free browser JavaScript. No runtime service, database, authentication, framework or analytics by default.
- WordPress owns API-managed posts and downloaded originals. Do not edit imported post bodies to fix recurring issues; repair the importer or shared build/render pipeline. Preserve XML-imported legacy content and private exports.
- `my-site/scripts/sync_wordpress.py` is the scheduled ingestion path. `wordpress_to_jekyll.rb` is a manual legacy XML migration/recovery utility, not the normal update path.
- Keep search and collection business logic in `discovery-core.js` and `collection-core.js`. Inject storage, randomness and other side effects; DOM adapters render text safely.
- Preserve public URLs, both root and /wordpress/ builds, stable bookmark keys/backup format, cache ownership and no-JavaScript reading.

## Validation

- Read `docs/maintenance-runbook.md` for setup. Use Node 22 (>=22.13), Python 3.12, Ruby 3.4.
- `npm ci --ignore-scripts` installs locked development-only lint/type tools; do not add browser runtime npm dependencies.
- Run `make check-fast` for lint, strict core type checks and unit/regression tests. Run `make build` and `make build-root` for generated HTML/data contracts; `make browser-setup` then `make test-browser` for browser QA.
- Add a regression test for corrected defects. Validate data at external boundaries even when static types exist. Keep DOM construction safe; do not bypass sanitization or add broad lint/type suppression.
- Preserve existing Lighthouse 90-point thresholds, accessibility rules and browser checks. Fix underlying failures rather than weakening assertions.
- Use small reviewable PRs. Never bypass CI or merge/deploy without owner approval. Confirm main-branch deployment after merge. Scheduled WordPress sync has an explicitly limited write path; do not change that workflow or branch protection casually.

## Scope

Prefer straightforward code and localized changes over speculative infrastructure. Use human/agent judgment for editorial and architectural decisions, not facts that tests or validators can check. Note unverified checks and limitations in PR descriptions.

- Preserve bookmark v1 round-trip, atomic rejected imports, canonical-path safety and existing metadata precedence. Replay failing generated tests using the fixed seed in the test name; never remove an invariant to make CI green.

- Keep homepage selection in HomeCuration; render through the home includes. Preserve golden editorial order, URL deduplication and pagination. Keep scheduled sync browser QA ahead of the write job and release verification after Pages deployment.
