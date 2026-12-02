// SPDX-License-Identifier: Apache-2.0

import 'dart:io';

import 'package:test/test.dart';

import '../../tool/src/release.dart';

const _changelog = '''
# Changelog

## Unreleased

- next.

## 1.2.3 - 2026-10-01

- shipped.
- also.

## 1.2.2

- old.
''';

void main() {
  test('versionOfTag accepts vX.Y.Z and pre-releases only', () {
    expect(versionOfTag('v1.2.3'), '1.2.3');
    expect(versionOfTag('v0.0.1-rc1'), '0.0.1-rc1');
    expect(() => versionOfTag('1.2.3'), throwsFormatException);
    expect(() => versionOfTag('v1.2'), throwsFormatException);
  });

  test('both tag forms parse, and neither is read as the other', () {
    expect(appOfTag('v1.2.3'), ReleaseApp.site);
    expect(appOfTag('blog-v1.2.3'), ReleaseApp.blog);
    expect(appOfTag('blog-v0.0.1-rc1'), ReleaseApp.blog);
    expect(versionOfAnyTag('blog-v1.2.3'), '1.2.3');
    expect(versionOfAnyTag('v1.2.3'), '1.2.3');
    // The site's parser refuses the blog's tag, so it can never package it.
    expect(() => versionOfTag('blog-v1.2.3'), throwsFormatException);
    for (final bad in [
      'blog-1.2.3',
      'blog-v1.2',
      'xblog-v1.2.3',
      'blog-v1.2.3 ',
      'site-v1.2.3',
      'blog-vv1.2.3',
    ]) {
      expect(() => appOfTag(bad), throwsFormatException, reason: bad);
    }
    expect(ReleaseApp.site.archiveName('v1.2.3'), 'site-v1.2.3.tar.gz');
    expect(ReleaseApp.blog.archiveName('blog-v1.2.3'), 'blog-v1.2.3.tar.gz');
  });

  test('changelogSection returns the body of that version only', () {
    expect(changelogSection(_changelog, '1.2.3'), '- shipped.\n- also.');
    expect(changelogSection(_changelog, '1.2.2'), '- old.');
    expect(changelogSection(_changelog, '9.9.9'), isNull);
    expect(changelogSection(_changelog, '1.2'), isNull);
  });

  test('validateRelease refuses a mismatch or a missing section', () {
    const pubspec = 'name: x\nversion: 1.2.3\n';
    expect(
      validateRelease(tag: 'v1.2.3', pubspec: pubspec, changelog: _changelog),
      contains('shipped'),
    );
    expect(
      () => validateRelease(
        tag: 'v1.2.4',
        pubspec: pubspec,
        changelog: _changelog,
      ),
      throwsA(
        isA<FormatException>().having((e) => e.message, 'm', contains('match')),
      ),
    );
    expect(
      () => validateRelease(
        tag: 'v1.2.3',
        pubspec: pubspec,
        changelog: '## Unreleased\n- x\n',
      ),
      throwsA(
        isA<FormatException>().having(
          (e) => e.message,
          'm',
          contains('CHANGELOG'),
        ),
      ),
    );
  });

  test('validateRelease holds the same refusals for a blog tag', () {
    const pubspec = 'name: blog\nversion: 1.2.3\n';
    expect(
      validateRelease(
        tag: 'blog-v1.2.3',
        pubspec: pubspec,
        changelog: _changelog,
      ),
      contains('shipped'),
    );
    expect(
      () => validateRelease(
        tag: 'blog-v1.2.4',
        pubspec: pubspec,
        changelog: _changelog,
      ),
      throwsA(
        isA<FormatException>().having((e) => e.message, 'm', contains('match')),
      ),
    );
    expect(
      () => validateRelease(
        tag: 'blog-v1.2.3',
        pubspec: pubspec,
        changelog: '## Unreleased\n- x\n',
      ),
      throwsA(
        isA<FormatException>().having(
          (e) => e.message,
          'm',
          contains('CHANGELOG'),
        ),
      ),
    );
    expect(
      () => validateRelease(
        tag: 'blog-v1.2',
        pubspec: pubspec,
        changelog: _changelog,
      ),
      throwsFormatException,
    );
  });

  group('archive', () {
    late Directory dir;
    setUp(() {
      dir = Directory.systemTemp.createTempSync('rel');
      File('${dir.path}/b.txt').writeAsStringSync('b');
      Directory('${dir.path}/de').createSync();
      File('${dir.path}/de/index.html').writeAsStringSync('hallo');
      File('${dir.path}/index.html').writeAsStringSync('hi');
    });
    tearDown(() => dir.deleteSync(recursive: true));

    test('is byte-identical across builds and mtime-dependent', () {
      final a = gzipDeterministic(buildTar(dir, mtime: 1000));
      File('${dir.path}/b.txt').setLastModifiedSync(DateTime(2001));
      final b = gzipDeterministic(buildTar(dir, mtime: 1000));
      final c = gzipDeterministic(buildTar(dir, mtime: 2000));
      expect(b, a);
      expect(c, isNot(a));
    });

    test('round-trips through the system tar/gzip with sorted entries', () {
      final file = File('${dir.parent.path}/rel_${dir.hashCode}.tar.gz')
        ..writeAsBytesSync(gzipDeterministic(buildTar(dir, mtime: 1000)));
      addTearDown(file.deleteSync);
      final listing = Process.runSync('tar', ['-tzf', file.path]);
      expect(listing.exitCode, 0, reason: '${listing.stderr}');
      expect((listing.stdout as String).trim().split('\n'), [
        'b.txt',
        'de/',
        'de/index.html',
        'index.html',
      ]);
      expect(Process.runSync('gzip', ['-t', file.path]).exitCode, 0);
    }, skip: Platform.isWindows);

    test('skipTopLevel leaves the build leftovers out, nothing else', () {
      Directory('${dir.path}/.dart_tool/x').createSync(recursive: true);
      File('${dir.path}/.dart_tool/x/a').writeAsStringSync('a');
      Directory('${dir.path}/packages').createSync();
      File('${dir.path}/.build.manifest').writeAsStringSync('m');
      Directory('${dir.path}/de/packages').createSync();
      final skipped = buildTar(dir, mtime: 1, skipTopLevel: buildLeftovers);
      final listing = _tarList(gzipDeterministic(skipped), dir.parent);
      expect(listing, [
        'b.txt',
        'de/',
        'de/index.html',
        'de/packages/',
        'index.html',
      ]);
      // Without the filter the same tree carries them.
      expect(
        _tarList(gzipDeterministic(buildTar(dir, mtime: 1)), dir.parent),
        contains('.build.manifest'),
      );
    }, skip: Platform.isWindows);

    test('checksumLine matches the shasum format', () {
      expect(
        checksumLine([0x61], 'a.tar.gz'),
        'ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb'
        '  a.tar.gz\n',
      );
    });
  });

  group('package_release.dart for the blog', () {
    late Directory app;
    setUp(() {
      app = Directory.systemTemp.createTempSync('blogapp');
      File('${app.path}/pubspec.yaml')
          .writeAsStringSync('name: blog\nversion: 1.2.3\n');
      File('${app.path}/CHANGELOG.md').writeAsStringSync(_changelog);
      final site = Directory('${app.path}/build/jaspr')
        ..createSync(recursive: true);
      for (final f in [
        'index.html',
        'feed.xml',
        'sitemap.xml',
        'robots.txt',
        'en/index.html',
      ]) {
        File('${site.path}/$f')
          ..createSync(recursive: true)
          ..writeAsStringSync(f);
      }
      for (final hidden in ['.dart_tool/a', 'packages/b', '.build.manifest']) {
        File('${site.path}/$hidden')
          ..createSync(recursive: true)
          ..writeAsStringSync('x');
      }
    });
    tearDown(() => app.deleteSync(recursive: true));

    ProcessResult run(String tag, {String mtime = '0'}) =>
        Process.runSync(Platform.resolvedExecutable, [
          'run',
          'tool/package_release.dart',
          '--tag',
          tag,
          '--app',
          app.path,
          '--mtime',
          mtime,
        ]);

    test('writes blog-vX.Y.Z.tar.gz with the site files at the top level', () {
      final r = run('blog-v1.2.3');
      expect(r.exitCode, 0, reason: '${r.stderr}');
      final archive = File('${app.path}/dist/blog-v1.2.3.tar.gz');
      expect(archive.existsSync(), isTrue);
      expect(
        Directory('${app.path}/dist')
            .listSync()
            .map((e) => e.uri.pathSegments.last)
            .toList()
          ..sort(),
        ['blog-v1.2.3.tar.gz', 'blog-v1.2.3.tar.gz.sha256', 'release-notes.md'],
      );
      expect(_tarList(archive.readAsBytesSync(), app.parent), [
        'en/',
        'en/index.html',
        'feed.xml',
        'index.html',
        'robots.txt',
        'sitemap.xml',
      ]);
      expect(
        File('${app.path}/dist/blog-v1.2.3.tar.gz.sha256').readAsStringSync(),
        checksumLine(archive.readAsBytesSync(), 'blog-v1.2.3.tar.gz'),
      );
    }, skip: Platform.isWindows);

    test('the same input gives the same sha256', () {
      expect(run('blog-v1.2.3').exitCode, 0);
      final first = File('${app.path}/dist/blog-v1.2.3.tar.gz.sha256')
          .readAsStringSync();
      Directory('${app.path}/dist').deleteSync(recursive: true);
      File('${app.path}/build/jaspr/index.html')
          .setLastModifiedSync(DateTime(2005));
      expect(run('blog-v1.2.3').exitCode, 0);
      expect(
        File('${app.path}/dist/blog-v1.2.3.tar.gz.sha256').readAsStringSync(),
        first,
      );
    });

    test('refuses a version mismatch and writes nothing', () {
      final mismatch = run('blog-v9.9.9');
      expect(mismatch.exitCode, 1);
      expect(mismatch.stderr, contains('does not match'));
      expect(Directory('${app.path}/dist').existsSync(), isFalse);
      final missing = run('blog-v1.2.2'); // pubspec says 1.2.3
      expect(missing.exitCode, 1);
    });

    test('a site tag yields the site archive name only', () {
      expect(run('v1.2.3').exitCode, 0);
      final names = Directory('${app.path}/dist')
          .listSync()
          .map((e) => e.uri.pathSegments.last);
      expect(names, contains('site-v1.2.3.tar.gz'));
      expect(names, isNot(contains('blog-v1.2.3.tar.gz')));
    });
  });
}

List<String> _tarList(List<int> gz, Directory scratch) {
  final file = File('${scratch.path}/tl_${gz.hashCode}.tar.gz')
    ..writeAsBytesSync(gz);
  try {
    final r = Process.runSync('tar', ['-tzf', file.path]);
    expect(r.exitCode, 0, reason: '${r.stderr}');
    return (r.stdout as String).trim().split('\n');
  } finally {
    file.deleteSync();
  }
}
