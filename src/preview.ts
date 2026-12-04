import { addons, useEffect } from 'storybook/preview-api';
import type { AnimationSettings, AnimationState } from './animation.ts';
import {
  canAnimate,
  DEFAULT_ANIMATION,
  effectiveSpeed,
  initialState,
  intervalFor,
  sanitizeAnimation,
  step,
} from './animation.ts';
import type { VariablesInfo, VariablesInfoRequest } from './constants.ts';
import {
  ANIMATION_EVENT,
  GLOBAL_KEY,
  PARAM_KEY,
  REDUCED_MOTION,
  REQUEST_ANIMATION_EVENT,
  REQUEST_VARIABLES_INFO_EVENT,
  VARIABLES_INFO_EVENT,
} from './constants.ts';
import type { CascadeDiscoParameters, ResolvedSettings } from './settings.ts';
import { isActive, resolve, sanitize, VARIABLE_NAME } from './settings.ts';
import { applyRules, removeStyleElement, variablesInfo } from './stylesheet.ts';

const warned = new Set<string>();
function warnOnce(message: string): void {
  if (warned.has(message)) {
    return;
  }
  warned.add(message);
  console.warn(`[storybook-addon-cascade-disco] ${message}`);
}

interface DecoratorContext {
  globals: Record<string, unknown>;
  id: string;
  parameters: Record<string, unknown>;
  viewMode: string;
}

/** The settings for a story, and whether the addon changes anything in it. */
function readSettings(context: DecoratorContext) {
  const params = (context.parameters[PARAM_KEY] ?? {}) as CascadeDiscoParameters;
  const disabled = params.disable === true || context.viewMode !== 'story';
  const defaults = sanitize(params.defaults, {
    warn: warnOnce,
    where: `parameters.${PARAM_KEY}.defaults`,
  });
  const user = sanitize(context.globals[GLOBAL_KEY], {
    defaults,
    source: 'global',
    warn: warnOnce,
    where: `globals.${GLOBAL_KEY}`,
  });
  const resolved = resolve(defaults, user);
  const active = !disabled && isActive(resolved);
  // What is applied to which story: the same key means nothing to do.
  const key = JSON.stringify([context.id, active ? resolved : null]);
  return { active, key, resolved };
}

// --- Channel: animation settings in, variable info out ---

let animation: AnimationSettings = DEFAULT_ANIMATION;
let listening = false;

function listen(): void {
  if (listening) {
    return;
  }
  try {
    const channel = addons.getChannel();
    listening = true;
    channel.on(ANIMATION_EVENT, onAnimation);
    channel.on(REQUEST_VARIABLES_INFO_EVENT, answerVariablesInfo);
    // The speed limit depends on the system's reduced motion setting.
    reducedMotionQuery()?.addEventListener('change', onReducedMotion);
    // The manager keeps the animation settings: ask for them, e.g. after a reload.
    channel.emit(REQUEST_ANIMATION_EVENT);
  } catch {
    // No channel (e.g. composed stories in a test).
  }
}

function onAnimation(payload: unknown): void {
  animation = sanitizeAnimation(payload);
  restartAnimation();
}

/** Answers the popover's question about where the variables have a value. */
function answerVariablesInfo(request: unknown): void {
  if (typeof document === 'undefined') {
    return;
  }
  const raw = (request as Partial<VariablesInfoRequest> | undefined)?.names;
  const names = Array.isArray(raw)
    ? raw.filter(
        (name): name is string => typeof name === 'string' && VARIABLE_NAME.test(name),
      )
    : [];
  try {
    const payload: VariablesInfo = variablesInfo(document, names);
    addons.getChannel().emit(VARIABLES_INFO_EVENT, payload);
  } catch (error) {
    warnOnce(`could not read the variables: ${String(error)}`);
  }
}

function reducedMotionQuery(): MediaQueryList | undefined {
  return typeof window === 'undefined' || typeof window.matchMedia !== 'function'
    ? undefined
    : window.matchMedia(REDUCED_MOTION);
}

// --- Applying ---

interface Session {
  doc: Document;
  resolved: ResolvedSettings;
}

let session: Session | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
/** The animation's current values; undefined while the rules are at the active ones. */
let state: AnimationState | undefined;
/** When the rules last changed (`performance.now()`), for the speed limit. */
let lastChange = Number.NEGATIVE_INFINITY;

function stopTimer(): void {
  if (timer !== undefined) {
    clearTimeout(timer);
  }
  timer = undefined;
}

/** Writes the rules: at the active values, or at the animation's current ones. */
function writeRules(
  doc: Document,
  resolved: ResolvedSettings,
  at?: AnimationState,
): boolean {
  try {
    applyRules(doc, resolved, at);
    lastChange = performance.now();
    return true;
  } catch (error) {
    stopTimer();
    warnOnce(`could not apply the settings: ${String(error)}`);
    return false;
  }
}

/** Takes the next step a whole interval after the last change, then the one after. */
function scheduleStep(doc: Document, resolved: ResolvedSettings): void {
  // The manager applies the same limits; they are repeated here because the settings
  // arrive as a message.
  const interval = intervalFor(
    effectiveSpeed(animation, reducedMotionQuery()?.matches === true),
  );
  timer = setTimeout(
    () => {
      timer = undefined;
      const from = state ?? initialState(resolved);
      state = step(from, resolved, animation.order);
      if (state === from || writeRules(doc, resolved, state)) {
        scheduleStep(doc, resolved);
      }
    },
    Math.max(0, lastChange + interval - performance.now()),
  );
}

/**
 * Follows a change of the animation settings (or of the reduced motion setting): stops
 * the animation at the active values, or (re)schedules it. A running animation carries
 * on from its current values, so a new speed or order adds no change of its own.
 * `fromStart` is for new settings of the story: the rules are written at the active
 * values first.
 */
function restartAnimation(fromStart = false): void {
  stopTimer();
  if (!session) {
    return;
  }
  const { doc, resolved } = session;
  if (fromStart || (!animation.on && state !== undefined)) {
    state = undefined;
    writeRules(doc, resolved);
  }
  // No timer when nothing can change (single values only, or only form controls).
  if (animation.on && canAnimate(resolved)) {
    scheduleStep(doc, resolved);
  }
}

const onReducedMotion = (): void => restartAnimation();

/** The key ({@link readSettings}) of the settings that `beforeEach` last applied. */
let applied: string | undefined;
/** The story whose `beforeEach` cleanup is registered and has not run yet. */
let cleanupFor: string | undefined;

/**
 * Storybook runs a decorator's effects only after the story's `play` function has
 * finished (they are triggered by STORY_RENDERED). `beforeEach` runs before the story
 * renders and before `play`, and its cleanup runs when the story is torn down, so the
 * rules are already there while `play` runs. The decorator below then takes over for
 * later changes (globals, animation) and reads the variable info once the story's own
 * DOM and styles exist. The animation timer starts only from the effect and the channel.
 *
 * Storybook runs `beforeEach` again on every render, not only on mount: a change in
 * Controls or in another toolbar global renders the story again without tearing it
 * down. So it writes only settings that are not applied yet (rewriting the same ones
 * would move a running animation back to the start, outside the speed limit), and
 * registers its cleanup once per story, as the cleanups only run at teardown.
 *
 * Both are safe to run without a browser document (e.g. composed stories in a Node
 * test): nothing happens there.
 */
export const beforeEach = (context: DecoratorContext) => {
  if (typeof document === 'undefined') {
    return;
  }
  const doc = document;
  const { resolved, active, key } = readSettings(context);
  if (key !== applied) {
    applied = key;
    if (active) {
      writeRules(doc, resolved);
    } else {
      removeStyleElement(doc);
    }
  }
  if (cleanupFor === context.id) {
    return;
  }
  cleanupFor = context.id;
  return () => {
    applied = undefined;
    cleanupFor = undefined;
    removeStyleElement(doc);
  };
};

export const decorators = [
  (storyFn: () => unknown, context: DecoratorContext) => {
    const { resolved, active, key } = readSettings(context);

    useEffect(() => {
      if (typeof document === 'undefined') {
        return;
      }
      const doc = document;
      listen();
      if (active) {
        // Writes the rules, and starts the animation if it is on.
        session = { doc, resolved };
        restartAnimation(true);
      } else {
        removeStyleElement(doc);
      }
      return () => {
        stopTimer();
        session = undefined;
        state = undefined;
        removeStyleElement(doc);
      };
    }, [key]);

    return storyFn();
  },
];

export const initialGlobals = { [GLOBAL_KEY]: {} };

// Stop the timer and stop listening when the module is replaced during development: the
// new module listens again (checked by `npm run check:hmr`).
(import.meta as { hot?: { dispose(callback: () => void): void } }).hot?.dispose(() => {
  stopTimer();
  reducedMotionQuery()?.removeEventListener('change', onReducedMotion);
  try {
    const channel = addons.getChannel();
    channel.off(ANIMATION_EVENT, onAnimation);
    channel.off(REQUEST_VARIABLES_INFO_EVENT, answerVariablesInfo);
  } catch {
    // No channel.
  }
});
