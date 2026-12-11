# frozen_string_literal: true

require "jekyll"
require_relative "../../_plugins/home_curation"

Post = Struct.new(:url, :data)
def post(id, title, categories = [])
  Post.new("/#{id}.html", { "title" => title, "categories" => categories })
end

def urls(items)
  items.map(&:url)
end

def equal(actual, expected)
  raise "Expected #{expected.inspect}, got #{actual.inspect}" unless actual == expected
end

# Golden case: order is already Jekyll's date/path order. Pins beat investment
# titles, investment titles beat fallback, and travel/practical beat recency
# only within headlines. Missing and duplicate pins do not consume slots.
posts = [
  post("new", "Newest"), post("ordinary", "Ordinary"), post("investment", "投資思考 05"),
  post("travel", "旅行遊記"), post("pin2", "Pin two"), post("pin1", "Pin one"),
  post("practical", "Useful", ["實用"]), post("hero", HomeCuration::PREFERRED_TITLE),
  post("fallback", "Fallback"), post("remaining", "Remaining"), post("last", "Last")
]
config = { "pinned_titles" => ["Pin one", "Missing", "Pin one", "Pin two", HomeCuration::PREFERRED_TITLE],
           "headline_initial" => 1, "headline_max" => 2, "latest_initial" => 1, "latest_max" => 2 }
result = HomeCuration.select(posts, config)
equal(result["featured"].url, "/hero.html")
equal(urls(result["editor"]), %w[/pin1.html /pin2.html /investment.html /new.html /ordinary.html])
equal(urls(result["headlines"]), %w[/travel.html /practical.html])
equal(urls(result["latest"]), %w[/fallback.html /remaining.html])
equal(result["headline_initial"], 1)
equal(result["latest_initial"], 1)
equal(posts.length, 11)

# Empty/small archives, duplicate URLs, preferred-title fallback, and caps.
empty = HomeCuration.select([])
equal(empty["featured"], nil)
%w[editor headlines latest].each { |key| equal(empty[key], []) }
small = HomeCuration.select([posts.first, posts.first, posts[1]])
equal(small["featured"], posts.first)
equal(urls(small["editor"]), [posts[1].url])
equal(small["headlines"], [])
equal(small["latest"], [])
large = HomeCuration.select(Array.new(80) { |i| post("p#{i}", "Post #{i}") })
equal(large["editor"].length, 5)
equal(large["headlines"].length, 24)
equal(large["latest"].length, 24)
all = [large["featured"]] + large["editor"] + large["headlines"] + large["latest"]
equal(urls(all).uniq.length, all.length)
equal(urls(all), (0...54).map { |i| "/p#{i}.html" })

[{ "headline_initial" => 0 }, { "latest_max" => "24" }, { "latest_initial" => 25 },
 { "pinned_titles" => "Pin" }].each do |bad|
  begin
    HomeCuration.select(posts, bad)
  rescue ArgumentError
    next
  end
  raise "Invalid curation config accepted: #{bad.inspect}"
end
puts "Homepage curation selection and limits verified."
