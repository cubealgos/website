// SPDX-License-Identifier: Apache-2.0

// Test files group many small cases in one `main`; the literals are the
// expected values.
// ignore_for_file: solid_lints/no_magic_number, solid_lints/avoid_non_null_assertion
// ignore_for_file: solid_lints/avoid_late_keyword, solid_lints/number_of_parameters
// ignore_for_file: solid_lints/function_lines_of_code, solid_lints/cyclomatic_complexity

import 'dart:io';

import 'package:blog/src/content/content_exception.dart';
import 'package:blog/src/content/post_library.dart';
import 'package:blog/src/site/blog_locale.dart';
import 'package:blog/src/site_config.dart';
import 'package:path/path.dart' as p;
import 'package:test/test.dart';

import 'support.dart';

PostLibrary library(List<String> sources, [List<BlogLocale>? folders]) =>
    PostLibrary.fromPosts([
      for (final (i, source) in sources.indexed)
        parsePost(source, folder: folders?[i] ?? BlogLocale.en),
    ]);

void main() {
  test('posts are sorted newest first, then by slug', () {
    final lib = library([
      postSource(slug: 'b', date: '2026-01-01'),
      postSource(slug: 'c', date: '2026-03-01'),
      postSource(slug: 'a', date: '2026-03-01'),
    ]);

    expect(lib.postsFor(BlogLocale.en).map((p) => p.slug), ['a', 'c', 'b']);
  });

  test('a duplicate slug and a duplicate translation key fail', () {
    expect(
      () => library([postSource(slug: 'x'), postSource(slug: 'x')]),
      throwsA(
        isA<ContentException>().having(
          (e) => e.problems.single,
          'problem',
          contains('the slug "x" is used by another en post'),
        ),
      ),
    );
    expect(
      () => library([
        postSource(slug: 'x', extra: 'translation: k\n'),
        postSource(slug: 'y', extra: 'translation: k\n'),
      ]),
      throwsA(isA<ContentException>()),
    );
  });

  test('the same slug in two languages is fine', () {
    expect(
      () => library(
        [postSource(slug: 'x'), postSource(slug: 'x', lang: 'de')],
        [BlogLocale.en, BlogLocale.de],
      ),
      returnsNormally,
    );
  });

  test('"next" must name a post of the same language', () {
    expect(
      () => library([postSource(extra: 'next: missing\n')]),
      throwsA(
        isA<ContentException>().having(
          (e) => e.problems.single,
          'problem',
          contains('"next" names "missing"'),
        ),
      ),
    );
    final lib = library([
      postSource(slug: 'a', extra: 'next: b\n'),
      postSource(slug: 'b'),
    ]);

    expect(lib.nextOf(lib.bySlug(BlogLocale.en, 'a')!)?.slug, 'b');
    expect(lib.nextOf(lib.bySlug(BlogLocale.en, 'b')!), isNull);
  });

  test('translations pair by key, across languages only', () {
    final lib = library(
      [
        postSource(slug: 'en-one', extra: 'translation: k\n'),
        postSource(slug: 'de-eins', lang: 'de', extra: 'translation: k\n'),
        postSource(slug: 'alone'),
      ],
      [BlogLocale.en, BlogLocale.de, BlogLocale.en],
    );

    final en = lib.bySlug(BlogLocale.en, 'en-one')!;
    expect(lib.translationsOf(en)[BlogLocale.de]?.slug, 'de-eins');
    expect(lib.translationsOf(lib.bySlug(BlogLocale.en, 'alone')!), isEmpty);
  });

  group('load', () {
    late Directory dir;
    setUp(() => dir = Directory.systemTemp.createTempSync('blog_content_'));
    tearDown(() => dir.deleteSync(recursive: true));

    void write(String lang, String name, String content) {
      File(p.join(dir.path, lang, name))
        ..createSync(recursive: true)
        ..writeAsStringSync(content);
    }

    test('names the file of every invalid post and a missing folder', () {
      write('en', 'bad.md', postSource(body: '> quote\n'));

      expect(
        () => PostLibrary.load(dir.path),
        throwsA(
          isA<ContentException>().having(
            (e) => e.problems.join('\n'),
            'problems',
            allOf(
              contains('en/bad.md:'),
              contains('de'),
              contains('folder is missing'),
            ),
          ),
        ),
      );
    });

    test('a configured ignore field passes through load', () {
      write('en', 'a.md', postSource(extra: 'topic: x\n'));
      write(
        'de',
        'b.md',
        postSource(lang: 'de', slug: 'b', extra: 'topic: y\n'),
      );

      expect(
        () => PostLibrary.load(dir.path),
        throwsA(isA<ContentException>()),
      );
      expect(
        PostLibrary.load(dir.path, ignoredFields: {'topic'}).all,
        hasLength(2),
      );
    });
  });

  test(
    'the six shipped posts load in both languages, as translation pairs',
    () {
      final lib = PostLibrary.load(contentDirectory);

      for (final locale in siteLanguages) {
        expect(lib.postsFor(locale), hasLength(6), reason: locale.code);
      }
      for (final post in lib.all) {
        expect(post.body.headline, isNotNull, reason: post.fileName);
        expect(post.body.sections, isNotEmpty, reason: post.fileName);
        // The post that moved from the website cites no source.
        if (post.translationKey != 'ai-agents') {
          expect(post.sources, isNotEmpty, reason: post.fileName);
        }
        expect(post.date.year, 2026);
        expect(
          lib.translationsOf(post),
          isNotEmpty,
          reason: '${post.fileName} has no translation',
        );
      }
    },
  );
}
