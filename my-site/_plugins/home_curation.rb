# frozen_string_literal: true

require "set"

# Pure selection over Jekyll's existing newest-first ordering. The templates
# render these lists; they do not make editorial or deduplication decisions.
module HomeCuration
  PREFERRED_TITLE = "澳洲 IT 找工實錄｜一個普通人的求職歷程"
  EDITOR_LIMIT = 5
  DEFAULTS = { "headline_initial" => 6, "headline_max" => 24,
               "latest_initial" => 9, "latest_max" => 24 }.freeze

  def self.settings(config)
    values = DEFAULTS.merge(config || {})
    DEFAULTS.each_key do |key|
      value = values.fetch(key)
      raise ArgumentError, "home_curation.#{key} must be a positive integer" unless value.is_a?(Integer) && value.positive?
    end
    %w[headline latest].each do |name|
      if values.fetch("#{name}_initial") > values.fetch("#{name}_max")
        raise ArgumentError, "home_curation.#{name}_initial exceeds maximum"
      end
    end
    pins = values.fetch("pinned_titles", [])
    unless pins.is_a?(Array) && pins.all? { |title| title.is_a?(String) }
      raise ArgumentError, "home_curation.pinned_titles must be an array of strings"
    end
    values
  end

  # Preserve input order, and deduplicate by exact URL (not substring).
  def self.take(candidates, selected, limit)
    result = []
    candidates.each do |post|
      break if result.length >= limit
      next unless selected.add?(post.url)

      result << post
    end
    result
  end

  def self.select(ordered_posts, config = {})
    values = settings(config)
    posts = ordered_posts.uniq(&:url)
    featured = posts.find { |post| post.data["title"] == PREFERRED_TITLE } || posts.first
    selected = Set.new
    selected.add(featured.url) if featured
    remaining = posts.reject { |post| selected.include?(post.url) }
    pins = values.fetch("pinned_titles", []).filter_map do |title|
      remaining.find { |post| post.data["title"] == title }
    end
    investing = remaining.select { |post| post.data["title"].to_s.include?("投資思考") }
    editor = take(pins + investing + remaining, selected, EDITOR_LIMIT)
    practical = remaining.select do |post|
      post.data["title"].to_s.include?("遊記") || Array(post.data["categories"]).include?("實用")
    end
    headlines = take(practical + remaining, selected, values.fetch("headline_max"))
    latest = take(remaining, selected, values.fetch("latest_max"))
    {
      "featured" => featured, "editor" => editor, "headlines" => headlines,
      "latest" => latest, "headline_initial" => values.fetch("headline_initial"),
      "latest_initial" => values.fetch("latest_initial")
    }
  end
end

class HomeCurationGenerator < Jekyll::Generator
  safe true
  priority :normal

  def generate(site)
    # Jekyll 4.4 SiteDrop#posts uses this same descending document comparator
    # (date, then path). Preserve its tie-break, not a new ranking scheme.
    ordered = site.posts.docs.sort { |a, b| b <=> a }
    result = HomeCuration.select(ordered, site.config["home_curation"])
    # Drops retain the existing Liquid post properties, including excerpt.
    %w[editor headlines latest].each do |key|
      result[key] = result.fetch(key).map(&:to_liquid)
    end
    result["featured"] = result["featured"]&.to_liquid
    site.data["home_curation"] = result
  end
end
