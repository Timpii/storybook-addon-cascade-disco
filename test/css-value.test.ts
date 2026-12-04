import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  hasControlCharacters,
  isBalanced,
  loadsFile,
  loadsFromOtherSite,
  MAX_VALUE_LENGTH,
  refusal,
  unescapeCss,
} from '../src/css-value.ts';
import { cssCases, encode, otherSite, seeded } from './css-cases.ts';

const BASES = [
  'http://storybook.example/iframe.html',
  'https://storybook.example/iframe.html',
];

test('isBalanced: brackets', () => {
  for (const ok of [
    '',
    'a',
    '()',
    '[]',
    '([])',
    'a(b[c](d))e',
    'calc((1px + 2px) * 3)',
  ]) {
    assert.equal(isBalanced(ok), true, ok);
  }
  for (const bad of ['(', ')', '[', ']', '(]', '[)', '([)]', ')(', 'a(b', 'a)b', '(()']) {
    assert.equal(isBalanced(bad), false, bad);
  }
});

test('isBalanced: quotes', () => {
  for (const ok of [
    '"a"',
    "'a'",
    `"it's"`,
    `'say "hi"'`,
    '"a\\"b"',
    "'a\\'b'",
    '"(" ")"',
    '"[" ")"',
    '"a\\\nb"',
    '"a\\\r\nb"',
    '"a\\\fb"',
    '"\\\\"',
  ]) {
    assert.equal(isBalanced(ok), true, JSON.stringify(ok));
  }
  for (const bad of [
    '"',
    "'",
    '"a',
    '\'a"',
    '"a\\"',
    '"a\nb"',
    '"a\rb"',
    '"a\r\nb"',
    '"a\fb"',
  ]) {
    assert.equal(isBalanced(bad), false, JSON.stringify(bad));
  }
});

test('isBalanced: no comments or statement characters, even in strings', () => {
  for (const bad of ['/*', '*/', 'a /* b */ c', '"/*"', ';', '{', '}', 'a;b', 'a{b}c']) {
    assert.equal(isBalanced(bad), false, bad);
  }
  for (const ok of ['"a;b"', '"{"', "'}'", '1 / 2', '*', '/']) {
    assert.equal(isBalanced(ok), true, ok);
  }
});

test('isBalanced: escapes', () => {
  for (const ok of ['\\(', '\\)', '\\[', '\\;', '\\{', '\\}', '\\"', "\\'", 'a\\(b']) {
    assert.equal(isBalanced(ok), true, ok);
  }
  assert.equal(isBalanced('a\\(b)'), false);
});

test('unescapeCss: hex escapes', () => {
  assert.equal(unescapeCss('\\75'), 'u');
  assert.equal(unescapeCss('\\000075'), 'u');
  assert.equal(unescapeCss('\\0000751'), 'u1');
  assert.equal(unescapeCss('\\75 rl'), 'url');
  assert.equal(unescapeCss('\\75\trl'), 'url');
  assert.equal(unescapeCss('\\75\nrl'), 'url');
  assert.equal(unescapeCss('\\75\r\nrl'), 'url');
  assert.equal(unescapeCss('\\75\rrl'), 'url');
  assert.equal(unescapeCss('\\75\frl'), 'url');
  assert.equal(unescapeCss('\\75  rl'), 'u rl');
  assert.equal(unescapeCss('\\2F\\2f'), '//');
  assert.equal(unescapeCss('\\1F600'), '😀');
});

test('unescapeCss: values CSS reads as U+FFFD', () => {
  for (const text of [
    '\\0',
    '\\000000',
    '\\d800',
    '\\DFFF',
    '\\110000',
    '\\FFFFFF',
    '\0',
  ]) {
    assert.equal(unescapeCss(text), '\uFFFD', text);
  }
  // Escaped surrogates do not pair up.
  assert.equal(unescapeCss('\\d83d\\de00'), '\uFFFD\uFFFD');
});

test('unescapeCss: other escapes and line continuations', () => {
  assert.equal(unescapeCss('\\/'), '/');
  assert.equal(unescapeCss('\\\\'), '\\');
  assert.equal(unescapeCss('\\g'), 'g');
  assert.equal(unescapeCss('\\ '), ' ');
  assert.equal(unescapeCss('\\\t'), '\t');
  assert.equal(unescapeCss('\\é'), 'é');
  for (const lineBreak of ['\n', '\r\n', '\r', '\f']) {
    assert.equal(
      unescapeCss(`h\\${lineBreak}ttps:`),
      'https:',
      JSON.stringify(lineBreak),
    );
  }
  assert.equal(unescapeCss('a\\'), 'a\\');
});

test('loadsFromOtherSite: known attempts are refused', () => {
  for (const bad of [
    'url(//other.example/x.png)',
    'url("https://other.example/x")',
    'URL(HTTP://other.example)',
    'image-set("//other.example/x" 1x)',
    'url(/\\\\other.example/x)',
    'url(\\2f\\2f other.example/x)',
    'url(\\00002f\\00002fx)',
    'url(/\\9 /other.example/x)',
    'url(/\t/other.example)',
    'url(/\r\n/other.example)',
    'url(https:other.example)',
    'url(http:other.example)',
    'url(wss:other.example)',
    'url(ftp:other.example)',
    'url(file:///x)',
    'url(blob:https://other.example/x)',
    'url( https:other.example)',
    'url(\u0001https:other.example)',
    'url(https\\3a other.example)',
    'url(http\\:other.example)',
    'url(\\68ttps:other.example)',
    'url(\\68 ttps:other.example)',
    'url(ht\\9tps:other.example)',
    '\\75rl(ht\\74ps://other.example)',
    // A line continuation inside a string: CSS reads "https:other.example".
    'url("h\\\nttps:other.example/x.png")',
    'url("h\\\r\nttps:other.example")',
    'url("h\\\rttps:other.example")',
    'url("h\\\fttps:other.example")',
    'url("/\\\n/other.example")',
    // Strict: also in a plain string, and "//" anywhere.
    '"https:"',
    '"a//b"',
  ]) {
    assert.equal(loadsFromOtherSite(bad), true, JSON.stringify(bad));
  }
});

test('loadsFromOtherSite: harmless values pass', () => {
  for (const ok of [
    'red',
    '#ff0',
    'url(a.png)',
    'url(/img/a.png)',
    'url("img/a.png")',
    'url(data:image/png;base64,AAAA)',
    'url(%2F%2Fx)',
    'url(/%2f%2fx)',
    'url(/ /x)',
    '1 / 2',
    'calc(100% / 3)',
    '"\\201C"',
    '"»" "«" "›" "‹"',
    'xhttps:',
    'url(xhttp:other.example)',
    'url(http+x:other.example)',
  ]) {
    assert.equal(loadsFromOtherSite(ok), false, JSON.stringify(ok));
  }
});

test('the case generator writes what it says CSS reads', () => {
  const random = seeded(1);
  for (const text of ['url', 'a b', '\t\n\r\f', '"\'()', '\\', '0a', 'é😀', '\u0001']) {
    for (const context of ['bare', '"', "'"] as const) {
      for (let i = 0; i < 50; i++) {
        const encoded = encode(text, context, random);
        assert.equal(unescapeCss(encoded), text, JSON.stringify(encoded));
      }
    }
  }
});

test('generated: unescapeCss reads values exactly as CSS does', () => {
  for (const { css, decoded } of cssCases(2026, 20_000)) {
    assert.equal(unescapeCss(css), decoded, JSON.stringify(css));
  }
});

test('generated: every value whose address reaches another site is refused', () => {
  let reaching = 0;
  for (const { css, url } of cssCases(1116, 20_000)) {
    for (const base of BASES) {
      if (otherSite(url, base)) {
        reaching++;
        assert.equal(
          loadsFromOtherSite(css),
          true,
          `${JSON.stringify(css)} reaches ${new URL(url, base).href} from ${base}`,
        );
      }
    }
  }
  // The generator must actually produce attacks, not only harmless values.
  assert.ok(reaching > 5_000, `only ${reaching} cases reach another site`);
});

test('loadsFile: functions that load a file, in any spelling', () => {
  for (const bad of [
    'url(a.png)',
    'URL(a.png)',
    'url( "a.png" )',
    '\\75 rl(a.png)',
    'u\\72l(a.png)',
    'src("a.png")',
    'image("a.png")',
    'image-set("a.png" 1x)',
    '-webkit-image-set("a.png" 1x)',
    '-WEBKIT-IMAGE-SET("a.png" 1x)',
    'cross-fade(url(a.png), red)',
    '-webkit-cross-fade(red, blue, 50%)',
    'linear-gradient(red, blue), url(a.png)',
    // Strict: also inside a string.
    '"url(a.png)"',
  ]) {
    assert.equal(loadsFile(bad), true, bad);
    assert.ok(refusal(bad), bad);
  }
  for (const ok of [
    'red',
    'rgb(1 2 3)',
    'calc(1px + 2px)',
    'var(--x)',
    'linear-gradient(red, blue)',
    'myurl(a)',
    'url',
    'url (a.png)',
    '"see the image"',
  ]) {
    assert.equal(loadsFile(ok), false, ok);
    assert.equal(refusal(ok), undefined, ok);
  }
});

test('loadsFile: every generated attack loads a file', () => {
  for (const { css } of cssCases(42, 5_000)) {
    assert.equal(loadsFile(css), true, JSON.stringify(css));
  }
});

test('hasControlCharacters: controls and direction marks, also escaped', () => {
  for (const bad of ['a‮b', 'a\\202e b', '⁦x⁩', 'a‏b', 'a\u0007b', 'a\u0085b', '\\7']) {
    assert.equal(hasControlCharacters(bad), true, JSON.stringify(bad));
    assert.ok(refusal(bad), JSON.stringify(bad));
  }
  for (const ok of [
    'a b',
    'a\tb',
    '"a\\a b"',
    'é',
    '👨‍👩‍👧',
    '"»" "«"',
    'calc(1px\n+ 2px)',
  ]) {
    assert.equal(hasControlCharacters(ok), false, JSON.stringify(ok));
  }
});

test('refusal: length limit', () => {
  assert.equal(refusal('x'.repeat(MAX_VALUE_LENGTH)), undefined);
  assert.ok(refusal('x'.repeat(MAX_VALUE_LENGTH + 1)));
});
