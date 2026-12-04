import type { AnimationState } from './animation.ts';
import { itemsOf, valueAt } from './animation.ts';
import { builtinCss, FORM_CONTROL_PROPERTIES } from './builtins.ts';
import type { VariablesInfo } from './constants.ts';
import { STYLE_ID } from './constants.ts';
import type { ResolvedSettings } from './settings.ts';
import { effectiveOn } from './settings.ts';

const COMMENT =
  '/* Added by storybook-addon-cascade-disco. Its rules are added by script, so devtools lists them in the Styles pane instead of showing them here. */';

function getStyleElement(doc: Document): HTMLStyleElement | null {
  const element = doc.getElementById(STYLE_ID);
  return element instanceof HTMLStyleElement ? element : null;
}

export function removeStyleElement(doc: Document): void {
  doc.getElementById(STYLE_ID)?.remove();
}

function ensureStyleElement(doc: Document): CSSStyleSheet | null {
  let element = getStyleElement(doc);
  if (!element) {
    element = doc.createElement('style');
    element.id = STYLE_ID;
    element.textContent = COMMENT;
    doc.head.appendChild(element);
  }
  return element.sheet;
}

/** Where the built-in properties and custom variables go. */
export const BODY_SELECTOR = 'body';
/** Where the form control reset goes; `:where` keeps it as weak as a type selector. */
export const FORM_CONTROL_SELECTOR = ':where(button, input, select, textarea)';

export interface Declaration {
  name: string;
  value: string;
}

/** What goes on `<body>`: built-in properties and custom variables that are on and not Page value. */
function bodyDeclarations(
  resolved: ResolvedSettings,
  state?: AnimationState,
): Declaration[] {
  const out: Declaration[] = [];
  for (const { id, item, kind, name } of itemsOf(resolved)) {
    const value = valueAt(id, item, state);
    if (value === null) {
      continue;
    }
    if (kind === 'variables') {
      out.push({ name: `--${name}`, value });
      continue;
    }
    const css = builtinCss(name, value);
    if (css !== undefined) {
      out.push({ name, value: css });
    }
  }
  return out;
}

/** Form control reset: `font` and `color` always, the rest only for properties that are on. */
export function formControlDeclarations(resolved: ResolvedSettings): Declaration[] {
  if (!resolved.formControls) {
    return [];
  }
  const out: Declaration[] = [
    { name: 'font', value: 'inherit' },
    { name: 'color', value: 'inherit' },
  ];
  for (const name of FORM_CONTROL_PROPERTIES) {
    const item = resolved.properties[name];
    if (item && effectiveOn(item)) {
      out.push({ name, value: 'inherit' });
    }
  }
  return out;
}

function addRule(
  sheet: CSSStyleSheet,
  selector: string,
  declarations: Declaration[],
  important: boolean,
): void {
  if (declarations.length === 0) {
    return;
  }
  const index = sheet.insertRule(`${selector} {}`, sheet.cssRules.length);
  const rule = sheet.cssRules[index];
  if (!(rule instanceof CSSStyleRule)) {
    return;
  }
  // Through the CSS object model, so a value can't break out of its declaration; a value
  // the browser rejects is simply not set.
  for (const { name, value } of declarations) {
    rule.style.setProperty(name, value, important ? 'important' : '');
  }
}

/** Writes the rules, creating the style element when it is missing. */
export function applyRules(
  doc: Document,
  resolved: ResolvedSettings,
  state?: AnimationState,
): void {
  const sheet = ensureStyleElement(doc);
  if (!sheet) {
    return;
  }
  while (sheet.cssRules.length > 0) {
    sheet.deleteRule(0);
  }
  addRule(sheet, BODY_SELECTOR, bodyDeclarations(resolved, state), true);
  addRule(sheet, FORM_CONTROL_SELECTOR, formControlDeclarations(resolved), false);
}

/** The most elements to look at when searching for a variable inside the story. */
const SEARCH_LIMIT = 5000;

/**
 * Where the custom variables have a value without the addon's own rules. A variable with
 * a value on `<body>` (its own or inherited) is in neither list. The sheet is turned off
 * for a moment while reading.
 */
export function variablesInfo(doc: Document, names: readonly string[]): VariablesInfo {
  const info: VariablesInfo = { elsewhere: [], empty: [] };
  if (names.length === 0) {
    return info;
  }
  const element = getStyleElement(doc);
  const sheet = element?.sheet ?? null;
  const wasDisabled = sheet?.disabled ?? false;
  if (sheet) {
    sheet.disabled = true;
  }
  try {
    const view = doc.defaultView;
    if (!view) {
      return info;
    }
    const has = (target: Element, name: string) =>
      view.getComputedStyle(target).getPropertyValue(`--${name}`).trim() !== '';
    let missing = names.filter((name) => !has(doc.body, name));
    if (missing.length === 0) {
      return info;
    }
    // Custom properties inherit, so an element with a value means that it, or something
    // between it and the body, sets the variable.
    let checked = 0;
    for (const target of doc.body.getElementsByTagName('*')) {
      if (missing.length === 0 || checked === SEARCH_LIMIT) {
        break;
      }
      checked++;
      const style = view.getComputedStyle(target);
      const { found = [], notFound = [] } = Object.groupBy(missing, (name) =>
        style.getPropertyValue(`--${name}`).trim() === '' ? 'notFound' : 'found',
      );
      info.elsewhere.push(...found);
      missing = notFound;
    }
    info.empty = missing;
    return info;
  } finally {
    if (sheet) {
      sheet.disabled = wasDisabled;
    }
  }
}
