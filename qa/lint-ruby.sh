#!/usr/bin/env bash
set -euo pipefail
# Use Ruby's parser with warnings enabled. Keep the production Gemfile unchanged.
cd "$(dirname "$0")/.."
while IFS= read -r -d '' file; do
  ruby -cw "$file"
done < <(find my-site/_plugins my-site/scripts -type f -name '*.rb' -print0)
ruby -cw my-site/Gemfile
