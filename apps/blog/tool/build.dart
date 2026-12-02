// SPDX-License-Identifier: Apache-2.0

// Builds the static blog into `build/jaspr/`: writes the crawler files and the
// share cards into `web/` (`tool/emit_static.dart`), runs `jaspr build` and
// prunes the output to the deployable files (`jaspr build` also leaves the
// build tooling's own bookkeeping next to the pages).
//
// Run from `apps/blog`: `fvm dart run tool/build.dart`.
// A command-line tool: it prints what it did.
// ignore_for_file: avoid_print
import 'dart:io';

const _outDir = 'build/jaspr';
const _leftovers = ['packages', '.dart_tool', '.build.manifest'];

Future<int> _run(List<String> args) => Process.start(
  Platform.resolvedExecutable,
  args,
  mode: ProcessStartMode.inheritStdio,
).then((process) => process.exitCode);

Future<void> main() async {
  final emit = await _run(['run', 'tool/emit_static.dart']);
  if (emit != 0) exit(emit);
  final build = await _run(['run', 'jaspr_cli:jaspr', 'build']);
  if (build != 0) exit(build);
  for (final name in _leftovers) {
    final dir = Directory('$_outDir/$name');
    if (dir.existsSync()) dir.deleteSync(recursive: true);
    final file = File('$_outDir/$name');
    if (file.existsSync()) file.deleteSync();
  }
  print('static blog written to $_outDir');
}
