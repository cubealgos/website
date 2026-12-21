// SPDX-License-Identifier: Apache-2.0

import 'dart:io';

import 'package:test/test.dart';
import 'package:website/src/auditor_package.dart';

import '../../tool/src/auditor_demos.dart';

void main() {
  test('demos.js is current with the demo packages', () {
    expect(
      File(demosScriptFile).readAsStringSync(),
      demosScriptText(readDemos()),
      reason: 'run fvm dart run tool/auditor_demos.dart',
    );
  });

  test('the script holds the demos in button order', () {
    final text = demosScriptText({
      for (final n in demoNames) n: [n.length],
    });
    expect(text, startsWith('// SPDX-License-Identifier: Apache-2.0\n'));
    expect(
      text.indexOf(demoNames.first),
      lessThan(text.indexOf(demoNames.last)),
    );
    expect(text, contains('window.AP_DEMOS = {'));
  });
}
