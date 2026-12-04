# frozen_string_literal: true

require "addressable/uri"
require "cgi"

module ArchiveLinks
  SOURCE_URL = %r{\A(?:https?:)?//leolicheng\.wordpress\.com(?<path>/\d{4}/\d{2}/\d{2}/[^/?#]+?)/?(?<suffix>[?#].*)?\z}i
  POST_FILENAME = /\A(\d{4})-(\d{2})-(\d{2})-(.+)\z/

  # Consume comments, raw-text elements, and quoted attributes as units so
  # examples and literal markup in an attribute cannot be mistaken for links.
  HTML_TOKEN = %r{
    <!--.*?(?:-->|\z)
    | <(script|style|textarea|title|xmp|iframe|noembed|noframes)(?=[\s/>])(?:[^"'<>]|"[^"]*"|'[^']*')*>.*?(?:</\1\s*>|\z)
    | </?[a-z][\w:-]*(?:[^"'<>]|"[^"]*"|'[^']*')*>
  }imx
  ANCHOR = %r{\A<a(?=[\s/>])}i
  ATTRIBUTE = /(\s+)([^\s"'<>\/=]+)(?:(\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s"'`=<>]+)))?/

  def self.path_key(path)
    decoded = Addressable::URI.unencode(path)
    decoded.downcase if decoded.valid_encoding?
  end

  def self.destinations(site, posts)
    aliases = {}
    canonical = {}
    posts.each do |post|
      destination = Addressable::URI.parse("#{site.baseurl.to_s.chomp('/')}#{post.url}").normalize.to_s
      filename = POST_FILENAME.match(post.basename_without_ext)
      if filename
        key = path_key("/#{filename.captures.join('/')}")
        aliases[key] = destination if key
      end

      source = SOURCE_URL.match(post.data["wordpress_url"].to_s)
      if source
        key = path_key(source[:path])
        canonical[key] = destination if key
      end
    end
    aliases.merge(canonical)
  end

  def self.rewrite(html, destinations)
    html.gsub(HTML_TOKEN) do |token|
      ANCHOR.match?(token) ? rewrite_anchor(token, destinations) : token
    end
  end

  def self.rewrite_anchor(anchor, destinations)
    found_href = false
    anchor.gsub(ATTRIBUTE) do |attribute|
      match = Regexp.last_match
      next attribute if found_href || !match[2].casecmp?("href")

      found_href = true
      value = match[4] || match[5] || match[6]
      source = SOURCE_URL.match(CGI.unescapeHTML(value.to_s).strip)
      next attribute unless source

      destination = destinations[path_key(source[:path])]
      next attribute unless destination

      href = CGI.escapeHTML(destination + source[:suffix].to_s)
      %(#{match[1]}#{match[2]}#{match[3]}"#{href}")
    end
  end
end

Jekyll::Hooks.register :site, :post_render do |site|
  posts = site.posts.docs.select { |post| post.write? && post.output_ext == ".html" }
  destinations = ArchiveLinks.destinations(site, posts)
  html_pages = site.pages.select { |page| page.output_ext == ".html" }
  (posts + html_pages).each do |item|
    item.output = ArchiveLinks.rewrite(item.output, destinations) if item.output
  end
end
