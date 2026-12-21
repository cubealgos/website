# Changelog

All notable changes to `blog` are documented in this file. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Releases are cut on a
`blog-vX.Y.Z` tag (`docs/releasing.md`).

## Unreleased

- `tool/check_built.dart` fails a page that names wearenotabank, in its text, a link or an attribute (`droppedNames`): the owner dropped the name from cubealgos.de on 2026-12-21, the blog included (#18).
- `web/brand/tokens.css` follows the website's brand sync to branding v2.1.0: the accent roles are navy in both themes (`#1F3C70` light, `#8FB1EA` dark), so links, the accent bars and the share cards' accent read navy; the `highlight-fill` role is sky (`#67A5D9` light, `#B5DEF7` dark) and no role is amber any more; the blog does not use the highlight (#14).

### Added

- `tool/check_built.dart` fails a page that says Logbuch's internal file name („Prüfungspaket",
  "auditor package", „auditpkg-Datei", "auditpkg file") in its text or attributes (owner, 2026-12-21).

- Every post and every language home gets a 1200 × 630 PNG share card beside the SVG, written by
  `tool/emit_static.dart` (and so by `tool/build.dart`) with headless Chrome or Chromium from `CHROME` or
  `PATH`, in the self-hosted Onest and DM Mono and the token colours. `og:image`, `twitter:image` and the
  JSON-LD `image` point at the PNG, with `og:image:type`, `width`, `height`, `alt` and
  `twitter:image:alt`; the JSON-LD image is an `ImageObject` with size and caption. Each card is measured in
  the browser first: a title or answer that does not fit fails the build and names the post (`de/slug`)
  and the part. With no browser the step fails with a message before anything is built. New string
  `shareCardAlt` in `blog_strings.dart` (#10).

## 0.1.0 - 2026-12-02

### Added

- A release of its own: a `blog-vX.Y.Z` tag on `production` runs `.github/workflows/release-blog.yml`, which builds the blog, checks the built site and publishes `blog-vX.Y.Z.tar.gz` and its `.sha256`; `docs/releasing.md` describes the steps (#6).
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
- The template's engine at `flutter_template` commit `e134e77`: a first-line `# ` heading is the page's h1
  (the front matter's `title` stays the document and metadata title), translations pair by
  `translationFrontMatterField` (`translation`), a paragraph line starting with a number and a full stop is
  paragraph text, and `printFrontMatterSources` is `false` because every post has its own sources section.
- `tool/build.dart` (emit the crawler files and share cards, then `jaspr build`, then prune),
  `tool/check_built.dart` (nothing loads from another host; no script but the JSON-LD data; no inline style).

### Changed from the template

- Jaspr 0.23.5 and the website's other pins, as in `apps/website` (the template pins 0.23.1).
- The company facts come from `core/contracts/legal_facts`, shared with the website.
- No melos: the commands are plain `dart run` scripts.
