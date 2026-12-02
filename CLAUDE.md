# CLAUDE.md — cubealgos

The Cube Algos monorepo, a Dart pub workspace on the `flutter_template` layout. It holds two apps:
`apps/website`, Cube Algos' public website (cubealgos.de), a Jaspr **static** site, German at the root and
English under `/en/`, and `apps/blog`, the blog (blog.cubealgos.de), a second Jaspr static site, German at the
root and English under `/en/`. Repo-wide tooling is in `tool/`, each site's own in `apps/<app>/tool/`. The only
core package is `core/contracts/legal_facts`, the company facts both sites read; there is no Flutter app or
backend. Public repo: no secrets and no personal data beyond the legal facts the Impressum
publishes by law (`core/contracts/legal_facts/lib/legal_facts.dart`: company, address, managing director, register,
VAT ID, email, phone) (see `NOTICE`).

## Read this before you do that

| about to… | read first |
| --- | --- |
| install the git hooks | `README.md` Commands: `fvm dart run tool/hooks.dart` from the repo root (once per clone) |
| start work on an issue | Branches below: new worktree, never the main checkout |
| add a dependency | its licence must be on the allow list of the licence gate (`tool/licence_check.dart`); copyleft is denied |
| add a post | `apps/blog/README.md` "Writing a post": one Markdown file per post and language under `apps/blog/content/`, validated at build time. The website itself carries no post (they live on the blog); `apps/website/content/README.md` still describes its format |
| name wearenotabank, or stop naming it | one switch, `namesProduct` in `apps/website/lib/src/outbound.dart` (brand decisions 58 and 59; the constraints D1 to D10 of wearenotabank `DEC-082`): flip it, re-run `fvm dart run tool/og_images.dart` (in `apps/website`), and `product_state_test.dart` shows what the other state looks like |
| touch brand assets or page copy | they are all rights reserved, not covered by Apache-2.0 (`NOTICE`, README "Licence") |
| change the blog's theme | `apps/blog/web/theme.css` is the one theme file; the layout (`blog.css`) is not edited; `apps/blog/README.md` "Theming" |
| cut a release | `apps/website/docs/releasing.md` (site) or `apps/blog/docs/releasing.md` (blog); the tag forms `vX.Y.Z` and `blog-vX.Y.Z` and the asset names `site-vX.Y.Z.tar.gz` and `blog-vX.Y.Z.tar.gz` are what the server pulls, so they do not change |

## Layout and where commands run

Root: `pubspec.yaml` (workspace), `analysis_options.yaml` (lint base every member includes), `tool/` and
`test/` (licence gate, branch and history lint, hook), `.github/`. `apps/website/`: the site, its own `tool/`,
`test/`, `docs/`, `CHANGELOG.md`, `pubspec.yaml` (the version the release tag must equal). Format, analyze,
the licence gate, branch lint and history lint run from the root; build, tests, html, fonts, brand, share-image,
browser and accessibility checks run from `apps/website/`. `apps/blog/`: the blog, with its own `tool/`
(`build.dart`, `emit_static.dart`, `check_built.dart`), `test/`, `content/` (the posts), `CHANGELOG.md`; its build,
tests and built-output check run from `apps/blog/`. The blog is released on its own tag form (`apps/blog/docs/releasing.md`).

## Toolchain

Flutter 3.47.5 / Dart 3.13.4 via FVM (`.fvmrc`): always `fvm dart ...`. CI uses **GitHub-hosted
runners only** (`runs-on: ubuntu-24.04`), never the org's self-hosted runner: fork PRs on a
public repo could run code on the server. CI is verification only, on push to `development` and
`production` and on `pull_request`; deployment is a separate release workflow on a tag and
gates nothing.

## Branches and issues

Two long-lived branches: `production` (releasable) and `development` (integration, default).
Both are merge-only: never push to either directly. Every working branch is `<family>/<N>-<slug>`
(`N` = GitHub issue number), family one of `feature/` `bugfix/` `chore/` `documentation/`
`release/` (from `development`) or `hotfix/` (from `production`).

Every working branch lives in its own worktree at `.worktrees/<N>/`
(`git worktree add --relative-paths .worktrees/<N> -b <family>/<N>-<slug> origin/development`).
The main checkout stays parked on `development`. `.worktrees/` is gitignored. **`git stash` is
forbidden**: use a worktree or a WIP commit. Rebase freely before a PR exists; once a PR is
open, only `git merge development` into the branch.

1 PR = 1 issue. The PR title is a conforming commit subject ending `(#N)`; the body carries the
issue's acceptance-criteria checklist. **Plain merge only** (never squash, never rebase-merge).
The maintainer reviews and merges; nobody else closes issues or changes repo settings.

## Commits

`type(scope): description (#N)`: type and scope both required, type one of `feat fix docs style
refactor perf test build ci chore revert merge release`; no exemption for merge or release
commits (`merge(<scope>): <branch> into <target> (#N)`). Enforced locally by
`tool/hooks/commit-msg` after `fvm dart run tool/hooks.dart`.

## Licence

Code: **Apache-2.0 + CLA** (`LICENSE`, `NOTICE`, `CLA.md`); code files carry
`SPDX-License-Identifier: Apache-2.0`. Brand assets (everything under `apps/website/web/brand/`, vendored
from `cubealgos/branding`) and page copy are all rights reserved and carry no SPDX header.
