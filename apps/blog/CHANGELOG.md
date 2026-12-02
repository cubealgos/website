# Changelog

All notable changes to `blog` are documented in this file. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). The blog is not released yet.

## Unreleased

### Added

- The static blog, taken from the `flutter_template` blog app (commit `a932991`): a
  [Jaspr](https://jaspr.site) **static** site that builds Markdown posts (`content/<lang>/*.md`) with front
  matter and a strict body subset to plain HTML, German at the root and English under `/en/`.
- The "answer first" layout: a question band with the "In short" box overlapping its edge, a contents list
  (two columns on a wide screen, a closed `<details>` on a phone), a 66-character text column with wrapping
  code, sources and more posts; a home page in the same form; a 404 page; a footer with the main site, the
  main site's Impressum and Datenschutz, the Atom feed and the other language.
- The Cube Algos theme: `web/theme.css` maps the layout's properties onto the website's brand tokens
  (`web/brand/tokens.css`, a copy of `apps/website/web/brand/tokens.css` that a test keeps identical) and
  self-hosts Onest and DM Mono. The band, a second ground the brand has no token for, is `#dddfe4` in light
  and `#1d1f25` in dark.
- Six posts in both languages: the five posts supplied with the work order, and the post that moved from the
  website.
- A post body may open with one `#` line, the question the page shows as its headline; the front matter's
  `title` stays the search title (`<title>`, Open Graph, feed, structured data).
- `tool/build.dart` (emit the crawler files and share cards, then `jaspr build`, then prune),
  `tool/check_built.dart` (nothing loads from another host; no script but the JSON-LD data; no inline style).

### Changed from the template

- Jaspr 0.23.5 and the website's other pins, as in `apps/website` (the template pins 0.23.1).
- The company facts come from `core/contracts/legal_facts`, shared with the website.
- No melos: the commands are plain `dart run` scripts.
