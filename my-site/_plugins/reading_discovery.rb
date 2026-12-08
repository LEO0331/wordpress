# frozen_string_literal: true

require "cgi"
require "set"

# Build-time recommendations. Keep this derived data out of WordPress-managed
# front matter so weekly synchronization cannot overwrite it.
module ReadingDiscovery
  BOOK_PREFIX = /\A(?:閱讀摘要|book\s+review)\s*[:：]\s*/i
  IMAGE_TAG = /<img\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/im
  IMAGE_SRC = /\s+src\s*=\s*(["'])(.*?)\1/im
  LOCAL_LIQUID = /\A\{\{\s*(['"])(\/assets\/images\/[^'"]+)\1\s*\|\s*relative_url\s*\}\}\z/
  SHELF_SIZE = 12
  RECENT_SIZE = 6
  RELATED_SIZE = 4

  def self.topics(post, key)
    Array(post.data[key]).map(&:to_s).map(&:strip).reject(&:empty?).uniq
  end

  def self.cover(post, local_images)
    # Existing imports use Liquid relative_url in their raw HTML. Resolve
    # only exact, published local asset paths, never remote or arbitrary URLs.
    post.content.to_s.scan(IMAGE_TAG).each do |tag|
      src = IMAGE_SRC.match(tag)
      next unless src

      value = CGI.unescapeHTML(src[2].strip)
      liquid = LOCAL_LIQUID.match(value)
      path = liquid ? liquid[2] : value
      return path if path.start_with?("/assets/images/") && local_images.include?(path)
    end
    nil
  end

  def self.entry(post)
    {
      "title" => post.data["title"].to_s,
      "url" => post.url,
      "date" => post.date,
      "categories" => topics(post, "categories"),
      "tags" => topics(post, "tags")
    }
  end

  def self.bookshelf(books)
    recent = books.first(RECENT_SIZE)
    remaining = books.drop(RECENT_SIZE)
    # Surface older years as well as recent books. New imports automatically
    # refresh the recent half; older picks remain stable between builds.
    older = remaining.group_by { |book| book["date"].year }.values.map(&:first)
    older = (older + remaining).uniq { |book| book["url"] }.first(SHELF_SIZE - RECENT_SIZE)
    (recent.zip(older).flatten.compact + older).uniq { |book| book["url"] }.first(SHELF_SIZE)
  end

  def self.related(post, ordered)
    categories = topics(post, "categories")
    tags = topics(post, "tags")
    ranked = ordered.filter_map do |candidate|
      next if candidate.url == post.url

      common_categories = categories & topics(candidate, "categories")
      common_tags = tags & topics(candidate, "tags")
      score = 3 * common_categories.length + 4 * common_tags.length
      next if score.zero?

      [candidate, score]
    end
    ranked.sort_by { |candidate, score| [-score, -candidate.date.to_i, candidate.url] }
          .first(RELATED_SIZE).map { |candidate, _score| entry(candidate) }
  end

  def self.build(posts, local_images)
    ordered = posts.sort_by { |post| [-post.date.to_i, post.url] }.uniq(&:url)
    books = ordered.filter_map do |post|
      title = post.data["title"].to_s
      next unless BOOK_PREFIX.match?(title)

      short_title = title.sub(BOOK_PREFIX, "").strip
      entry(post).merge("book_title" => short_title.empty? ? title : short_title,
                        "cover" => cover(post, local_images))
    end
    {
      "images" => ordered.to_h { |post| [post.url, cover(post, local_images)] },
      "books" => books,
      "shelf" => bookshelf(books),
      "related" => ordered.to_h { |post| [post.url, related(post, ordered)] }
    }
  end
end

class ReadingDiscoveryGenerator < Jekyll::Generator
  safe true
  priority :normal

  def generate(site)
    local_images = site.static_files.map(&:relative_path).to_set
    site.data["reading_discovery"] = ReadingDiscovery.build(
      site.posts.docs.select(&:write?), local_images
    )
  end
end
