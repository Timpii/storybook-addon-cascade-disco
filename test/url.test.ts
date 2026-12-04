import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildArgsParam } from 'storybook/internal/router';
import { encode, sanitize } from '../src/settings.ts';
import { sample } from './url-sample.ts';

// The reading side (`parseArgsParam`) is not exported; it is checked in a browser, in
// e2e/storybook.test.ts.

test('the encoded global survives Storybook URL encoding on the writing side', () => {
  const param = buildArgsParam({}, { cascadeDisco: encode(sample) });
  assert.ok(param, 'the global was dropped from the URL');
  assert.match(param, /^cascadeDisco\./);
  assert.deepEqual(sanitize(encode(sample), { source: 'global' }), sample);
  // An empty list has no form in the URL, so it is stored as null.
  assert.equal(encode(sample).properties?.['cursor']?.values, null);
  assert.equal(encode(sample).variables?.['unset']?.values, null);
  assert.equal(param.includes(';;'), false, 'something was left out of the URL');
});

test('every stored shape passes the check on its own', () => {
  for (const global of [
    { enabled: true },
    { formControls: false },
    { properties: { color: { values: [null] } } },
    { properties: { color: { active: null } } },
    {
      variables: {
        x: {
          values: [
            encode({ variables: { a: { values: ['007'] } } }).variables?.['a']
              ?.values?.[0],
          ],
        },
      },
    },
  ]) {
    assert.ok(buildArgsParam({}, { cascadeDisco: global }), JSON.stringify(global));
  }
});

test('unescaped free text would be dropped, which is why it is escaped', () => {
  const param = buildArgsParam(
    {},
    { cascadeDisco: { variables: { x: { values: ['12.5px'] } } } },
  );
  assert.equal(param, '');
});
