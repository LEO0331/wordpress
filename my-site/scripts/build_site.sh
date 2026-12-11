#!/usr/bin/env bash
# Canonical build pipeline shared by CI, Pages deployment and WordPress sync.
set -euo pipefail

if [[ $# -ne 2 ]]; then
  echo "Usage: bash scripts/build_site.sh BASE_PATH SITE_ORIGIN" >&2
  exit 2
fi

cd "$(dirname "$0")/.."
base_path="$1"
site_origin="$2"

echo "Building site for base path: ${base_path:-/}"
bundle exec jekyll build --baseurl "$base_path"
python scripts/optimize_book_covers.py _site --base-path "$base_path"
python scripts/label_image_links.py _site --base-path "$base_path"
python scripts/check_site_links.py _site --base-path "$base_path" --site-url "$site_origin"
python scripts/check_display_images.py _site "$base_path"
python scripts/check_reading_discovery.py _site "$base_path"
python scripts/check_home_curation.py _site "$base_path"
python scripts/check_site_search.py _site "$base_path"
python scripts/check_collection.py _site "$base_path"
python scripts/check_reading_stats.py _site
python scripts/check_accessibility_markup.py _site "$base_path"
echo "Build and validation completed for ${base_path:-/}."
