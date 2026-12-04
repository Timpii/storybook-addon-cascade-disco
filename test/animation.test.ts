import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canAnimate,
  effectiveSpeed,
  initialState,
  intervalFor,
  MAX_SPEED,
  MIN_SPEED,
  parseSpeed,
  SAFE_SPEED,
  sanitizeAnimation,
  step,
  valueAt,
} from '../src/animation.ts';
import { resolve } from '../src/settings.ts';

const resolved = resolve(
  {},
  {
    properties: {
      color: { active: 'lime', on: true, values: ['magenta', 'lime', 'cyan'] },
      cursor: { on: false },
      // One value, so animation skips it.
      direction: { on: true, values: ['rtl'] },
      'font-weight': { on: true, values: ['thin', null] },
    },
    variables: { x: { on: true, values: ['a', 'b'] } },
  },
);

const item = (kind: 'properties' | 'variables', name: string) => {
  const found = resolved[kind][name];
  if (!found) {
    throw new Error(`missing ${name}`);
  }
  return found;
};

const read = (state: ReturnType<typeof initialState>) => [
  valueAt('p:color', item('properties', 'color'), state),
  valueAt('p:direction', item('properties', 'direction'), state),
  valueAt('p:font-weight', item('properties', 'font-weight'), state),
  valueAt('v:x', item('variables', 'x'), state),
];

test('animation starts at the active values', () => {
  assert.deepEqual(read(initialState(resolved)), ['lime', 'rtl', 'thin', 'a']);
});

test('sequential: one property per step, in list order, single values skipped, wrapping', () => {
  let state = initialState(resolved);
  const seen: unknown[] = [];
  for (let i = 0; i < 5; i++) {
    state = step(state, resolved, 'sequential');
    seen.push(read(state));
  }
  assert.deepEqual(seen, [
    ['cyan', 'rtl', 'thin', 'a'],
    ['cyan', 'rtl', null, 'a'],
    ['cyan', 'rtl', null, 'b'],
    ['magenta', 'rtl', null, 'b'],
    ['magenta', 'rtl', 'thin', 'b'],
  ]);
});

test('all at once: every property moves', () => {
  let state = initialState(resolved);
  state = step(state, resolved, 'all');
  assert.deepEqual(read(state), ['cyan', 'rtl', null, 'b']);
  state = step(state, resolved, 'all');
  assert.deepEqual(read(state), ['magenta', 'rtl', 'thin', 'a']);
});

test('nothing to animate leaves the state alone', () => {
  const only = resolve({}, { properties: { direction: { on: true, values: ['rtl'] } } });
  const state = initialState(only);
  assert.equal(step(state, only, 'sequential'), state);
});

test('animation settings are read defensively', () => {
  assert.deepEqual(sanitizeAnimation(undefined), {
    allowFast: false,
    on: false,
    order: 'sequential',
    speed: 1,
  });
  assert.deepEqual(sanitizeAnimation({ on: true, order: 'all', speed: -1 }), {
    allowFast: false,
    on: true,
    order: 'all',
    speed: 1,
  });
  assert.equal(sanitizeAnimation({ speed: 2.5 }).speed, 2.5);
});

test('the speed field reads plain decimal notation only', () => {
  for (const other of ['1e0', '1E0', '0x5', '0X5', '0b1', '0o7', '+1', '1_0']) {
    assert.equal(parseSpeed(other), undefined, other);
  }
  assert.equal(parseSpeed('02'), 2);
});

test('the speed field takes numbers within the limits only', () => {
  assert.equal(parseSpeed('1'), 1);
  assert.equal(parseSpeed(' 2,5 '), 2.5);
  assert.equal(parseSpeed('.5'), 0.5);
  assert.equal(parseSpeed('3.'), 3);
  assert.equal(parseSpeed(String(MAX_SPEED)), MAX_SPEED);
  assert.equal(parseSpeed(String(MIN_SPEED)), MIN_SPEED);
  for (const bad of [
    '',
    'x',
    '1e3',
    '1e-9',
    '0x10',
    '-1',
    '0',
    '0.001',
    '11',
    '1.2.3',
    'Infinity',
  ]) {
    assert.equal(parseSpeed(bad), undefined, bad);
  }
});

test('speeds above the safe one need confirmation and no reduced motion', () => {
  assert.equal(effectiveSpeed({ allowFast: false, speed: 2 }, false), 2);
  assert.equal(effectiveSpeed({ allowFast: false, speed: 8 }, false), SAFE_SPEED);
  assert.equal(effectiveSpeed({ allowFast: true, speed: 8 }, false), 8);
  assert.equal(effectiveSpeed({ allowFast: true, speed: 8 }, true), SAFE_SPEED);
  assert.equal(effectiveSpeed({ allowFast: true, speed: 1000 }, false), MAX_SPEED);
  assert.equal(effectiveSpeed({ allowFast: false, speed: 1e-9 }, false), MIN_SPEED);
});

test('settings from a message are clamped, and the interval stays in range', () => {
  assert.equal(sanitizeAnimation({ speed: 1e-9 }).speed, MIN_SPEED);
  assert.equal(sanitizeAnimation({ speed: 1e9 }).speed, MAX_SPEED);
  assert.equal(sanitizeAnimation({ speed: 5 }).allowFast, false);
  assert.equal(sanitizeAnimation({ allowFast: true }).allowFast, true);
  assert.equal(sanitizeAnimation({ allowFast: 'yes' }).allowFast, false);
  assert.equal(intervalFor(MAX_SPEED), 1000 / MAX_SPEED);
  // Even a speed of 0 gives an interval far below the 2^31 ms where browsers fall back
  // to no delay at all, as effectiveSpeed keeps it in range.
  assert.ok(intervalFor(effectiveSpeed({ allowFast: true, speed: 0 }, false)) < 2 ** 31);
});

test('canAnimate: only with an item that is on and has more than one value', () => {
  assert.equal(canAnimate(resolved), true);
  assert.equal(canAnimate(resolve({}, {})), false);
  assert.equal(canAnimate(resolve({}, { formControls: true })), false);
  assert.equal(
    canAnimate(resolve({}, { properties: { direction: { on: true, values: ['rtl'] } } })),
    false,
  );
  assert.equal(
    canAnimate(
      resolve({}, { properties: { direction: { on: false, values: ['rtl', null] } } }),
    ),
    false,
  );
});
