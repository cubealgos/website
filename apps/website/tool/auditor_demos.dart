// SPDX-License-Identifier: Apache-2.0

// Writes web/auditor-package/demos.js from the demo packages in
// auditor_package/. Re-run and commit after replacing a demo package.
//
//   fvm dart run tool/auditor_demos.dart           write
//   fvm dart run tool/auditor_demos.dart --check   offline: fail if stale
import 'dart:io';

import 'src/auditor_demos.dart';

void main(List<String> args) {
  final text = demosScriptText(readDemos());
  final file = File(demosScriptFile);
  if (args.contains('--check')) {
    if (!file.existsSync() || file.readAsStringSync() != text) {
      stderr.writeln(
        'auditor_demos: $demosScriptFile is stale; run '
        'fvm dart run tool/auditor_demos.dart.',
      );
      exit(1);
    }
    stdout.writeln('auditor_demos: $demosScriptFile is current.');
    return;
  }
  file.writeAsStringSync(text);
  stdout.writeln('auditor_demos: wrote $demosScriptFile.');
}
