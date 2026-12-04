import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUILTIN_PROPERTIES } from '../src/builtins.ts';
import { MAX_VALUE_LENGTH } from '../src/css-value.ts';
import type { ResolvedItem } from '../src/settings.ts';
import {
  editValues,
  encode,
  isActive,
  MAX_NAME_LENGTH,
  MAX_VALUES,
  MAX_VARIABLES,
  resolve,
  sanitize,
  withItem,
  withoutVariable,
  withValues,
} from '../src/settings.ts';

const none = resolve({}, {});

test('defaults: master on, everything else off, every value and Page value selected', () => {
  assert.equal(none.enabled, true);
  assert.equal(none.formControls, false);
  assert.equal(isActive(none), false);
  assert.equal(Object.keys(none.properties).length, BUILTIN_PROPERTIES.length);
  assert.deepEqual(none.properties['color']?.values, [
    'magenta',
    'lime',
    'cyan',
    'orange',
    null,
  ]);
  assert.equal(none.properties['color']?.active, 'magenta');
  assert.equal(none.properties['color']?.on, false);
});

test('turning on one property is enough', () => {
  const resolved = resolve({}, { properties: { color: { on: true } } });
  assert.equal(isActive(resolved), true);
  assert.equal(
    isActive(resolve({}, { enabled: false, properties: { color: { on: true } } })),
    false,
  );
});

test('precedence: defaults, then the user, per field', () => {
  const defaults = {
    properties: { color: { active: 'cyan', on: true, values: ['lime', 'cyan'] } },
  };
  const user = { properties: { color: { on: false } } };
  const resolved = resolve(defaults, user).properties['color'];
  assert.deepEqual(resolved, {
    active: 'cyan',
    defaultValues: [],
    fromDefaults: false,
    on: false,
    values: ['lime', 'cyan'],
  });
});

test('values are replaced as a whole, deduplicated; active falls back to the first', () => {
  const resolved = resolve(
    { properties: { color: { active: 'lime' } } },
    { properties: { color: { values: ['cyan', 'cyan', null] } } },
  ).properties['color'];
  assert.deepEqual(resolved?.values, ['cyan', null]);
  assert.equal(resolved?.active, 'cyan');
});

test('an item with no values counts as off', () => {
  const resolved = resolve({}, { variables: { x: { on: true, values: [] } } });
  assert.equal(isActive(resolved), false);
});

test('form controls count as an item', () => {
  assert.equal(isActive(resolve({}, { formControls: true })), true);
});

test('variables: fromDefaults and merging per key', () => {
  const resolved = resolve(
    { variables: { 'brand-color': { on: false, values: ['#ff0'] } } },
    { variables: { 'brand-color': { on: true }, mine: { on: true, values: ['1'] } } },
  );
  assert.equal(resolved.variables['brand-color']?.fromDefaults, true);
  assert.equal(resolved.variables['brand-color']?.on, true);
  assert.equal(resolved.variables['mine']?.fromDefaults, false);
});

test('sanitize drops what is invalid and warns', () => {
  const warnings: string[] = [];
  const out = sanitize(
    {
      enabled: 'yes',
      properties: {
        bogus: { on: true },
        color: { active: 'nope', on: true, values: ['magenta', 'nope', 5, null] },
      },
      unknown: 1,
      variables: { 'bad name': { on: true }, ok: { extra: 1, values: ['red', ''] } },
    },
    { warn: (m) => warnings.push(m) },
  );
  assert.deepEqual(out, {
    properties: { color: { on: true, values: ['magenta', null] } },
    variables: { ok: { values: ['red'] } },
  });
  assert.deepEqual(warnings, [
    'settings.unknown is not a known field and was ignored.',
    'settings.enabled is not a boolean and was ignored.',
    'settings.properties.bogus is not a known property and was ignored.',
    'settings.properties.color has the unknown value "nope", dropped.',
    'settings.properties.color.values has an invalid entry, dropped.',
    'settings.properties.color has the unknown value "5", dropped.',
    'settings.properties.color.values has an invalid entry, dropped.',
    'settings.properties.color has the unknown value "nope", dropped.',
    'settings.properties.color.active is invalid and was ignored.',
    'settings.variables.bad name has an invalid name and was ignored.',
    'settings.variables.ok.extra is not a known field and was ignored.',
    'settings.variables.ok has an invalid value, dropped.',
    'settings.variables.ok.values has an invalid entry, dropped.',
  ]);
});

test('sanitize accepts anything without throwing', () => {
  for (const input of [
    undefined,
    null,
    5,
    'x',
    [],
    { properties: 3 },
    { variables: [] },
  ]) {
    assert.doesNotThrow(() => sanitize(input));
  }
});

test('encode and sanitize(global) round-trip free text', () => {
  const sparse = {
    enabled: false,
    properties: { color: { active: null, on: true, values: ['magenta', null] } },
    variables: {
      _x: { on: true },
      'brand-color': {
        active: '007',
        on: true,
        values: ['#ff0', '007', '1.50', '-5em', 'é', '_'],
      },
    },
  };
  const encoded = encode(sparse);
  // Names are escaped like values: "_" becomes "_5f".
  assert.deepEqual(Object.keys(encoded.variables ?? {}), ['_5fx', 'brand-color']);
  assert.deepEqual(encoded.variables?.['brand-color']?.values, [
    '_23ff0',
    '_3007',
    '_31_2e50',
    '_2d5em',
    '_c3_a9',
    '_5f',
  ]);
  assert.deepEqual(sanitize(encoded, { source: 'global' }), sparse);
});

test('names that start with a digit or are not ASCII round-trip through the global', () => {
  const nonAscii = '名前';
  const sparse = {
    variables: { '-x': { on: true }, '1st': { on: true }, [nonAscii]: { on: true } },
  };
  assert.deepEqual(sanitize(encode(sparse), { source: 'global' }), sparse);
});

test('a number that arrives for free text becomes a string again', () => {
  const out = sanitize({ variables: { x: { values: [7, 1.5] } } }, { source: 'global' });
  assert.deepEqual(out.variables?.['x']?.values, ['7', '1.5']);
});

test('values from a link are trimmed, as typed values are', () => {
  // Otherwise the field shows "red " and leaving it untouched rewrites the link.
  const stored = encode({
    variables: { x: { active: ' red ', values: [' red ', 'blue'] } },
  });
  const out = sanitize(stored, { source: 'global' });
  assert.deepEqual(out.variables?.['x'], { active: 'red', values: ['red', 'blue'] });
});

test('sparse changes', () => {
  const a = withItem({}, 'properties', 'color', { on: true });
  const b = withItem(a, 'properties', 'color', { active: 'lime', values: ['lime'] });
  assert.deepEqual(b, {
    properties: { color: { active: 'lime', on: true, values: ['lime'] } },
  });
  const c = withItem({}, 'variables', 'x', { on: true });
  assert.deepEqual(withoutVariable(c, 'x'), { variables: {} });
  assert.equal(withoutVariable(c, 'missing'), c);
});

test('variables named like Object.prototype members work like any other', () => {
  for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    const added = withItem({}, 'variables', name, { on: true, values: ['red'] });
    // Through the stored form and back, as the manager and the preview do.
    const stored = JSON.parse(JSON.stringify(encode(added)));
    const read = sanitize(stored, { source: 'global' });
    const resolved = resolve({}, read);
    assert.deepEqual(Object.keys(resolved.variables), [name], name);
    assert.deepEqual(resolved.variables[name], {
      active: 'red',
      defaultValues: [],
      fromDefaults: false,
      on: true,
      values: ['red'],
    });
    assert.equal(isActive(resolved), true, name);
    assert.deepEqual(Object.keys(withoutVariable(read, name).variables ?? {}), [], name);
  }
  // A name that is nowhere is not found on the prototype either.
  assert.deepEqual(Object.keys(resolve({}, {}).variables), []);
  const fromDefaults = resolve({ variables: { toString: { values: ['a'] } } }, {});
  assert.equal(fromDefaults.variables['toString']?.fromDefaults, true);
});

test('values from the global that are unbalanced or load a file are dropped', () => {
  const warnings: string[] = [];
  const stored = encode({
    variables: {
      bg: { on: true, values: ['url(//evil.example/x)', 'red', 'a;b', 'url(a.png)'] },
    },
  });
  const read = sanitize(stored, { source: 'global', warn: (m) => warnings.push(m) });
  assert.deepEqual(read.variables?.['bg']?.values, ['red']);
  assert.equal(warnings.filter((m) => m.includes('not allowed')).length, 3);
  // The project's own defaults are not checked this way.
  const defaults = sanitize({ variables: { bg: { values: ['url(//cdn.example/x)'] } } });
  assert.deepEqual(defaults.variables?.['bg']?.values, ['url(//cdn.example/x)']);
});

test('the global keeps values that come from the defaults of the same variable', () => {
  // Plain text, as in parameters: the project's own values.
  const defaults = sanitize({
    variables: {
      bg: { active: 'url(/a.png)', values: ['url(/a.png)', 'red'] },
      other: { values: ['url(/b.png)'] },
    },
  });
  const warnings: string[] = [];
  const stored = encode({
    variables: {
      bg: {
        active: 'url(/a.png)',
        values: ['url(/a.png)', 'red', 'blue', 'url(/b.png)'],
      },
    },
  });
  const read = sanitize(stored, {
    defaults,
    source: 'global',
    warn: (m) => warnings.push(m),
  });
  // Another variable's default value is still refused.
  assert.deepEqual(read.variables?.['bg'], {
    active: 'url(/a.png)',
    values: ['url(/a.png)', 'red', 'blue'],
  });
  assert.equal(
    warnings.filter((m) => m.includes('not allowed')).length,
    1,
    warnings.join('\n'),
  );
});

test('values from the defaults do not count towards MAX_VALUES', () => {
  const many = Array.from({ length: MAX_VALUES + 5 }, (_, i) => `d${i}`);
  const defaults = sanitize({ variables: { v: { values: many } } });
  const own = Array.from({ length: MAX_VALUES }, (_, i) => `x${i}`);
  const stored = encode({ variables: { v: { values: [...many, ...own, 'one-more'] } } });
  const read = sanitize(stored, { defaults, source: 'global' });
  assert.deepEqual(read.variables?.['v']?.values, [...many, ...own]);
});

test('built-in properties are sorted by name', () => {
  const names = BUILTIN_PROPERTIES.map((p) => p.name);
  assert.deepEqual(names, names.toSorted());
});

test('a link carries at most MAX_VARIABLES variables and MAX_VALUES values each', () => {
  const warnings: string[] = [];
  const many = Object.fromEntries(
    Array.from({ length: MAX_VARIABLES + 10 }, (_, i) => [`v${i}`, { on: true }]),
  );
  const values = Array.from({ length: MAX_VALUES + 10 }, (_, i) => `x${i}`);
  const stored = encode({ variables: { ...many, v0: { values } } });
  const out = sanitize(stored, { source: 'global', warn: (m) => warnings.push(m) });
  assert.equal(Object.keys(out.variables ?? {}).length, MAX_VARIABLES);
  assert.deepEqual(out.variables?.['v0']?.values, values.slice(0, MAX_VALUES));
  assert.equal(warnings.length, 2, warnings.join('\n'));
});

test('the Page value does not count towards MAX_VALUES', () => {
  const values = Array.from({ length: MAX_VALUES }, (_, i) => `x${i}`);
  const warnings: string[] = [];
  const out = sanitize(encode({ variables: { v: { values: [...values, null] } } }), {
    source: 'global',
    warn: (m) => warnings.push(m),
  });
  assert.deepEqual(out.variables?.['v']?.values, [...values, null]);
  assert.deepEqual(warnings, []);
});

test('a link cannot set a value that loads a file, has control characters or is too long', () => {
  for (const value of [
    'url(a.png)',
    'image-set("a.png" 1x)',
    'a‮b',
    'x'.repeat(MAX_VALUE_LENGTH + 1),
  ]) {
    const warnings: string[] = [];
    const out = sanitize(encode({ variables: { x: { values: [value] } } }), {
      source: 'global',
      warn: (m) => warnings.push(m),
    });
    assert.deepEqual(out.variables?.['x']?.values, [], value);
    assert.equal(warnings.filter((m) => m.includes('not allowed')).length, 1, value);
  }
  const longName = `a${'b'.repeat(MAX_NAME_LENGTH)}`;
  const out = sanitize(encode({ variables: { [longName]: { on: true } } }), {
    source: 'global',
    warn: () => undefined,
  });
  assert.deepEqual(Object.keys(out.variables ?? {}), []);
});

test('parameter defaults are the project’s own and not limited', () => {
  const many = Object.fromEntries(
    Array.from({ length: MAX_VARIABLES + 1 }, (_, i) => [
      `v${i}`,
      { values: ['url(a.png)'] },
    ]),
  );
  const out = sanitize({ variables: many });
  assert.equal(Object.keys(out.variables ?? {}).length, MAX_VARIABLES + 1);
  assert.deepEqual(out.variables?.['v0']?.values, ['url(a.png)']);
});

test('withValues: Page value last, and the active value kept while it is in the list', () => {
  assert.deepEqual(withValues(['a', 'b'], true, 'b'), {
    active: 'b',
    values: ['a', 'b', null],
  });
  // Page value stays, and stays active, when other values change.
  assert.deepEqual(withValues(['a'], true, null), { active: null, values: ['a', null] });
  // A removed active value gives way to the first one.
  assert.deepEqual(withValues(['b'], false, 'a'), { active: 'b', values: ['b'] });
  assert.deepEqual(withValues(['a'], false, null), { active: 'a', values: ['a'] });
  assert.deepEqual(withValues([], true, 'a'), { active: null, values: [null] });
  assert.deepEqual(withValues([], false, 'a'), { active: null, values: [] });
});

test('editValues: one change, applied to the given (newest) values', () => {
  const item: ResolvedItem = {
    active: 'b',
    defaultValues: [],
    fromDefaults: false,
    on: true,
    values: ['a', 'b', 'c', null],
  };
  // Removing, then toggling another value: both stay removed.
  const first = { ...item, ...editValues(item, { type: 'remove', value: 'a' }) };
  assert.deepEqual(editValues(first, { type: 'toggle', value: 'c' }), {
    active: 'b',
    values: ['b', null],
  });
  assert.deepEqual(editValues(item, { type: 'toggle', value: 'd' }).values, [
    'a',
    'b',
    'c',
    'd',
    null,
  ]);
  assert.deepEqual(editValues(item, { type: 'add', value: 'd' }).values, [
    'a',
    'b',
    'c',
    'd',
    null,
  ]);
  assert.deepEqual(editValues(item, { type: 'add', value: 'a' }).values, item.values);
  // A replaced active value stays active under its new text.
  assert.deepEqual(editValues(item, { next: 'x', type: 'replace', value: 'b' }), {
    active: 'x',
    values: ['a', 'x', 'c', null],
  });
  // Ignored when the value is gone, or the new text is already there.
  assert.deepEqual(
    editValues(item, { next: 'x', type: 'replace', value: 'gone' }).values,
    item.values,
  );
  assert.deepEqual(editValues(item, { next: 'c', type: 'replace', value: 'b' }), {
    active: 'b',
    values: item.values,
  });
  assert.deepEqual(editValues(item, { type: 'page' }).values, ['a', 'b', 'c']);
  assert.deepEqual(editValues({ ...item, values: ['a'] }, { type: 'page' }).values, [
    'a',
    null,
  ]);
  assert.equal(editValues(item, { active: null, type: 'active' }).active, null);
  // An active value that is no longer in the list is ignored.
  assert.equal(editValues(item, { active: 'gone', type: 'active' }).active, 'b');
});

test('editValues: built-in values keep their order', () => {
  const item: ResolvedItem = {
    active: 'cyan',
    defaultValues: [],
    fromDefaults: false,
    on: true,
    values: ['cyan', null],
  };
  const order = ['magenta', 'lime', 'cyan', 'orange'];
  assert.deepEqual(editValues(item, { type: 'toggle', value: 'magenta' }, order), {
    active: 'cyan',
    values: ['magenta', 'cyan', null],
  });
});
