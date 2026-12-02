# Releasing the blog

The blog is released as its own tagged archive, apart from the site (`apps/website/docs/releasing.md`).
Nothing is deployed from this repo: the archive is fetched by the deploy tooling. A failed release workflow
gates nothing: it is a new bug issue.

| | site | blog |
| --- | --- | --- |
| tag | `vX.Y.Z` | `blog-vX.Y.Z` |
| version source | `apps/website/pubspec.yaml` | `apps/blog/pubspec.yaml` |
| changelog section | `apps/website/CHANGELOG.md` | `apps/blog/CHANGELOG.md` |
| workflow | `release.yml` | `release-blog.yml` |
| asset | `site-vX.Y.Z.tar.gz` | `blog-vX.Y.Z.tar.gz` |

The tag filters are disjoint (`v*.*.*` never matches a tag starting `blog-`, `blog-v*.*.*` never matches
one starting `v`), so a tag runs exactly one of the two workflows.

1. Branch `release/<N>-X.Y.Z` from `development` (in a worktree).
2. Bump `version:` in `apps/blog/pubspec.yaml` to `X.Y.Z` and turn the `Unreleased` entries of
   `apps/blog/CHANGELOG.md` into a `## X.Y.Z` section (leave a fresh empty `## Unreleased` above it).
3. Open a PR titled `release(blog): X.Y.Z (#N)`; plain merge into `production`.
4. Tag the merge commit on `production`: `git tag -a blog-vX.Y.Z -m blog-vX.Y.Z && git push origin blog-vX.Y.Z`.
5. Merge `production` back into `development` (`merge(blog): production into development (#N)`).

Pushing the tag runs `.github/workflows/release-blog.yml` (GitHub-hosted `ubuntu-24.04`, default
`GITHUB_TOKEN` only, `contents: write` on the release job only). It

1. refuses a tag whose commit is not on `production`;
2. builds the blog (`tool/build.dart`) and runs its built-site check (`tool/check_built.dart`);
3. packages it with the site's `apps/website/tool/package_release.dart`, which refuses a tag that is not
   `blog-vX.Y.Z`, does not equal the `apps/blog/pubspec.yaml` version, or has no non-empty
   `apps/blog/CHANGELOG.md` section;
4. verifies the checksum;
5. creates the GitHub release (notes = that CHANGELOG section; a tag with a `-suffix` is a pre-release)
   with two assets, idempotently: if the release exists, the run succeeds only if the published
   `.sha256` equals the rebuilt one, and never overwrites or re-uploads an archive. A different checksum
   is a real discrepancy: do not delete the release, open a bug issue.

The assets:

- `blog-vX.Y.Z.tar.gz`: the contents of `apps/blog/build/jaspr/` at the top level (`index.html`, `en/`,
  `feed.xml`, `sitemap.xml`, `robots.txt`, ...), without the build tool's leftovers (`packages`,
  `.dart_tool`, `.build.manifest`).
- `blog-vX.Y.Z.tar.gz.sha256`: `<hash>  blog-vX.Y.Z.tar.gz`, verify with
  `shasum -a 256 -c blog-vX.Y.Z.tar.gz.sha256`.

## Reproducibility

The archive is packed by the same code as the site's (entries sorted bytewise, every mtime the tagged
commit's time, owner and group 0, a fixed gzip header): rebuilding the same tag yields the same sha256.
To package locally without a tag, build the blog, then run the packager from `apps/website/`:

```sh
(cd apps/blog && fvm dart run tool/build.dart)
cd apps/website
fvm dart run tool/package_release.dart --tag blog-v$(sed -n 's/^version: //p' ../blog/pubspec.yaml) --mtime 0
```

The archive and its checksum land in `apps/blog/dist/` (needs a `## <version>` section in
`apps/blog/CHANGELOG.md`; `--mtime` defaults to the HEAD commit time).
