// SPDX-License-Identifier: Apache-2.0

// The two layout rules of the phone header and the home fact sheet's foot
// line, asserted over the stylesheet source (the rendered check is
// `tool/browser_check.dart`).
import 'dart:io';

import 'package:test/test.dart';

/// The declaration block that follows the first occurrence of [selector]
/// inside [css] (everything up to its closing brace).
String _block(String css, String selector) {
  final start = css.indexOf('$selector {');
  expect(start, isNonNegative, reason: 'rule "$selector" exists');
  return css.substring(start, css.indexOf('}', start));
}

void main() {
  final css = File('web/site.css').readAsStringSync();

  test('the foot line never hyphenates: separators and spaces only', () {
    expect(_block(css, '.b-sheet-foot'), contains('hyphens: manual;'));
    // No soft hyphen is written into the foot line's markup either.
    expect(
      File('lib/src/pages/home_page.dart').readAsStringSync(),
      isNot(contains('­')),
    );
  });

  test('the header is one row from 22.5rem and two rows below', () {
    const phone = '@media (max-width: 47.99rem) {';
    const oneRow = '@media (min-width: 22.5rem) and (max-width: 47.99rem) {';
    const narrow = '@media (max-width: 22.49rem) {';
    expect(css, contains(phone));
    expect(css, contains(oneRow));
    final narrowBlock = css.substring(css.indexOf(narrow));
    // The second row (order and full width) exists only below 22.5rem.
    expect(narrowBlock, contains('flex: 0 0 100%;'));
    expect(narrowBlock, contains('order: 3;'));
    final phoneBlock = css.substring(css.indexOf(phone), css.indexOf(narrow));
    expect(phoneBlock, isNot(contains('flex: 0 0 100%;')));
    expect(phoneBlock, isNot(contains('order:')));
    // 0.75 rem gaps leave room for English at 360 px (see the CSS comment).
    expect(phoneBlock, contains('column-gap: var(--spacing-3);'));
  });
}
