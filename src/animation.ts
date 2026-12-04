import type { ResolvedItem, ResolvedSettings } from './settings.ts';
import { effectiveOn } from './settings.ts';

export type AnimationOrder = 'sequential' | 'all';

export interface AnimationSettings {
  /** The user has confirmed speeds above {@link SAFE_SPEED}. */
  allowFast: boolean;
  on: boolean;
  order: AnimationOrder;
  /** Changes per second, as the user set it. See {@link effectiveSpeed}. */
  speed: number;
}

const DEFAULT_SPEED = 1;
export const MIN_SPEED = 0.01;
/**
 * The most changes per second without the user's confirmation. WCAG 2.3.1 allows three
 * flashes per second, and a flash is a pair of opposing changes, so this is on the
 * careful side.
 */
export const SAFE_SPEED = 3;
/**
 * The most changes per second at all. It keeps the animation out of the range that is
 * most likely to trigger photosensitive seizures (about 15 to 25 flashes per second).
 */
export const MAX_SPEED = 10;

export const DEFAULT_ANIMATION: AnimationSettings = {
  allowFast: false,
  on: false,
  order: 'sequential',
  speed: DEFAULT_SPEED,
};

/**
 * Plain decimal notation, with "." or "," as the decimal separator: no sign, exponent or
 * 0x, 0b and 0o prefixes, which `Number` would also read.
 */
const DECIMAL = /^\s*(?:\d+(?:[.,]\d*)?|[.,]\d+)\s*$/;

/**
 * Reads a speed field, in plain decimal notation ({@link DECIMAL}). Anything else, or a
 * speed outside {@link MIN_SPEED} to {@link MAX_SPEED}, is undefined.
 */
export function parseSpeed(text: string): number | undefined {
  if (!DECIMAL.test(text)) {
    return undefined;
  }
  const speed = Number(text.replace(',', '.'));
  return speed >= MIN_SPEED && speed <= MAX_SPEED ? speed : undefined;
}

/**
 * The speed the animation really runs at. Above {@link SAFE_SPEED} it needs the user's
 * confirmation, and it is never available when the system asks for reduced motion.
 */
export function effectiveSpeed(
  settings: Pick<AnimationSettings, 'speed' | 'allowFast'>,
  reducedMotion: boolean,
): number {
  const limit = settings.allowFast && !reducedMotion ? MAX_SPEED : SAFE_SPEED;
  return Math.min(Math.max(settings.speed, MIN_SPEED), limit);
}

/** Milliseconds between two changes, for a speed from {@link effectiveSpeed}. */
export const intervalFor = (speed: number): number => 1000 / speed;

export function sanitizeAnimation(input: unknown): AnimationSettings {
  const out = { ...DEFAULT_ANIMATION };
  if (typeof input !== 'object' || input === null) {
    return out;
  }
  const raw = input as Record<string, unknown>;
  if (raw['on'] === true) {
    out.on = true;
  }
  if (
    typeof raw['speed'] === 'number' &&
    Number.isFinite(raw['speed']) &&
    raw['speed'] > 0
  ) {
    out.speed = Math.min(Math.max(raw['speed'], MIN_SPEED), MAX_SPEED);
  }
  if (raw['order'] === 'all') {
    out.order = 'all';
  }
  if (raw['allowFast'] === true) {
    out.allowFast = true;
  }
  return out;
}

/** An item that is on. */
interface OnItem {
  /** `p:<property>` or `v:<variable>`: the key in the animation state. */
  id: string;
  item: ResolvedItem;
  kind: 'properties' | 'variables';
  name: string;
}

/** Items that are on, in order: built-in properties, then custom variables. */
export function itemsOf(resolved: ResolvedSettings): OnItem[] {
  return (['properties', 'variables'] as const).flatMap((kind) =>
    Object.entries(resolved[kind])
      .filter(([, item]) => effectiveOn(item))
      .map(([name, item]) => ({ id: `${kind[0]}:${name}`, item, kind, name })),
  );
}

export interface AnimationState {
  /** Position among the animatable items, for sequential order. */
  cursor: number;
  /** Index into each item's `values`. */
  indices: Record<string, number>;
}

/** Every item at its active value. */
export function initialState(resolved: ResolvedSettings): AnimationState {
  const indices: Record<string, number> = {};
  for (const { id, item } of itemsOf(resolved)) {
    indices[id] = Math.max(0, item.values.indexOf(item.active));
  }
  return { cursor: 0, indices };
}

/** Items that the animation can change: on, with more than one value. */
const movableItems = (resolved: ResolvedSettings): OnItem[] =>
  itemsOf(resolved).filter(({ item }) => item.values.length > 1);

/** Whether the animation would change anything. */
export const canAnimate = (resolved: ResolvedSettings): boolean =>
  movableItems(resolved).length > 0;

/** One step. Items with a single value are skipped; values wrap around. */
export function step(
  state: AnimationState,
  resolved: ResolvedSettings,
  order: AnimationOrder,
): AnimationState {
  const movable = movableItems(resolved);
  if (movable.length === 0) {
    return state;
  }
  const indices = { ...state.indices };
  const advance = ({ id, item }: OnItem) => {
    indices[id] = ((indices[id] ?? 0) + 1) % item.values.length;
  };
  if (order === 'all') {
    for (const entry of movable) {
      advance(entry);
    }
    return { cursor: 0, indices };
  }
  const entry = movable[state.cursor % movable.length];
  if (entry) {
    advance(entry);
  }
  return { cursor: (state.cursor + 1) % movable.length, indices };
}

/** The value an item has in a state; without a state, its active value. */
export function valueAt(
  id: string,
  item: ResolvedItem,
  state: AnimationState | undefined,
): string | null {
  if (!state) {
    return item.active;
  }
  const index = state.indices[id];
  // Page value is null, so don't use `??` here.
  return index === undefined || index >= item.values.length
    ? item.active
    : (item.values[index] as string | null);
}
