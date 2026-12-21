// SPDX-License-Identifier: Apache-2.0

/// Rules over the built blog: what the template promises about its output and
/// the built files can show without a browser.
library;

import 'dart:io';

import 'package:blog/src/emit/share_card_png.dart';
import 'package:blog/src/site/site_paths.dart';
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
/// - every page names its share card in `og:image` and `twitter:image`: the
///   same PNG on [origin], present in the build and
///   [shareCardWidth] x [shareCardHeight] pixels;
/// - no page says Logbuch's internal file name ([internalJargon]) in its
///   text or its attributes;
/// - the sitemap, `robots.txt`, one feed and the 404 page exist.
List<Finding> checkBuiltSite(Directory buildDir, String origin) {
  final findings = <Finding>[];
  for (final entity in buildDir.listSync(recursive: true)) {
    if (entity is! File) continue;
    final rel = p.relative(entity.path, from: buildDir.path);
    if (rel.endsWith('.html')) {
      final html = entity.readAsStringSync();
      _checkPage(rel, html, origin, buildDir, findings);
      _checkJargon(rel, html, findings);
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

/// Logbuch's internal file name, never copy (owner, 2026-12-21): a page says
/// what the thing is, a company's annual accounts in the browser, and calls
/// the file "a Logbuch file" / „eine Logbuch-Datei". Matched without regard
/// to case on the page with whitespace collapsed; a path such as
/// `/auditor-package/` is not caught.
const List<String> internalJargon = [
  'Prüfungspaket',
  'auditor package',
  'auditpkg-Datei',
  'auditpkg file',
];

/// The names the sites no longer carry (owner, 2026-12-21: wearenotabank is
/// dropped from cubealgos.de, the blog included). Matched like the jargon, in
/// links and attributes too.
const List<String> droppedNames = ['wearenotabank'];

void _checkJargon(String rel, String html, List<Finding> out) {
  final text = html.replaceAll(RegExp(r'\s+'), ' ').toLowerCase();
  for (final phrase in internalJargon) {
    if (text.contains(phrase.toLowerCase())) {
      out.add(Finding(rel, 'says "$phrase", an internal name'));
    }
  }
  for (final name in droppedNames) {
    if (text.contains(name)) {
      out.add(Finding(rel, 'names "$name", which the site no longer names'));
    }
  }
}

bool _onSite(String url) => url.startsWith('/') && !url.startsWith('//');

void _checkPage(
  String rel,
  String html,
  String origin,
  Directory buildDir,
  List<Finding> out,
) {
  final images = <String, String>{};
  for (final m in _tag.allMatches(html)) {
    final name = m[1]!.toLowerCase();
    final attrs = {
      for (final a in _attribute.allMatches(m[2]!)) a[1]!.toLowerCase(): a[2]!,
    };
    if (attrs.containsKey('style')) {
      out.add(Finding(rel, 'a style attribute on <$name>'));
    }
    if (name == 'style') out.add(Finding(rel, 'a <style> element'));
    if (name == 'meta') {
      final key = attrs['property'] ?? attrs['name'];
      if (key == 'og:image' || key == 'twitter:image') {
        images[key!] = attrs['content'] ?? '';
      }
    }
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
  _checkImages(rel, images, origin, buildDir, out);
}

void _checkImages(
  String rel,
  Map<String, String> images,
  String origin,
  Directory buildDir,
  List<Finding> out,
) {
  for (final key in const ['og:image', 'twitter:image']) {
    final url = images[key];
    if (url == null) {
      out.add(Finding(rel, 'has no $key'));
      continue;
    }
    final prefix = '$origin/';
    final file = url.startsWith(prefix) && url.endsWith('.png')
        ? File(p.join(buildDir.path, url.substring(prefix.length)))
        : null;
    if (file == null) {
      out.add(Finding(rel, '$key is not a PNG on the blog: $url'));
    } else if (!file.existsSync()) {
      out.add(Finding(rel, '$key names a file the build lacks: $url'));
    } else {
      final size = pngSize(file.readAsBytesSync());
      if (size?.width != shareCardWidth || size?.height != shareCardHeight) {
        out.add(
          Finding(
            rel,
            '$key is not a ${shareCardWidth}x$shareCardHeight PNG: $url',
          ),
        );
      }
    }
  }
  if (images['og:image'] != images['twitter:image']) {
    out.add(Finding(rel, 'og:image and twitter:image differ'));
  }
}
