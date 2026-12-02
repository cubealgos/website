# cubealgos

The Cube Algos monorepo, built on the layout of the `flutter_template` monorepo: a Dart
[pub workspace](https://dart.dev/tools/pub/workspaces) at the root, apps under `apps/`, and the
repo-wide tooling, lint and CI gates shared by all of them.

Only what the sites need is here. There is no Flutter app or backend; the one core package is the
shared legal facts.

| path | what is in it |
| --- | --- |
| `apps/website/` | cubealgos.de, a [Jaspr](https://jaspr.site) static site in Dart, German at the root and English under `/en/`. Its own README lists its scripts, routes, checks and layout. |
| `apps/blog/` | blog.cubealgos.de, a second Jaspr static site: Markdown posts in German and English, built to plain HTML with full page metadata. Its own README lists its commands, the post format and the theme. Not deployed from this repository yet. |
| `core/contracts/legal_facts/` | The company facts the Impressum publishes, read by both sites. |
| `tool/` | Repo-wide tooling: the licence gate, branch and commit-history lint, the `commit-msg` hook installer and `licence-exceptions.yaml`. |
| `test/` | The tests of that tooling (the site's tests are in `apps/website/test/`). |
| `.github/` | The setup action and one workflow per check, plus the release workflow. GitHub-hosted runners only. |
| `pubspec.yaml`, `pubspec.lock` | The workspace root: dev tooling only. One resolution and one committed lockfile for the whole tree. |
| `analysis_options.yaml` | The lint base (very_good_analysis) every member includes. |
| `CLAUDE.md`, `CONTRIBUTING.md`, `CLA.md`, `LICENSE`, `NOTICE`, `SECURITY.md` | Rules, licence and security policy for the whole repo. |

## Toolchain

Flutter 3.47.5 / Dart 3.13.4 via [FVM](https://fvm.app) (`.fvmrc`): always `fvm dart ...`.
Install the git hooks once per clone with `fvm dart run tool/hooks.dart`.

## Commands

| from | command | what it does |
| --- | --- | --- |
| repo root | `fvm dart pub get` | Resolves the whole workspace. |
| repo root | `fvm dart format --output=none --set-exit-if-changed .` | Format check, all members. |
| repo root | `fvm dart analyze --fatal-infos` | Analysis, all members. |
| repo root | `fvm dart test` | The repo-wide tooling's tests. |
| `apps/blog` | `fvm dart run tool/build.dart`, `fvm dart test`, `fvm dart run tool/check_built.dart` | Build the blog (emit the crawler files, then `jaspr build`), its tests, and the built-output check. See `apps/blog/README.md`. |
| repo root | `fvm dart run tool/licence_check.dart` | Licence gate (needs network). |
| repo root | `fvm dart run tool/branch_lint.dart [branch]` | Branch name lint. |
| repo root | `fvm dart run tool/lint_history.dart` | Commit subject lint over the whole history. |
| `apps/website` | see `apps/website/README.md` | Build, tests, HTML, fonts, brand, share images, browser and accessibility checks, the release archive. |

## Releases

Two tag forms on `production`, each its own archive. `vX.Y.Z` releases the site:
`.github/workflows/release.yml` builds `apps/website` and publishes `site-vX.Y.Z.tar.gz` and its
`.sha256`. `blog-vX.Y.Z` releases the blog: `.github/workflows/release-blog.yml` builds `apps/blog` and
publishes `blog-vX.Y.Z.tar.gz` and its `.sha256`. See `apps/website/docs/releasing.md` and
`apps/blog/docs/releasing.md`.

## Contributing

Branches, commits and PRs follow `CONTRIBUTING.md` and `CLAUDE.md`.

## Licence

| part | licence | may you reuse it? |
| --- | --- | --- |
| Source code (everything in this repository except the two rows below) | Apache-2.0 + CLA, see `LICENSE`, `NOTICE`, `CLA.md` | Yes, under Apache-2.0. Contributions need a signed CLA. |
| Brand assets: everything under the vendored `apps/website/web/brand/` directory: logos, wordmark, fish, share images | All rights reserved, per `assets/LICENSE.md` of the `cubealgos/branding` repository | No. Not relicensed here. |
| Page copy: the words on the site, in any language | All rights reserved, Cube Algos UG (haftungsbeschränkt) | No. Not offered for reuse. |

The Apache-2.0 licence covers the code only, not the words or the images.
