# frozen_string_literal: true

require "jekyll"
require "time"
require_relative "../../_plugins/reading_discovery"

Post = Struct.new(:url, :date, :data, :content, keyword_init: true)

def post(id, title, date, categories: [], tags: [], content: "")
  Post.new(url: "/#{id}.html", date: Time.parse(date),
           data: { "title" => title, "categories" => categories, "tags" => tags },
           content: content)
end

def check(condition, message)
  raise message unless condition
end

local = Set["/assets/images/cover.jpg"]
cover = %q(<img src="{{ '/assets/images/cover.jpg' | relative_url }}" alt="">)
remote = %q(<img src="https://example.invalid/cover.jpg">)
missing = %q(<img src="{{ '/assets/images/missing.jpg' | relative_url }}">)
a = post("a", "閱讀摘要：測試書籍", "2026-09-26", categories: ["投資"], tags: ["ETF"], content: remote + cover)
b = post("b", "Book Review: Another Book", "2024-01-01", categories: ["投資"], content: missing)
c = post("c", "其他文章", "2026-01-01", tags: ["ETF"])
d = post("d", "不同主題", "2026-02-01", categories: ["旅行"])
e = post("e", "共同主題", "2023-01-01", categories: ["投資"], tags: ["ETF"])

data = ReadingDiscovery.build([d, b, e, a, c], local)
check(data["books"].map { |book| book["url"] } == [a.url, b.url], "book classification/order")
check(data["books"].first["book_title"] == "測試書籍", "book prefix removal")
check(data["books"].first["cover"] == "/assets/images/cover.jpg", "local cover extraction")
check(data["books"].last["cover"].nil?, "missing cover falls back")
check(data["images"][a.url] == "/assets/images/cover.jpg" && data["images"][b.url].nil?, "homepage image map uses local covers")
check(data["images"].keys.sort == [a.url,b.url,c.url,d.url,e.url].sort, "all public posts mapped")
check(data["related"][a.url].map { |item| item["url"] } == [e.url, c.url, b.url], "rank by overlap, exclude self and unrelated")
check(data["related"][d.url].empty?, "no unrelated filler")
check(data["shelf"].size == 2, "small archive handled")

many = 20.times.map do |i|
  post("book-#{i}", "閱讀摘要：第#{i}本", "#{2026 - i / 3}-01-#{format('%02d', i % 3 + 1)}")
end
large = ReadingDiscovery.build(many, local)
shelf = large["shelf"]
check(shelf.size == 12 && shelf.map { |book| book["url"] }.uniq.size == 12, "bounded unique shelf")
check(shelf.map { |book| book["date"].year }.uniq.size > 2, "older years included")
check(shelf.first["url"] == large["books"].first["url"], "newest review first")
check(ReadingDiscovery.build([], local) == { "images" => {}, "books" => [], "shelf" => [], "related" => {} }, "empty archive handled")
puts "Reading discovery selection verified."
