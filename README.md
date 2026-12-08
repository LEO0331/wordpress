# Leo's WordPress-to-GitHub Blog Archive

This repository contains a migrated version of a WordPress blog, rebuilt as a Jekyll site and deployed on GitHub Pages.

## What this project is

- A static backup of blog posts originally written on WordPress
- A GitHub-hosted Jekyll website for long-term ownership and portability
- A source archive that can later be synced to tools like Obsidian

## Live site

- GitHub Pages URL: `https://leo0331.github.io/wordpress/`

## Project structure

- `my-site/`: Jekyll source site
- `my-site/_posts/`: Migrated Markdown/HTML posts
- `my-site/assets/images/`: Local image assets used by posts
- `my-site/scripts/wordpress_to_jekyll.rb`: Migration + image-link rewrite script
- `.github/workflows/deploy-pages.yml`: GitHub Pages deployment workflow

## Reading sounds

The footer offers optional white, pink, and brown noise, generated locally with
the browser's Web Audio API. No third-party recordings, music service, or audio
downloads are used. The player starts silent on every page; click Play again
after opening another article. Volume is saved in browser storage when available.
Play/Pause, the sound selector, and volume support keyboard control. Browsers
without Web Audio show an unavailable message; reading the site still works.

The player lives in `my-site/assets/js/reading-sounds.js`, with controls in
`my-site/_includes/footer.html` and styles in `my-site/assets/main.scss`.

## Reading discovery (閱讀書架 / 延伸閱讀)

The homepage bookshelf alternates up to six recent book reviews and six older
reviews selected across publication years. The complete list is available at
`/books/`. Book reviews are identified by their 閱讀摘要 or Book Review title
prefix. Covers use the first available locally archived image; a text placeholder
is displayed when no local image exists. The shelf supports touch, keyboard and
optional previous/next buttons, with no autoplay or third-party carousel library.

Post pages show up to four other articles ranked by shared categories and tags
(tags carry slightly more weight; ties prefer recent posts). The current article
is excluded, and no unrelated filler is displayed. Both sections are generated
at build time by `my-site/_plugins/reading_discovery.rb` so newly synchronized
posts participate automatically without editing their WordPress-managed metadata.

## Local development

Prerequisites:

- Ruby `3.4.1`
- Bundler `2.6.2`

Commands:

```bash
cd my-site
bundle install
bundle exec jekyll serve
```

Then open: `http://127.0.0.1:4000/wordpress/`

## Automatic WordPress updates

The public source is [leolicheng.wordpress.com](https://leolicheng.wordpress.com/).
`.github/workflows/sync-wordpress.yml` runs each Monday at approximately
**09:17 Asia/Taipei**. It can also run on demand from GitHub Actions →
**Sync WordPress archive weekly** → **Run workflow**.

The workflow fetches all published posts through the WordPress.com public API,
imports missing articles with their WordPress categories and tags, downloads
images hosted on this blog's WordPress media domain, regenerates category pages,
tests the importer, builds Jekyll, checks local links and images, commits archive
changes, and deploys GitHub Pages. The article archive shows when WordPress was
last successfully checked and how many public posts it reported, even if the
check found no new posts. New categories are generated automatically. No WordPress
password or personal access token is required.

During the build, links to WordPress posts with archived copies are pointed at
those copies. Other WordPress links remain available at their original URLs.
The Pages deployment also checks that local links and images resolve in the
generated site before publishing it.

The workflow must be on `main`, Actions must be enabled, and repository rules
must allow `github-actions[bot]` to push to `main`. Pages must use GitHub Actions
(as in the existing deployment workflow). Scheduled runs may be delayed, and
GitHub can disable schedules in public repositories after 60 days without
activity; check the Actions page if updates stop.

Run locally with Python 3.10+:

```bash
python -m pip install --only-binary=:all: -r my-site/scripts/requirements.txt
python my-site/scripts/sync_wordpress.py --check  # read-only comparison
python my-site/scripts/sync_wordpress.py          # import/update
cd my-site
bundle exec ruby scripts/generate_category_pages.rb
bundle exec jekyll build
python scripts/check_site_links.py _site --base-path /wordpress --site-url https://leo0331.github.io
```

Existing XML-imported posts are preserved, including local edits and image
rewrites. Posts first imported by the API script carry a WordPress ID and are
refreshed on later runs, including content/category changes, while preserving
their archive filename if the source slug changes. Edit those posts in WordPress,
since local changes to API-managed posts will be overwritten. Archived posts are
never deleted when their source disappears. Drafts/private posts, comments,
WordPress pages, and externally hosted media are outside this sync's scope.

## Importing posts from WordPress XML

Keep WordPress export XML files in private storage outside the repository. The
built-in migration script accepts an absolute path to the export. The scheduled
sync fetches published posts from the WordPress API independently of the XML.

```bash
cd my-site
bundle exec ruby scripts/wordpress_to_jekyll.rb \
  --xml "/path/to/private/wordpress-export.xml" \
  --posts-dir _posts \
  --dry-run
```

Remove `--dry-run` to write the imported posts after reviewing the preview.

Notes:

- Existing post filename collisions are skipped (safe default).
- This means re-running the script will add new posts and keep existing files.
- If you edited a post on WordPress and want to refresh that same post file, remove that specific `_posts/YYYY-MM-DD-slug.md` and run the script again.

## Regenerating category pages

After adding or changing posts/categories, regenerate category pages and category index:

```bash
cd my-site
bundle exec ruby scripts/generate_category_pages.rb
```

This updates:

- `my-site/category/*.markdown` (one page per category)
- `my-site/categories.markdown` (all categories index)
