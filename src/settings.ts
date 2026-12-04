import { BUILTIN_BY_NAME, BUILTIN_PROPERTIES } from './builtins.ts';
import { refusal } from './css-value.ts';
import { escapeText, unescapeText } from './escape.ts';

/** A list of values: text, or `null` for the Page value. */
export type Values = (string | null)[];

/** One property or variable. `null` in `values` / `active` is the Page value. */
export interface ItemInput {
  active?: string | null;
  on?: boolean;
  /**
   * In the global, an empty list is stored as `null`: Storybook's URL format has no way
   * to write an empty list, so it would be missing after a reload. Both are read as
   * an empty list.
   */
  values?: Values | null;
}

/** The shape of the global (public API) and of `parameters.cascadeDisco.defaults`. */
export interface CascadeDiscoInput {
  enabled?: boolean;
  formControls?: boolean;
  properties?: Record<string, ItemInput>;
  variables?: Record<string, ItemInput>;
}

export interface CascadeDiscoParameters {
  /** Same shape as the global, but variable names and values are plain text. */
  defaults?: CascadeDiscoInput;
  /** Hide the addon and apply nothing for this story. */
  disable?: boolean;
}

export interface ResolvedItem {
  active: string | null;
  /**
   * Variables only: the values the project's defaults give it. The global may hold
   * them although a link could not add them, and they don't count towards
   * {@link MAX_VALUES}.
   */
  defaultValues: readonly string[];
  /** Variables only: the variable comes from the defaults, so it can't be removed. */
  fromDefaults: boolean;
  on: boolean;
  values: Values;
}

export interface ResolvedSettings {
  enabled: boolean;
  formControls: boolean;
  /** Every built-in property, in list order. */
  properties: Record<string, ResolvedItem>;
  /** Plain-text names without `--`, in the order they were first seen. */
  variables: Record<string, ResolvedItem>;
}

/** One property or variable as the addon works with it: an empty list is a list. */
export interface SparseItem {
  active?: string | null;
  on?: boolean;
  values?: Values;
}

/**
 * What the user changed, as the addon works with it: like {@link CascadeDiscoInput}, but
 * with plain text in variable names and values. {@link sanitize} makes it from a global
 * or from parameters, {@link encode} turns it back into a global.
 */
export interface Sparse {
  enabled?: boolean;
  formControls?: boolean;
  properties?: Record<string, SparseItem>;
  variables?: Record<string, SparseItem>;
}

export type Warn = (message: string) => void;

/**
 * A custom property name without its `--`, as `var()` can use it without escapes: ASCII
 * letters, digits, "-" and "_" in any position, and any non-ASCII character (lone
 * surrogates excluded). Chromium, Firefox and WebKit all accept these (2026-12-03).
 */
export const VARIABLE_NAME = /^[A-Za-z0-9_\u0080-\uD7FF\uE000-\u{10FFFF}-]+$/u;

/**
 * Limits on what a link can carry, so that a long one cannot make the story and the
 * popover slow. The popover keeps to them too. Parameter defaults are not limited, and
 * their values don't count when the global holds them too.
 */
export const MAX_VARIABLES = 50;
export const MAX_VALUES = 20;
export const MAX_NAME_LENGTH = 100;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// Variable names come from the user, and `constructor`, `toString` and `__proto__` are
// valid CSS names. So records keyed by them are only read through `own`, and only
// written with `put` or a computed key, which always make an own property.

/** The record's own entry: never something inherited from `Object.prototype`. */
function own<T>(record: Record<string, T> | undefined, name: string): T | undefined {
  return record !== undefined && Object.hasOwn(record, name) ? record[name] : undefined;
}

function put<T>(record: Record<string, T>, name: string, value: T): void {
  Object.defineProperty(record, name, {
    configurable: true,
    enumerable: true,
    value,
    writable: true,
  });
}

/** Turns one entry of `values`, or `active`, into a value; undefined when it is invalid. */
type ReadValue = (text: string, wasNumber: boolean) => string | undefined;

function readValue(raw: unknown, read: ReadValue): string | null | undefined {
  if (raw === null) {
    return null;
  }
  if (typeof raw === 'number') {
    return read(String(raw), true);
  }
  if (typeof raw === 'string') {
    return read(raw, false);
  }
  return undefined;
}

function readBoolean(
  input: Record<string, unknown>,
  field: string,
  warn: Warn,
  where: string,
): boolean | undefined {
  const raw = input[field];
  if (raw === undefined || typeof raw === 'boolean') {
    return raw;
  }
  warn(`${where}.${field} is not a boolean and was ignored.`);
  return undefined;
}

function readValues(
  raw: unknown,
  read: ReadValue,
  warn: Warn,
  where: string,
  { max, uncounted }: Limit,
): Values | undefined {
  // An empty list is stored as null: see `ItemInput.values`.
  if (raw === null) {
    return [];
  }
  if (!Array.isArray(raw)) {
    warn(`${where}.values is not a list and was ignored.`);
    return undefined;
  }
  const values: Values = [];
  // The Page value does not count: it is not a value a link can choose.
  let counted = 0;
  for (const entry of raw) {
    const value = readValue(entry, read);
    if (value === undefined) {
      warn(`${where}.values has an invalid entry, dropped.`);
      continue;
    }
    if (values.includes(value)) {
      continue;
    }
    if (value !== null && !uncounted.includes(value)) {
      if (counted === max) {
        warn(`${where}.values has more than ${max} values; the rest were dropped.`);
        break;
      }
      counted++;
    }
    values.push(value);
  }
  return values;
}

function warnUnknownFields(
  input: Record<string, unknown>,
  known: readonly string[],
  warn: Warn,
  where: string,
): void {
  for (const field of Object.keys(input)) {
    if (!known.includes(field)) {
      warn(`${where}.${field} is not a known field and was ignored.`);
    }
  }
}

/** The most values an item may have, not counting `uncounted` ones. */
interface Limit {
  max: number;
  uncounted: readonly string[];
}

const NO_LIMIT: Limit = { max: Number.POSITIVE_INFINITY, uncounted: [] };

function readItem(
  raw: unknown,
  read: ReadValue,
  warn: Warn,
  where: string,
  limit = NO_LIMIT,
): SparseItem | undefined {
  if (!isObject(raw)) {
    warn(`${where} is not an object and was ignored.`);
    return undefined;
  }
  warnUnknownFields(raw, ['active', 'on', 'values'], warn, where);
  const item: SparseItem = {};
  const on = readBoolean(raw, 'on', warn, where);
  if (on !== undefined) {
    item.on = on;
  }
  if (raw['values'] !== undefined) {
    const values = readValues(raw['values'], read, warn, where, limit);
    if (values) {
      item.values = values;
    }
  }
  if (raw['active'] !== undefined) {
    const active = readValue(raw['active'], read);
    if (active === undefined) {
      warn(`${where}.active is invalid and was ignored.`);
    } else {
      item.active = active;
    }
  }
  return item;
}

/** Built-in properties: only known names, and only the keys of their own values. */
function readProperties(
  raw: Record<string, unknown>,
  warn: Warn,
  where: string,
): Record<string, SparseItem> {
  const properties: Record<string, SparseItem> = {};
  for (const [name, rawItem] of Object.entries(raw)) {
    const builtin = BUILTIN_BY_NAME.get(name);
    if (!builtin) {
      warn(`${where}.${name} is not a known property and was ignored.`);
      continue;
    }
    const read: ReadValue = (key) => {
      if (builtin.values.some((value) => value.key === key)) {
        return key;
      }
      warn(`${where}.${name} has the unknown value "${key}", dropped.`);
      return undefined;
    };
    const item = readItem(rawItem, read, warn, `${where}.${name}`);
    if (item) {
      properties[name] = item;
    }
  }
  return properties;
}

/** Plain-text values a variable has in the defaults, without the Page value. */
const defaultTexts = (defaults: Sparse | undefined, name: string): string[] =>
  (own(defaults?.variables, name)?.values ?? []).filter(
    (value): value is string => value !== null,
  );

/**
 * Custom variables. In a global, free text is escaped, and the global can come from a
 * link somebody else wrote, so values are checked and limited. Parameters are plain
 * text, written by the project itself. A global may hold a variable's values from the
 * defaults (the user edited that variable, and the whole list is written): those are
 * the project's own, so they are neither checked nor counted.
 */
function readVariables(
  raw: Record<string, unknown>,
  fromGlobal: boolean,
  defaults: Sparse | undefined,
  warn: Warn,
  where: string,
): Record<string, SparseItem> {
  const variables: Record<string, SparseItem> = {};
  const decode = (text: string) => (fromGlobal ? unescapeText(text) : text);
  for (const [rawName, rawItem] of Object.entries(raw)) {
    if (fromGlobal && Object.keys(variables).length === MAX_VARIABLES) {
      warn(`${where} has more than ${MAX_VARIABLES} variables; the rest were ignored.`);
      break;
    }
    const name = decode(rawName);
    const tooLong = fromGlobal && name !== undefined && name.length > MAX_NAME_LENGTH;
    if (name === undefined || tooLong || !VARIABLE_NAME.test(name)) {
      warn(`${where}.${rawName} has an invalid name and was ignored.`);
      continue;
    }
    const trusted = fromGlobal ? defaultTexts(defaults, name) : [];
    const read: ReadValue = (text, wasNumber) => {
      // A number came from an old or hand-edited link and was never escaped. Trimmed
      // like typed values, so that an untouched field matches what is stored.
      const value = (wasNumber ? text : decode(text))?.trim();
      if (value === undefined || value === '') {
        warn(`${where}.${name} has an invalid value, dropped.`);
        return undefined;
      }
      // The global can come from a link somebody else wrote. The parameter defaults
      // are the project's own code.
      const refused = fromGlobal && !trusted.includes(value) ? refusal(value) : undefined;
      if (refused) {
        warn(`${where}.${name} has a value that is not allowed, dropped: ${refused}`);
        return undefined;
      }
      return value;
    };
    const limit = fromGlobal ? { max: MAX_VALUES, uncounted: trusted } : NO_LIMIT;
    const item = readItem(rawItem, read, warn, `${where}.${name}`, limit);
    if (item) {
      put(variables, name, item);
    }
  }
  return variables;
}

/**
 * Reads a global or `parameters.cascadeDisco.defaults` defensively.
 * Anything unknown or invalid is dropped with a warning. The result has plain text.
 */
export function sanitize(
  input: unknown,
  {
    defaults,
    source = 'parameters',
    warn = () => undefined,
    where = 'settings',
  }: {
    /** For a global: the sanitized parameter defaults, whose values it may hold. */
    defaults?: Sparse;
    source?: 'global' | 'parameters';
    warn?: Warn;
    where?: string;
  } = {},
): Sparse {
  const out: Sparse = {};
  if (input === undefined || input === null) {
    return out;
  }
  if (!isObject(input)) {
    warn(`${where} is not an object and was ignored.`);
    return out;
  }
  warnUnknownFields(
    input,
    ['enabled', 'formControls', 'properties', 'variables'],
    warn,
    where,
  );
  const enabled = readBoolean(input, 'enabled', warn, where);
  if (enabled !== undefined) {
    out.enabled = enabled;
  }
  const formControls = readBoolean(input, 'formControls', warn, where);
  if (formControls !== undefined) {
    out.formControls = formControls;
  }

  const { properties, variables } = input;
  if (isObject(properties)) {
    out.properties = readProperties(properties, warn, `${where}.properties`);
  } else if (properties !== undefined) {
    warn(`${where}.properties is not an object and was ignored.`);
  }
  if (isObject(variables)) {
    out.variables = readVariables(
      variables,
      source === 'global',
      defaults,
      warn,
      `${where}.variables`,
    );
  } else if (variables !== undefined) {
    warn(`${where}.variables is not an object and was ignored.`);
  }
  return out;
}

/** An empty list as `null`, which survives the URL. */
const storedValues = (values: Values): Values | null =>
  values.length === 0 ? null : values;

/**
 * Plain text to the stored form: escapes variable names and values, and writes empty
 * lists as `null`.
 */
export function encode(sparse: Sparse): CascadeDiscoInput {
  const out: CascadeDiscoInput = { ...sparse };
  if (sparse.properties) {
    out.properties = {};
    for (const [name, item] of Object.entries(sparse.properties)) {
      out.properties[name] = item.values
        ? { ...item, values: storedValues(item.values) }
        : item;
    }
  }
  if (sparse.variables) {
    out.variables = {};
    for (const [name, item] of Object.entries(sparse.variables)) {
      const encoded: ItemInput = { ...item };
      if (item.values) {
        encoded.values = storedValues(
          item.values.map((v) => (v === null ? null : escapeText(v))),
        );
      }
      if (item.active !== undefined) {
        encoded.active = item.active === null ? null : escapeText(item.active);
      }
      put(out.variables, escapeText(name), encoded);
    }
  }
  return out;
}

function mergeItem(
  base: ResolvedItem,
  ...layers: (SparseItem | undefined)[]
): ResolvedItem {
  const next = { ...base, values: [...base.values] };
  for (const layer of layers) {
    if (!layer) {
      continue;
    }
    if (layer.on !== undefined) {
      next.on = layer.on;
    }
    if (layer.values !== undefined) {
      next.values = [...new Set(layer.values)];
    }
    if (layer.active !== undefined) {
      next.active = layer.active;
    }
  }
  if (!next.values.includes(next.active)) {
    next.active = next.values[0] ?? null;
  }
  return next;
}

export const effectiveOn = (item: ResolvedItem): boolean =>
  item.on && item.values.length > 0;

/** Merges per key, then per field: built-in defaults, parameter defaults, the user's changes. */
export function resolve(defaults: Sparse, user: Sparse): ResolvedSettings {
  const properties: Record<string, ResolvedItem> = {};
  for (const builtin of BUILTIN_PROPERTIES) {
    const keys = builtin.values.map((value) => value.key);
    // Every value, then the Page value, so that animation also shows the page's own.
    properties[builtin.name] = mergeItem(
      {
        active: keys[0] ?? null,
        defaultValues: [],
        fromDefaults: false,
        on: false,
        values: [...keys, null],
      },
      defaults.properties?.[builtin.name],
      user.properties?.[builtin.name],
    );
  }
  const variables: Record<string, ResolvedItem> = {};
  const names = [
    ...Object.keys(defaults.variables ?? {}),
    ...Object.keys(user.variables ?? {}),
  ];
  for (const name of names) {
    if (Object.hasOwn(variables, name)) {
      continue;
    }
    const fromDefaults = own(defaults.variables, name);
    put(variables, name, {
      ...mergeItem(
        { active: null, defaultValues: [], fromDefaults: false, on: false, values: [] },
        fromDefaults,
        own(user.variables, name),
      ),
      defaultValues: defaultTexts(defaults, name),
      fromDefaults: fromDefaults !== undefined,
    });
  }
  return {
    enabled: user.enabled ?? defaults.enabled ?? true,
    formControls: user.formControls ?? defaults.formControls ?? false,
    properties,
    variables,
  };
}

/** Whether the addon is changing the page: master on and at least one item on. */
export function isActive(resolved: ResolvedSettings): boolean {
  if (!resolved.enabled) {
    return false;
  }
  return (
    resolved.formControls ||
    Object.values(resolved.properties).some(effectiveOn) ||
    Object.values(resolved.variables).some(effectiveOn)
  );
}

// --- Changes to the sparse object (the manager writes the whole thing every time) ---

export const withEnabled = (sparse: Sparse, enabled: boolean): Sparse => ({
  ...sparse,
  enabled,
});

export const withFormControls = (sparse: Sparse, formControls: boolean): Sparse => ({
  ...sparse,
  formControls,
});

export function withItem(
  sparse: Sparse,
  kind: 'properties' | 'variables',
  name: string,
  patch: SparseItem,
): Sparse {
  return {
    ...sparse,
    [kind]: { ...sparse[kind], [name]: { ...own(sparse[kind], name), ...patch } },
  };
}

export function withoutVariable(sparse: Sparse, name: string): Sparse {
  if (!sparse.variables || !Object.hasOwn(sparse.variables, name)) {
    return sparse;
  }
  const variables = { ...sparse.variables };
  delete variables[name];
  return { ...sparse, variables };
}

/**
 * A new value list and active value for an item: `texts` in the given order, with the
 * Page value last when `page` is set. `preferred` stays the active value while it is
 * still in the list; otherwise the first value is.
 */
export function withValues(
  texts: readonly string[],
  page: boolean,
  preferred: string | null,
): { active: string | null; values: Values } {
  const values: Values = page ? [...texts, null] : [...texts];
  return { active: values.includes(preferred) ? preferred : (values[0] ?? null), values };
}

/**
 * One change to an item's values, from the popover. It is applied to the newest
 * settings, not to the ones the popover shows, so that quick changes don't undo each
 * other (see handlers.ts).
 */
export type ValuesEdit =
  | { active: string | null; type: 'active' }
  | { type: 'add'; value: string }
  /** The Page value on or off. */
  | { type: 'page' }
  | { type: 'remove'; value: string }
  | { next: string; type: 'replace'; value: string }
  /** A value on or off. */
  | { type: 'toggle'; value: string };

function editedTexts(texts: readonly string[], edit: ValuesEdit): readonly string[] {
  if (edit.type === 'active' || edit.type === 'page') {
    return texts;
  }
  if (edit.type === 'replace') {
    // Ignored when the value is gone, or the new one is there already.
    return texts.includes(edit.value) && !texts.includes(edit.next)
      ? texts.map((text) => (text === edit.value ? edit.next : text))
      : texts;
  }
  const has = texts.includes(edit.value);
  if (edit.type === 'remove' || (edit.type === 'toggle' && has)) {
    return texts.filter((text) => text !== edit.value);
  }
  return has ? texts : [...texts, edit.value];
}

/**
 * The item's value list and active value after an edit. With `order` (a built-in
 * property's keys), values keep that order; otherwise a new value goes last.
 */
export function editValues(
  item: ResolvedItem,
  edit: ValuesEdit,
  order?: readonly string[],
): { active: string | null; values: Values } {
  const texts = item.values.filter((value): value is string => value !== null);
  const edited = editedTexts(texts, edit);
  const page = item.values.includes(null) !== (edit.type === 'page');
  let preferred = item.active;
  if (edit.type === 'active' && item.values.includes(edit.active)) {
    preferred = edit.active;
  } else if (edit.type === 'replace' && edited !== texts && item.active === edit.value) {
    preferred = edit.next;
  }
  return withValues(
    order ? order.filter((key) => edited.includes(key)) : edited,
    page,
    preferred,
  );
}
