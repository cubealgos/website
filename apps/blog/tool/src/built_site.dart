// SPDX-License-Identifier: Apache-2.0

/// Rules over the built blog: what the template promises about its output and
/// the built files can show without a browser.
library;

import 'dart:io';

import 'package:path/path.dart' as p;

/// One broken rule: [page] is the file, [message] says what is wrong.
class Finding {
  /// Creates a finding.
  const new(this.page, this.message);

  /// The file, relative to the build directory.
  final String page;

  /// What is wrong.
  final String message;

  @override
  String toString() => '$page: $message';
}

final RegExp _tag = RegExp(r'<([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>');
final RegExp _attribute = RegExp(r'([a-zA-Z-]+)\s*=\s*"([^"]*)"');
final RegExp _cssUrl = RegExp(r'url\(\s*["\x27]?([^)"\x27]+)');

/// Checks every file in [buildDir] against [origin] (the blog's own origin):
///
/// - a page loads nothing: every `src`, every `href` of a stylesheet, icon or
///   preload `link` and every CSS `url()` is a path on this site;
/// - the only script is the JSON-LD data block; there is no `<style>`
///   element and no `style=` attribute;
/// - every `canonical` and `alternate` address is on [origin];
/// - the sitemap, `robots.txt`, one feed and the 404 page exist.
List<Finding> checkBuiltSite(Directory buildDir, String origin) {
  final findings = <Finding>[];
  for (final entity in buildDir.listSync(recursive: true)) {
    if (entity is! File) continue;
    final rel = p.relative(entity.path, from: buildDir.path);
    if (rel.endsWith('.html')) {
      _checkPage(rel, entity.readAsStringSync(), origin, findings);
    } else if (rel.endsWith('.css')) {
      for (final m in _cssUrl.allMatches(entity.readAsStringSync())) {
        final url = m[1]!.trim();
        if (!url.startsWith('/') || url.startsWith('//')) {
          findings.add(Finding(rel, 'a CSS url() leaves the site: $url'));
        }
      }
    }
  }
  for (final required in [
    'sitemap.xml',
    'robots.txt',
    'feed.xml',
    '404.html',
  ]) {
    if (!File(p.join(buildDir.path, required)).existsSync()) {
      findings.add(Finding(required, 'is missing from the build'));
    }
  }

  return findings;
}

bool _onSite(String url) => url.startsWith('/') && !url.startsWith('//');

void _checkPage(String rel, String html, String origin, List<Finding> out) {
  for (final m in _tag.allMatches(html)) {
    final name = m[1]!.toLowerCase();
    final attrs = {
      for (final a in _attribute.allMatches(m[2]!)) a[1]!.toLowerCase(): a[2]!,
    };
    if (attrs.containsKey('style')) {
      out.add(Finding(rel, 'a style attribute on <$name>'));
    }
    if (name == 'style') out.add(Finding(rel, 'a <style> element'));
    if (name == 'script' && attrs['type'] != 'application/ld+json') {
      out.add(Finding(rel, 'an executable <script>'));
    }
    final src = attrs['src'];
    if (src != null && !_onSite(src)) {
      out.add(Finding(rel, '<$name src> loads from another host: $src'));
    }
    if (name == 'link') {
      final relation = attrs['rel'] ?? '';
      final href = attrs['href'] ?? '';
      if (relation == 'canonical' || relation == 'alternate') {
        // The feed link is a path; the alternates and the canonical are
        // absolute on the blog's own origin.
        if (!_onSite(href) && !href.startsWith('$origin/')) {
          out.add(Finding(rel, '$relation points off the site: $href'));
        }
      } else if (!_onSite(href)) {
        out.add(Finding(rel, '<link rel="$relation"> loads $href'));
      }
    }
  }
}
