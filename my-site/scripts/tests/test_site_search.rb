# frozen_string_literal: true
require "jekyll"
require_relative "../../_plugins/site_search"
html = %q(<!-- wp:paragraph --><p>投資 &amp; ETF&nbsp;策略</p><script>secret()</script><style>hidden</style><a href="https://example.invalid">閱讀</a><img alt="cover" src="/image.jpg">)
actual = SiteSearch.plain_text(html)
raise "unexpected text: #{actual}" unless actual == "投資 & ETF 策略 閱讀"
raise "empty text" unless SiteSearch.plain_text("") == ""
post = Struct.new(:data, :url, :date).new({ "title" => "A &amp; B", "categories" => ["投資"], "tags" => ["ETF"] }, "/test.html", Time.utc(2026, 1, 1))
entry = SiteSearch.entry(post, html)
raise "bad metadata" unless entry["title"] == "A & B" && entry["date"] == "2026-01-01" && entry["tags"] == ["ETF"] && entry["body"] == actual
puts "Site search index extraction verified."
