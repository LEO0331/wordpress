SHELL := /bin/bash
PYTHON ?= python
BASE_PATH ?= /wordpress
SITE_ORIGIN ?= https://leo0331.github.io
BROWSER_TOOLS ?= $(CURDIR)/.qa-tools

.PHONY: lint lint-source test build build-root browser-setup test-browser check check-fast

lint-source:
	npm run lint:js
	npm run typecheck
	$(PYTHON) -m ruff check my-site/scripts qa
	bash qa/lint-ruby.sh
	bash -n my-site/scripts/build_site.sh qa/lint-ruby.sh

lint: lint-source
	actionlint -color

test:
	npm run test:js
	npm run test:guardrails
	$(PYTHON) -m unittest discover -s my-site/scripts/tests -v
	$(PYTHON) -m unittest discover -s qa -p 'test_*.py' -v
	cd my-site && for test in scripts/tests/test_*.rb; do bundle exec ruby "$$test" || exit; done

build:
	cd my-site && bash scripts/build_site.sh "$(BASE_PATH)" "$(SITE_ORIGIN)"

build-root:
	cd my-site && bash scripts/build_site.sh "" https://archive.invalid

browser-setup:
	npm install --prefix "$(BROWSER_TOOLS)" --no-save --package-lock=false --ignore-scripts --no-audit --no-fund playwright@1.65.2 axe-core@4.14.1
	"$(BROWSER_TOOLS)/node_modules/.bin/playwright" install chromium

test-browser: build
	NODE_PATH="$(BROWSER_TOOLS)/node_modules" node --test qa/browser.test.cjs

check-fast: lint test

check: check-fast test-browser
