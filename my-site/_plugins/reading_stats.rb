# frozen_string_literal: true

require "set"

# All counts describe public archived posts, not reading completion or visits.
# Book membership comes from the existing reading-discovery generator.
module ReadingStats
  def self.categories(post)
    Array(post.data["categories"]).map(&:to_s).map(&:strip).reject(&:empty?).uniq
  end

  def self.distribution(posts)
    counts = Hash.new(0)
    posts.each { |post| categories(post).each { |name| counts[name] += 1 } }
    counts.sort_by { |name, count| [-count, name] }.map { |name, count| { "name" => name, "count" => count } }
  end

  def self.with_width(rows, maximum)
    rows.map do |row|
      row.merge("width" => maximum.positive? ? (100.0 * row["count"] / maximum).round : 0)
    end
  end

  def self.build(posts, book_urls)
    ordered = posts.sort_by { |post| [post.date, post.url] }.uniq(&:url)
    books = ordered.select { |post| book_urls.include?(post.url) }
    by_year = ordered.group_by { |post| post.date.year }
    books_by_year = books.group_by { |post| post.date.year }
    years = ordered.empty? ? [] : (ordered.first.date.year..ordered.last.date.year).to_a
    annual = years.map do |year|
      all = by_year.fetch(year, [])
      reviews = books_by_year.fetch(year, [])
      {
        "year" => year, "count" => all.size, "books" => reviews.size,
        "topics" => distribution(reviews).first(3)
      }
    end
    maximum = annual.map { |row| row["count"] }.max || 0
    annual = with_width(annual, maximum).map do |row|
      row.merge("book_width" => maximum.positive? ? (100.0 * row["books"] / maximum).round : 0)
    end
    all_topics = distribution(ordered)
    book_topics = distribution(books)
    {
      "total" => ordered.size,
      "books" => books.size,
      "other" => ordered.size - books.size,
      "book_share" => ordered.empty? ? 0.0 : (100.0 * books.size / ordered.size).round(1),
      "category_count" => all_topics.size,
      "active_years" => by_year.size,
      "first_date" => ordered.first&.date&.strftime("%Y-%m-%d"),
      "last_date" => ordered.last&.date&.strftime("%Y-%m-%d"),
      "annual" => annual,
      "categories" => with_width(all_topics, all_topics.first&.fetch("count") || 0),
      "book_categories" => with_width(book_topics, book_topics.first&.fetch("count") || 0)
    }
  end
end

class ReadingStatsGenerator < Jekyll::Generator
  safe true
  priority :lowest

  def generate(site)
    # ReadingDiscoveryGenerator (normal priority) has already classified books.
    book_urls = site.data.fetch("reading_discovery").fetch("books").map { |book| book.fetch("url") }.to_set
    site.data["reading_stats"] = ReadingStats.build(site.posts.docs.select(&:write?), book_urls)
  end
end
