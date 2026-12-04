/** Settings with every stored shape: booleans, nested objects, lists, `null`, free text. */
export const sample = {
  enabled: false,
  formControls: true,
  properties: {
    color: { active: 'magenta', on: true, values: ['magenta', null] },
    // Every value unchecked.
    cursor: { active: null, on: true, values: [] },
    'font-family': { active: 'cursive', on: true, values: ['mono', 'cursive'] },
    // A list with only the Page value, and the Page value as the active one.
    'font-style': { active: null, on: true, values: [null] },
    'writing-mode': { active: 'vertical-rl', on: false, values: ['vertical-rl'] },
  },
  variables: {
    'brand-color': {
      active: 'red',
      on: true,
      values: ['#ff0', 'red', '007', '1.50', '-5em', '12px', '_', 'é'],
    },
    // An empty list.
    unset: { active: null, on: true, values: [] },
  },
};
