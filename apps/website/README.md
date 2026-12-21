# website (`apps/website`)

Cube Algos' public website (cubealgos.de): a [Jaspr](https://jaspr.site) static site in Dart,
German by default at the root and English under `/en/`. Hosting is plain static files, so the
build output is just files. The scaffold itself arrives in #4; this file is kept current as it
lands.

## Toolchain

Flutter 3.47.5 / Dart 3.13.4 via [FVM](https://fvm.app) (`.fvmrc`). Always run `fvm dart ...`.
Dart tooling only: no `just`, no shell scripts beyond the git hook stub in the repo root's `tool/hooks/`.

This is the site's package inside the monorepo (see the repo root `README.md`): a member of the root pub workspace. **Run every command below from `apps/website/`**, except the rows marked *(repo root)*, which are the repo-wide tooling in the root `tool/`.

## Scripts

| command | what it does |
| --- | --- |
| `fvm dart pub get` | Installs dependencies (the workspace's `pubspec.lock`, at the repo root, is committed). |
| `fvm dart run build_runner build` | Regenerates `lib/main.server.options.dart` (only needed after changing the entrypoint). |
| `fvm dart run jaspr_cli:jaspr serve` | Local dev server with hot reload (http://localhost:8080). |
| `fvm dart run tool/build.dart` | Static build into `build/jaspr/` (runs `jaspr build`, then prunes the build tooling's leftovers so only the deployable files remain, and adds `sitemap.xml` from the route table). |
| `fvm dart analyze` / `fvm dart format .` | Static analysis (very_good_analysis) and formatting. |
| `fvm dart test` | Unit tests plus tests over the freshly built output (builds first, takes a few seconds). |
| `fvm dart run tool/package_release.dart --tag vX.Y.Z` | Packs `build/jaspr/` into the reproducible release archive plus `.sha256` in `dist/` (what `release.yml` runs; see `docs/releasing.md`). |
| `fvm dart run tool/brand_sync.dart [--version vX.Y.Z]` | Vendors a pinned `cubealgos/branding` release into `web/brand/` (downloads over HTTPS, verifies every asset against the release's `SHA256SUMS`, writes nothing on a mismatch) and records the tag and per-file sha256 in `brand.lock.json`. `--check` re-hashes `web/brand/` offline. |
| `fvm dart run tool/auditor_demos.dart [--check]` | Writes `web/auditor-package/demos.js` (the two demo packages of `auditor_package/` as base64, so the page loads them with itself and opening one makes no request). Re-run and commit after replacing a demo package; a test fails while the script is stale. |
| `fvm dart run tool/og_images.dart [--check]` | Renders the two share images (`web/og/og-de.png`, `og-en.png`, 1200 x 630) with headless Chrome from the vendored lockup, the fonts and the home eyebrow and H1 of each language, and records a digest of the inputs in `tool/og_images.lock`. `--check` (run by `html-check`, offline) fails when the inputs changed since the images were made or an image is not 1200 x 630. Re-run and commit after changing the home H1 or eyebrow (or `namesProduct`), the lockup, the fonts or the tokens. |
| `fvm dart run tool/hooks.dart` *(repo root)* | Installs the git hooks (`git config core.hooksPath tool/hooks`, relative to the repo root). Run once per clone: the `commit-msg` hook then rejects any subject not shaped `type(scope): description (#N)`. |

The static build starts a temporary server on port 8080 to crawl the routes, so stop `jaspr serve` before building or running the tests.

`jaspr_cli` is a dev dependency and run through `dart run`; nothing is activated globally.

## Checks

Every check is one workflow in the repo root's `.github/workflows/` (GitHub-hosted `ubuntu-24.04`, verification
only, on `pull_request` and on push to `development` and `production`) and one local command.
The workflows share `.github/actions/setup`, which downloads the pinned Dart SDK 3.13.4 and
verifies its sha256 (the Dart SDK zip instead of the whole Flutter tarball: the site has no
Flutter dependency, and the zip is a fraction of the size while still pinning exactly the
Dart of Flutter 3.47.5).

| check | what it enforces | local command |
| --- | --- | --- |
| `format` | `dart format` clean | *(repo root)* `fvm dart format --output=none --set-exit-if-changed .` |
| `analyze` | no analyzer findings (very_good_analysis), infos included | *(repo root)* `fvm dart analyze --fatal-infos` |
| `test` | unit tests plus tests over a fresh build; the repo-wide tooling's own tests run from the repo root | `fvm dart test`, and *(repo root)* `fvm dart test` |
| `build` | the static build succeeds | `fvm dart run tool/build.dart` |
| `licence-check` | pub (and npm lockfile, `apps/*/tool/*/` included) licences against the org policy; needs network (pub.dev) and `dart pub get` first (the pub cache) | *(repo root)* `fvm dart run tool/licence_check.dart` |
| `html-check` | head metadata, internal links, fragments, foreign hosts (HTML and CSS, Google Fonts included; the only exceptions are the outbound `<a href>` URLs of `lib/src/outbound.dart` and the links of the posts in `content/`, matched character for character, never as a request), sitemap with hreflang alternates (the redirect pages of the retired URLs are held to their own rules: a refresh to the home page, that page as canonical, `noindex`, no alternates, not in the sitemap), `robots.txt`, Open Graph and Twitter tags, the share images and the `Organization` JSON-LD (checked against the route table and the page copy), no storage API or `document.cookie` anywhere, no inline CSS (`inline-style`: no `<style>` element or `style` attribute in any built page, so the server can send a strict `style-src 'self'` with no hashes), no hard-coded colours, no duration or easing literals and no animation of anything but `transform`/`opacity` in the site's own CSS (tokens only), over the built site (build first); the workflow also runs the font coverage check and `browser_check` (headless Chrome over the built site: the favicon set and manifest load with status 200 and the SVG mark is ink on light, paper on dark; no horizontal scroll at 320/375/768/1280 px on every page, keyboard walkthrough with focus rings, language switch, the retired URLs ending on Home, UI motion incl. the sting by referrer and under `--force-prefers-reduced-motion`; needs Chrome, `$CHROME` overrides the binary) | `fvm dart run tool/html_check.dart`, `fvm dart run tool/fonts/check_coverage.dart build/jaspr`, `fvm dart run tool/browser_check.dart [--screenshots <dir>]` |
| `a11y` | accessibility over the built site, both languages, 404 pages included: `tool/a11y_check.dart` (headless Chrome: one banner/main/contentinfo landmark, named navigation landmarks, one H1, no skipped heading level, `lang`, names on every link, button and summary, a 2px focus ring on every tab stop in order, text contrast in the light and the dark theme) and Lighthouse's accessibility audits via `tool/a11y/` (dev-only npm tooling, lockfile committed; any failed audit fails; `axe-core` is the org's recorded dev-scope MPL-2.0 exception); the manual test matrix is `docs/accessibility.md` | `fvm dart run tool/a11y_check.dart`, `npm --prefix tool/a11y ci --ignore-scripts && node tool/a11y/lighthouse_a11y.mjs` (build first; `$CHROME_PATH` picks Chrome for Lighthouse) |
| `brand-check` | `web/brand/` matches `brand.lock.json`: no modified, missing or unexpected file; offline | `fvm dart run tool/brand_sync.dart --check` |
| `branch-lint` | the branch is `<family>/<N>-<slug>` (no argument: audits all local branches) | *(repo root)* `fvm dart run tool/branch_lint.dart [branch]` |
| `lint-history` | every commit is `type(scope): description (#N)`; exempt by SHA only via `tool/commit-baseline.txt` | *(repo root)* `fvm dart run tool/lint_history.dart` |
| `changelog-check` | `CHANGELOG.md` exists with an `Unreleased` section | `fvm dart run tool/changelog_check.dart` |

The licence gate allows MIT, Apache-2.0 (also with LLVM-exception), BSD-2/3-Clause, Unicode-3.0,
Unlicense, CC0-1.0, Zlib, ISC, PSF-2.0, BlueOak-1.0.0, MIT-0 and 0BSD; denies GPL, AGPL, LGPL,
SSPL and BUSL; and denies MPL-2.0 unless recorded in `tool/licence-exceptions.yaml`. An unknown
licence fails. A pub package pub.dev reports no licence tag for (its tag analysis is intermittent)
is classified from its LICENSE file in the pub cache instead, and the run says so: standard MIT,
BSD-2/3-Clause and Apache-2.0 texts are recognised, a missing or unrecognised file is denied.
Recorded exceptions and hand-verified detection gaps are printed on every run.

## Routes

`lib/src/routes.dart` is the single route table. Every page exists in both languages; the
language switch, hreflang alternates and canonical URLs all derive from it.

| page | German | English |
| --- | --- | --- |
| Home | `/` | `/en/` |
| Blog (index), only with a post | `/blog/` | `/en/blog/` |
| One post, in the language it is written in | `/blog/<slug>/` | `/en/blog/<slug>/` |
| About (retired: a redirect page to Home, see `docs/redirects.md`) | `/ueber/` | `/en/about/` |
| Contact | `/kontakt/` | `/en/contact/` |
| Auditor package (the demo viewer) | `/pruefungspaket/` | `/en/auditor-package/` |
| Impressum | `/impressum/` | `/en/impressum/` |
| Datenschutz | `/datenschutz/` | `/en/datenschutz/` |
| 404 | `/404.html` | `/en/404.html` |

Home (the business card: the statement and the fact sheet, brand decision 59), Contact and the 404 pages carry their content (copy as data in `lib/src/copy/`, tested against the built pages); Impressum and Datenschutz are legal texts in `lib/src/legal_content.dart`. The posts are data files in `content/` (`content/README.md` has the shape): a page, a nav item or a sitemap entry exists only for a file that exists, so with no post nothing about the blog is built, and a request for `/blog/` gets the 404 page. About folded into Home and Works is gone: `/ueber/` and `/en/about/` are built as redirect pages (`lib/src/redirects.dart`, written by `tool/build.dart`, not routes: they are in no sitemap and no nav), and `/arbeiten/` and `/en/work/` get the 404 page. `routesFor(SiteContent)` in `lib/src/routes.dart` lists exactly the pages that are built; the sitemap, the language switch, the hreflang alternates (a post written in one language has one) and the checks all read it. The 404 pages are `noindex`, outside the sitemap and use root-absolute URLs only, so the server can answer any unknown path with them (English below `/en/`).
The built HTML references only same-origin resources and carries no inline CSS: the reveal stagger is `data-i="N"` (rules in `web/site.css`), and the sting's keyframes, which the vendored `sting-mark.svg` ships in a `<style>` block, are extracted by `tool/brand_sync.dart` into the vendored `web/brand/sting/sting-mark.css` (linked on the home pages, covered by `brand.lock.json` and `brand_sync --check`).

## Brand assets

`web/brand/` is vendored, never edited by hand: design tokens (`tokens.css`), logo SVGs, the favicon set, the fish SVGs and `fish.css`, and the animated sting SVGs with their stills, from a pinned release of `cubealgos/branding` (all rights reserved, see `web/brand/README.md`). To bump the brand version: run `fvm dart run tool/brand_sync.dart --version vX.Y.Z`, review the diff of `web/brand/` and `brand.lock.json`, run the checks, commit both together. A failed download or sha256 mismatch exits non-zero and leaves the tree untouched.

## Fonts

Onest (800 display, 400 text) and DM Mono (400) are self-hosted from `web/fonts/` (SIL OFL 1.1, licences in `web/fonts/licenses/`); the built site makes no request to Google Fonts or any other third party, and `html-check` fails if a built page or stylesheet points at one. Source, subsetting recipe and coverage check: `tool/fonts/README.md`.

## Versions

Jaspr 0.23.5 (`jaspr`, `jaspr_builder`, `jaspr_cli`, all pinned exactly). `build_runner` is held
at 2.15.1 because `jaspr_builder` 0.23.5 needs `analyzer ^12.1.0`, which newer `build_runner`
releases exclude.

## Layout

| path | what is in it |
| --- | --- |
| `lib/main.server.dart` | Server entrypoint (`mode: static` pre-renders every route). |
| `lib/app.dart` | Root component: reports all routes to the build, renders the page shell for the request path. |
| `lib/src/routes.dart` | The route table (page keys, both paths, the pages of posts, switch target, `routesFor`). |
| `lib/src/redirects.dart` | The retired About URLs and the redirect page each is built as. |
| `lib/src/outbound.dart` | The outbound link allow-list and `namesProduct`, the one switch that names wearenotabank or not. |
| `lib/src/page_meta.dart` | Title, description and H1 per page and language (and their wording for the state that does not name wearenotabank); a post's come from its data file. |
| `lib/src/content/` | The posts (`post.dart`, `markdown.dart`: the blog's small Markdown) and `SiteContent`, what the pages and checks read. |
| `lib/src/pages/` | The page bodies: Home, Contact, the blog index and a post, the 404. |
| `content/` | One Markdown file per post and language (`content/README.md`). |
| `lib/src/page.dart` | The page shell (`lang`, title, description, canonical, hreflang, skip link, header, `<main>`, footer). |
| `lib/src/chrome.dart`, `lib/src/chrome_text.dart` | Skip link, header (logo lockup, nav, EN/DE switch), footer, and their text per language (footer copy per the brand copy). |
| `brand.lock.json` | The vendored brand release tag and the sha256 of every file in `web/brand/`. |
| `web/auditor-package/` | The auditor-package page's static parts: `viewer/`, Logbuch, the static viewer of the private `auditor-package` repository (Apache-2.0, Cube Algos), vendored with one recorded no-storage patch and otherwise never edited here (provenance and patch in its `README.md`); `demos.js` (generated); `page.js`, which hands a demo or the visitor's file to the framed viewer. The viewer's files are exempt from the page rules of `html-check` and from Lighthouse as pages (they are audited inside the page's frame), not from the third-party, inline-style and storage rules. `browser_check` opens both demos, a picked and a dropped file on both language versions and fails on any request after the load event other than `blob:` and `data:`. |
| `auditor_package/` | The two demo packages (an invented company; the reproducible `just demo` build of `auditor-package` at `6ce1e53`), the source of `demos.js`, and `logbuch-no-storage.patch`, the one local patch of the vendored viewer; not shipped as files. |
| `web/sting.js` | Loaded in `<head>` on the home pages only: plays the animated sting unless `document.referrer` is a page of this site (same origin), never under reduced motion; otherwise the hero keeps the still. Stores nothing. |
| `web/` | Static files copied into the build as is: `robots.txt`, `site.css` (the page frame; colours only from the tokens), `brand/` (vendored branding release), `fonts/` (self-hosted Onest and DM Mono woff2 subsets, `fonts.css`, OFL licences in `fonts/licenses/`). |
| `test/` | Route-table unit tests and tests over the built output. |
| `tool/` | The site's own scripts: `build.dart`, `html_check.dart`, `browser_check.dart`, `a11y_check.dart`, `brand_sync.dart`, `og_images.dart`, `package_release.dart`, `changelog_check.dart`, `fonts/`, `a11y/`, with shared code in `tool/src/`. The repo-wide scripts (`licence_check.dart`, `branch_lint.dart`, `lint_history.dart`, `hooks.dart`, the `hooks/commit-msg` git hook, `commit-baseline.txt`, `licence-exceptions.yaml`) are in the repo root's `tool/`. |
| `docs/` | The site's own documents (releasing, redirects, accessibility). |
| `CHANGELOG.md` | Keep-a-changelog style, with an `Unreleased` section; its `## X.Y.Z` section is the release notes. |

The setup action and one workflow per check are in the repo root's `.github/`; `CLAUDE.md` (the rules for working in this repo with Claude Code) is the root one.

## Contributing

Branches, commits and PRs follow the rules in the root `CONTRIBUTING.md` and `CLAUDE.md`.

## Licence

| part | licence | may you reuse it? |
| --- | --- | --- |
| Source code (everything in this repository except the two rows below) | Apache-2.0 + CLA, see the root `LICENSE`, `NOTICE`, `CLA.md` | Yes, under Apache-2.0. Contributions need a signed CLA. |
| Brand assets: everything under the vendored `web/brand/` directory (added in #6): logos, wordmark, fish, share images | All rights reserved, per `assets/LICENSE.md` of the `cubealgos/branding` repository | No. Not relicensed here. |
| Page copy: the words on the site, in any language | All rights reserved, Cube Algos UG (haftungsbeschränkt) | No. Not offered for reuse. |

The Apache-2.0 licence covers the code only, not the words or the images.
