import assert from 'node:assert/strict';
import { test } from 'node:test';
import { escapeText, unescapeText } from '../src/escape.ts';

test('escaping matches the documented examples', () => {
  assert.equal(escapeText('#ff0'), '_23ff0');
  assert.equal(escapeText('_'), '_5f');
  assert.equal(escapeText('é'), '_c3_a9');
});

test('the first character is escaped unless it is a letter', () => {
  assert.equal(escapeText('007'), '_30' + '07');
  assert.equal(escapeText('1.50'), '_31_2e50');
  assert.equal(escapeText('-5em'), '_2d5em');
  assert.equal(escapeText('red'), 'red');
});

test('free text round-trips', () => {
  for (const text of [
    '007',
    '1.50',
    '-5em',
    '12px',
    '#ff0',
    '_',
    'é',
    'a b',
    '',
    '"»" "«"',
    'a_b',
    '日本',
    '\uFEFFbom',
    '😀',
    '%41',
    '%',
  ]) {
    const escaped = escapeText(text);
    assert.match(escaped, /^[a-zA-Z0-9 _-]*$/);
    assert.doesNotMatch(escaped, /^[0-9.]/);
    assert.equal(unescapeText(escaped), text);
  }
});

test('malformed escapes are rejected', () => {
  assert.equal(unescapeText('_2'), undefined);
  assert.equal(unescapeText('_zz'), undefined);
  assert.equal(unescapeText('a#b'), undefined);
  for (const bytes of ['_ff', '_c0_af', '_ed_a0_80', '_e6_97', '_f4_90_80_80', '_80']) {
    assert.equal(unescapeText(bytes), undefined, `invalid UTF-8: ${bytes}`);
  }
});
