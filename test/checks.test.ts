import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkName, checkValue } from '../src/checks.ts';
import { isBalanced, loadsFromOtherSite, MAX_VALUE_LENGTH } from '../src/css-value.ts';
import { MAX_NAME_LENGTH } from '../src/settings.ts';

test('names: prefix removed, identifier checked, duplicates flagged', () => {
  assert.deepEqual(checkName('--brand-color'), {
    name: 'brand-color',
    strippedPrefix: true,
  });
  assert.equal(checkName('brand').error, undefined);
  assert.ok(checkName('').error);
  assert.ok(checkName('a b').error);
  assert.ok(checkName('a', ['a']).error);
});

test('names: every name that var() can use as written', () => {
  // Measured in Chromium, Firefox and WebKit (2026-12-03): ASCII letters, digits, "-"
  // and "_" anywhere, and any non-ASCII character, work unescaped in var().
  for (const ok of ['1abc', '9', '-a', '-', '_', 'é', 'ñandú', '名前', '😀', 'a·b']) {
    assert.equal(checkName(ok).error, undefined, ok);
    assert.equal(checkName(`--${ok}`).name, ok);
  }
  // ASCII punctuation and spaces need escapes in CSS; a lone surrogate is not text.
  for (const bad of [
    'a b',
    'a.b',
    'a:b',
    'a"b',
    'a\\b',
    'a;b',
    'a(b',
    '\uD800',
    'a\uDC00',
  ]) {
    assert.ok(checkName(bad).error, JSON.stringify(bad));
  }
});

test('values: balanced brackets and quotes, no comments or statement characters', () => {
  for (const ok of ['red', '#ff0', 'calc(1px + (2px))', '"a;b"', "'x'", 'url(a.png)']) {
    assert.equal(isBalanced(ok), true, ok);
  }
  for (const bad of [
    'a/*',
    '*/',
    'a;b',
    '{',
    '}',
    '(a',
    'a)',
    '"a',
    '[a)',
    'a /* b */',
  ]) {
    assert.equal(isBalanced(bad), false, bad);
  }
});

test('checkValue: empty and duplicate', () => {
  assert.ok(checkValue('  '));
  assert.ok(checkValue('a', ['a']));
  assert.equal(checkValue('red'), undefined);
});

test('values that could load from another site are recognised', () => {
  for (const bad of [
    'url(//other.example/x.png)',
    'url("https://other.example/x")',
    'URL(HTTP://other.example)',
    'image-set("//other.example/x" 1x)',
    'url(/\\\\other.example/x)',
    'url(\\2f\\2f other.example/x)',
    'url(/\\9 /other.example/x)',
    'url(https:other.example)',
    '\\75rl(ht\\74ps://other.example)',
  ]) {
    assert.equal(loadsFromOtherSite(bad), true, bad);
    assert.ok(checkValue(bad), bad);
  }
  for (const ok of [
    'red',
    'url(a.png)',
    'url(/img/a.png)',
    'url(data:image/png;base64,AAAA)',
    '1 / 2',
    '"\\201C"',
    'calc(100% / 3)',
  ]) {
    assert.equal(loadsFromOtherSite(ok), false, ok);
  }
});

test('the popover keeps to the same limits as a link', () => {
  assert.ok(checkName('a'.repeat(MAX_NAME_LENGTH + 1)).error);
  assert.equal(checkName('a'.repeat(MAX_NAME_LENGTH)).error, undefined);
  assert.ok(checkValue('url(a.png)'));
  assert.ok(checkValue('a‮b'));
  assert.ok(checkValue('x'.repeat(MAX_VALUE_LENGTH + 1)));
});
