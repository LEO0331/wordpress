# frozen_string_literal: true

require "jekyll"
require "time"
require_relative "../../_plugins/reading_stats"

StatsPost = Struct.new(:url, :date, :data, keyword_init: true)

def post(id, date, categories)
  StatsPost.new(url: "/#{id}.html", date: Time.parse(date), data: { "categories" => categories })
end

def check(condition, message)
  raise message unless condition
end

a = post("a", "2018-02-01", ["投資", "投資", " 心理學 ", ""])
b = post("b", "2018-03-02", ["投資", "商業理財"])
c = post("c", "2020-01-03", ["生活"])
d = post("d", "2020-02-04", [])
data = ReadingStats.build([d, b, a, c, a], Set[a.url, b.url, d.url, "/missing.html"])
check(data["total"] == 4 && data["books"] == 3 && data["other"] == 1, "unique public counts")
check(data["book_share"] == 75.0 && data["category_count"] == 4 && data["active_years"] == 2, "overview")
check(data["first_date"] == "2018-02-01" && data["last_date"] == "2020-02-04", "date range")
check(data["annual"].map { |row| [row["year"], row["count"], row["books"]] } == [[2018, 2, 2], [2019, 0, 0], [2020, 2, 1]], "annual gaps")
check(data["annual"].map { |row| [row["width"], row["book_width"]] } == [[100, 100], [0, 0], [100, 50]], "common annual scale")
check(data["categories"].first == { "name" => "投資", "count" => 2, "width" => 100 }, "deduplicate categories")
check(data["book_categories"].map { |row| row["name"] }.sort == ["投資", "心理學", "商業理財"].sort, "book categories only")
check(data["annual"].first["topics"].map { |row| row["count"] } == [2, 1, 1], "annual book topics")
check(data["annual"].last["topics"].empty?, "uncategorized book")
empty = ReadingStats.build([], Set.new)
check(empty["total"] == 0 && empty["book_share"] == 0.0 && empty["annual"].empty? && empty["first_date"].nil?, "empty archive")
no_books = ReadingStats.build([a], Set.new)
check(no_books["book_share"] == 0.0 && no_books["book_categories"].empty?, "no book reviews")
check(ReadingStats.build([a,b,c], Set[a.url])["book_share"] == 33.3, "rounding")
puts "Reading statistics aggregation verified."
