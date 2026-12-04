interface BuiltinValue {
  css: string;
  /** Stable key, stored in the global. */
  key: string;
  label: string;
}

export interface BuiltinProperty {
  name: string;
  /** Shown next to the option in the UI. */
  note?: string;
  values: BuiltinValue[];
}

const v = (key: string, css: string, label = key): BuiltinValue => ({ css, key, label });

/** Sorted by name: this is the order of the popover and of sequential animation. */
export const BUILTIN_PROPERTIES: readonly BuiltinProperty[] = [
  {
    name: 'color',
    values: [
      v('magenta', '#f0f'),
      v('lime', '#0f0'),
      v('cyan', '#0ff'),
      v('orange', '#ff8000'),
    ],
  },
  {
    name: 'cursor',
    values: [v('wait', 'wait'), v('not-allowed', 'not-allowed'), v('none', 'none')],
  },
  {
    name: 'direction',
    note: 'Also flips the layout. ltr is for pages that are right to left by default.',
    values: [v('rtl', 'rtl'), v('ltr', 'ltr')],
  },
  {
    name: 'font-family',
    note: 'Generic families differ between operating systems.',
    values: [
      v('cursive', '"Comic Sans MS", "Comic Neue", cursive'),
      v('fantasy', 'Papyrus, Impact, fantasy'),
      v('mono', '"Courier New", monospace'),
    ],
  },
  {
    name: 'font-size',
    values: [v('tiny', '0.5em'), v('huge', '3em'), v('giant', '5em')],
  },
  { name: 'font-style', values: [v('italic', 'italic')] },
  { name: 'font-weight', values: [v('thin', '100'), v('black', '900')] },
  {
    name: 'hyphens',
    note: 'Only has an effect when the content has a lang attribute, and the languages depend on the browser and OS.',
    values: [v('auto', 'auto')],
  },
  {
    name: 'letter-spacing',
    values: [v('cramped', '-0.15em'), v('wide', '0.6em')],
  },
  { name: 'line-height', values: [v('cramped', '0.6'), v('airy', '4')] },
  {
    name: 'list-style',
    values: [
      v('roman', 'upper-roman inside'),
      v('arrow', '"→ " inside'),
      v('none', 'none'),
    ],
  },
  {
    name: 'quotes',
    values: [v('guillemets', '"»" "«" "›" "‹"'), v('brackets', '"[[" "]]" "[" "]"')],
  },
  {
    name: 'text-align',
    values: [v('right', 'right'), v('center', 'center'), v('justify', 'justify')],
  },
  { name: 'text-indent', values: [v('huge', '10em'), v('negative', '-5em')] },
  {
    name: 'text-transform',
    note: 'full-width has no effect in Chrome, Edge and Opera.',
    values: [
      v('upper', 'uppercase'),
      v('lower', 'lowercase'),
      v('fullwidth', 'full-width'),
    ],
  },
  {
    name: 'visibility',
    note: 'Hides everything that does not set visibility itself.',
    values: [v('hidden', 'hidden')],
  },
  { name: 'white-space', values: [v('nowrap', 'nowrap'), v('pre', 'pre')] },
  { name: 'word-spacing', values: [v('cramped', '-0.4em'), v('wide', '2em')] },
  {
    name: 'writing-mode',
    note: 'Also flips the layout.',
    values: [v('vertical-rl', 'vertical-rl'), v('vertical-lr', 'vertical-lr')],
  },
];

export const BUILTIN_BY_NAME: ReadonlyMap<string, BuiltinProperty> = new Map(
  BUILTIN_PROPERTIES.map((p) => [p.name, p]),
);

/** The properties that form controls never inherit, beyond the always-on `font` and `color` reset. */
export const FORM_CONTROL_PROPERTIES: readonly string[] = [
  'cursor',
  'letter-spacing',
  'text-align',
  'text-indent',
  'text-transform',
  'white-space',
  'word-spacing',
];

export function builtinCss(name: string, key: string): string | undefined {
  return BUILTIN_BY_NAME.get(name)?.values.find((value) => value.key === key)?.css;
}
