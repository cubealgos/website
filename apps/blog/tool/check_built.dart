// SPDX-License-Identifier: Apache-2.0

// Checks the built blog (`build/jaspr/`, build first with
// `fvm dart run tool/build.dart`): nothing loads from another host, no script
// but the JSON-LD data, no inline style, and the crawler files exist.
//
// Run from `apps/blog`: `fvm dart run tool/check_built.dart [build-dir]`.
// A command-line tool: it prints the findings.
// ignore_for_file: avoid_print
import 'dart:io';

import 'package:blog/src/site_config.dart';

import 'src/built_site.dart';

void main(List<String> args) {
  final dir = Directory(args.isEmpty ? 'build/jaspr' : args.first);
  if (!dir.existsSync()) {
    stderr.writeln('check_built: ${dir.path} is missing; build first.');
    exit(2);
  }
  final findings = checkBuiltSite(dir, siteOrigin);
  if (findings.isNotEmpty) {
    findings.forEach(stderr.writeln);
    stderr.writeln('check_built: ${findings.length} finding(s).');
    exit(1);
  }
  print('check_built: ${dir.path} loads nothing from another host.');
}
