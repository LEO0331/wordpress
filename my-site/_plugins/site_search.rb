# frozen_string_literal: true

require "cgi"
require "time"

module SiteSearch
  # Index the readable text of the converted article, not surrounding layout,
  # URLs, WordPress block comments, or executable/raw-text elements.
  def self.plain_text(html)
    text = html.to_s.gsub(/<!--.*?-->/m, " ")
               .gsub(%r{<(script|style|template|noscript)\b[^>]*>.*?</\1\s*>}im, " ")
               .gsub(/<(?:"[^"]*"|'[^']*'|[^'">])*>/m, " ")
    CGI.unescapeHTML(text).gsub(/&(?:nbsp|ensp|emsp|thinsp|zwnj|zwj);/i, " ")
       .gsub(/[[:space:]\u00a0]+/, " ").strip
  end

  def self.entry(post, html)
    {
      "title" => CGI.unescapeHTML(post.data["title"].to_s),
      "url" => post.url,
      "date" => post.date.strftime("%Y-%m-%d"),
      "categories" => Array(post.data["categories"]).map(&:to_s),
      "tags" => Array(post.data["tags"]).map(&:to_s),
      "body" => plain_text(html)
    }
  end
end

class SiteSearchGenerator < Jekyll::Generator
  safe true
  priority :low

  def generate(site)
    markdown = site.find_converter_instance(Jekyll::Converters::Markdown)
    posts = site.posts.docs.select(&:write?).sort_by { |post| [-post.date.to_i, post.url] }.uniq(&:url)
    site.data["site_search"] = posts.map do |post|
      source = post.content.to_s.gsub(/\{\{.*?\}\}|\{%.*?%\}/m, " ")
      SiteSearch.entry(post, markdown.convert(source))
    end
  end
end
