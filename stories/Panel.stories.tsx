import type { Meta, StoryObj } from '@storybook/react-vite';
import React, { useRef, useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { convert, ThemeProvider, themes } from 'storybook/theming';
import { DEFAULT_ANIMATION } from '../src/animation.ts';
import { usePanelHandlers } from '../src/handlers.ts';
import { Panel } from '../src/Panel.tsx';
import type { Sparse } from '../src/settings.ts';
import { encode, resolve, sanitize } from '../src/settings.ts';

// The manager hooks don't work inside a story, so this wrapper keeps the settings itself
// and uses the same handlers as the toolbar.
function Harness({
  defaults = {},
  initial = {},
  reducedMotion = false,
  roundTrip = 0,
}: Readonly<{
  defaults?: Sparse;
  initial?: Sparse;
  reducedMotion?: boolean;
  /**
   * Milliseconds before a write shows in the popover, like the manager's round trip
   * through the preview. The handlers see the write at once, as in the manager.
   */
  roundTrip?: number;
}>) {
  const [sparse, setSparse] = useState<Sparse>(initial);
  const latest = useRef(sparse);
  const [animation, setAnimation] = useState(DEFAULT_ANIMATION);
  const animationNow = useRef(animation);
  const handlers = usePanelHandlers({
    animation: () => animationNow.current,
    current: () => resolve(defaults, latest.current),
    latest: () => latest.current,
    setAnimation: (next) => {
      animationNow.current = next;
      setAnimation(next);
    },
    write: (next) => {
      // Through the global's stored form, as in the manager, so that what a link could
      // not carry is lost here too.
      const written = sanitize(encode(next ?? {}), { defaults, source: 'global' });
      latest.current = written;
      if (roundTrip > 0) {
        setTimeout(() => setSparse(written), roundTrip);
      } else {
        setSparse(written);
      }
    },
  });
  return (
    <Panel
      {...handlers}
      animation={animation}
      emptyVariables={['unused']}
      reducedMotion={reducedMotion}
      resolved={resolve(defaults, sparse)}
      storedVariables={Object.keys(sparse.variables ?? {}).length}
      variablesElsewhere={['scoped']}
    />
  );
}

/**
 * Replaces what is in a field: selects it all, then types. Not `userEvent.clear` followed
 * by `type`: in a built Storybook that leaves the old text in fields whose first value
 * came from React.
 */
const retype = (field: HTMLElement, text: string) =>
  userEvent.type(field, text, {
    initialSelectionEnd: (field as HTMLInputElement).value.length,
    initialSelectionStart: 0,
  });

/** Opens a folded section of the popover by its heading's button. */
const openSection = (canvas: ReturnType<typeof within>, title: string) =>
  userEvent.click(
    canvas.getByRole('button', { expanded: false, name: new RegExp(`^${title} `) }),
  );

const meta = {
  component: Harness,
  // The manager's theme is not available in the preview.
  decorators: [
    (Story) => (
      <ThemeProvider theme={convert(themes.light)}>
        <Story />
      </ThemeProvider>
    ),
  ],
  parameters: { cascadeDisco: { disable: true } },
  title: 'Cascade disco/Panel',
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Switches: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const master = canvas.getByRole('switch', { name: 'Apply Cascade disco' });
    await expect(master).toBeChecked();
    const color = canvas.getByRole('checkbox', { name: 'color' });
    await expect(color).not.toBeChecked();
    await userEvent.click(color);
    await expect(color).toBeChecked();
    await userEvent.click(master);
    // The items' checkboxes are disabled with the master switch off.
    await expect(color).toBeDisabled();
  },
};

/** A short hint while nothing is on, and only then. */
export const StartHint: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const hint = () => canvas.queryByText('Tick a property to start.');
    await expect(hint()).not.toBeNull();
    const color = canvas.getByRole('checkbox', { name: 'color' });
    await userEvent.click(color);
    await expect(hint()).toBeNull();
    await userEvent.click(color);
    await expect(hint()).not.toBeNull();
    // With the master switch off, ticking does nothing: no hint.
    await userEvent.click(canvas.getByRole('switch', { name: 'Apply Cascade disco' }));
    await expect(hint()).toBeNull();
  },
};

/** The animation is in view without scrolling past the properties. */
export const AnimationBeforeProperties: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const headings = canvas
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent);
    await expect(headings.indexOf('Animation')).toBeLessThan(
      headings.indexOf('Properties'),
    );
    await expect(headings.indexOf('Animation')).toBeGreaterThanOrEqual(0);
  },
};

export const MasterOffDisablesEveryControl: Story = {
  args: {
    initial: {
      enabled: false,
      variables: { brand: { active: 'red', on: true, values: ['red', 'blue'] } },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: /^Values for color: / }));
    await openSection(canvas, 'Custom variables');
    await openSection(canvas, 'Form controls');
    const master = canvas.getByRole('switch', { name: 'Apply Cascade disco' });
    const fields = canvasElement.querySelectorAll('input, select, textarea');
    // Both active-value selects, so the rows are really open.
    await expect(canvas.getAllByRole('combobox', { name: 'Active value' })).toHaveLength(
      2,
    );
    for (const field of fields) {
      await expect(field).toBeDisabled();
    }
    // The master is the only switch; the items' checkboxes are among the fields above.
    await expect(canvas.getAllByRole('switch')).toEqual([master]);
    // Stock buttons are disabled with aria-disabled.
    for (const name of [/^Remove/, /^Add/]) {
      for (const button of canvas.getAllByRole('button', { name })) {
        await expect(button).toHaveAttribute('aria-disabled', 'true');
      }
    }
  },
};

export const CustomVariables: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openSection(canvas, 'Custom variables');
    const name = canvas.getByRole('textbox', { name: 'New variable name, without --' });
    await userEvent.type(name, 'bad name{Enter}');
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    await expect(canvas.getByRole('alert')).toBeVisible();
    // An error is the field's error message; a note is its description.
    await expect(name).toHaveAccessibleErrorMessage(
      canvas.getByRole('alert').textContent ?? '',
    );
    await expect(name).toHaveAccessibleDescription('');
    await retype(name, '--brand{Enter}');
    await expect(canvas.getByRole('checkbox', { name: '--brand' })).toBeChecked();
    await expect(canvas.getByText(/"--" you typed was removed/)).toBeVisible();
    await expect(name).not.toHaveAccessibleErrorMessage();
    await expect(name).toHaveAccessibleDescription(/^The "--" you typed was removed/);
    await expect(canvas.getByText('Added --brand.')).toBeInTheDocument();

    const value = canvas.getByRole('textbox', { name: 'New value for --brand' });
    await userEvent.type(value, 'a/*{Enter}');
    await expect(value).toHaveAttribute('aria-invalid', 'true');
    await expect(value).toHaveAccessibleErrorMessage(
      canvas.getByRole('alert').textContent ?? '',
    );
    await retype(value, '#ff0{Enter}');
    await expect(canvas.getByRole('textbox', { name: 'Value 1 of --brand' })).toHaveValue(
      '#ff0',
    );

    await userEvent.click(
      canvas.getByRole('button', { name: 'Remove variable --brand' }),
    );
    await expect(canvas.queryByRole('checkbox', { name: '--brand' })).toBeNull();
  },
};

const fiftyVariables = (prefix: string): Sparse => ({
  variables: Object.fromEntries(
    Array.from({ length: 50 }, (_, index) => [`${prefix}-${index}`, { values: ['red'] }]),
  ),
});

/** A link carries at most 50 variables, so the popover stops there. */
export const VariableLimit: Story = {
  args: { initial: fiftyVariables('mine') },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openSection(canvas, 'Custom variables');
    const name = canvas.getByRole('textbox', { name: 'New variable name, without --' });
    await userEvent.type(name, 'one-more{Enter}');
    await expect(canvas.getByRole('alert')).toHaveTextContent(
      /most variables allowed \(50\)/,
    );
    await expect(canvas.queryByRole('checkbox', { name: '--one-more' })).toBeNull();
  },
};

/** The limit is for what a link carries: the story's own default variables do not count. */
export const DefaultsDoNotCountTowardTheLimit: Story = {
  args: { defaults: fiftyVariables('default') },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openSection(canvas, 'Custom variables');
    const name = canvas.getByRole('textbox', { name: 'New variable name, without --' });
    await userEvent.type(name, 'mine{Enter}');
    await expect(canvas.getByRole('checkbox', { name: '--mine' })).toBeChecked();
  },
};

const values = (count: number) => Array.from({ length: count }, (_, i) => `#${i}`);

/** The Page value does not count towards the 20 values. */
export const PageValueIsNotCounted: Story = {
  args: {
    initial: {
      variables: {
        full: { on: true, values: values(20) },
        page: { on: true, values: [...values(19), null] },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openSection(canvas, 'Custom variables');
    const add = canvas.getByRole('textbox', { name: 'New value for --page' });
    await userEvent.type(add, 'red{Enter}');
    await expect(add).not.toHaveAttribute('aria-invalid', 'true');
    await expect(canvas.getByRole('textbox', { name: 'Value 20 of --page' })).toHaveValue(
      'red',
    );
    const pageValue = within(
      canvas.getByRole('textbox', { name: 'Value 20 of --full' }).closest('[id]') ??
        canvasElement,
    );
    await userEvent.click(pageValue.getByRole('checkbox', { name: 'Page value' }));
    await expect(pageValue.getByRole('checkbox', { name: 'Page value' })).toBeChecked();
  },
};

/**
 * A variable from the project's defaults keeps its values when the user edits it, even
 * ones a link could not carry, and more than 20 of them.
 */
export const EditingDefaultsVariable: Story = {
  args: {
    defaults: {
      variables: {
        bg: { on: true, values: ['url(/a.png)', 'red'] },
        many: { on: true, values: values(25) },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openSection(canvas, 'Custom variables');
    await userEvent.type(
      canvas.getByRole('textbox', { name: 'New value for --bg' }),
      'blue{Enter}',
    );
    await expect(canvas.getByRole('textbox', { name: 'Value 3 of --bg' })).toHaveValue(
      'blue',
    );
    await expect(canvas.getByRole('textbox', { name: 'Value 1 of --bg' })).toHaveValue(
      'url(/a.png)',
    );
    const add = canvas.getByRole('textbox', { name: 'New value for --many' });
    await userEvent.type(add, 'red{Enter}');
    await expect(add).not.toHaveAttribute('aria-invalid', 'true');
    await expect(canvas.getByRole('textbox', { name: 'Value 26 of --many' })).toHaveValue(
      'red',
    );
    await expect(canvas.getByRole('textbox', { name: 'Value 25 of --many' })).toHaveValue(
      '#24',
    );
  },
};

export const ValueEdits: Story = {
  args: {
    initial: {
      variables: { brand: { active: 'red', on: true, values: ['red', 'blue', 'green'] } },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openSection(canvas, 'Custom variables');
    const summary = () => canvas.getByText(/^Values \(\d+, active:/);
    const first = canvas.getByRole('textbox', { name: 'Value 1 of --brand' });

    // Typing alone changes nothing; leaving the field does.
    await retype(first, '#f');
    await expect(summary()).toHaveTextContent('active: red');
    await userEvent.tab();
    await expect(summary()).toHaveTextContent('active: #f');

    // Invalid text is never used.
    await retype(first, 'url(//other.example/x){Enter}');
    await expect(first).toHaveAttribute('aria-invalid', 'true');
    await expect(summary()).toHaveTextContent('active: #f');
    await retype(first, 'red{Enter}');
    await expect(summary()).toHaveTextContent('active: red');

    // Removing a value moves focus to the one that took its place, then to the one
    // before, then to the field for a new value.
    await userEvent.click(
      canvas.getByRole('button', { name: 'Remove Value 3 of --brand' }),
    );
    await expect(
      canvas.getByRole('textbox', { name: 'Value 2 of --brand' }),
    ).toHaveFocus();
    await expect(
      canvas.getByText('Removed value green from --brand.'),
    ).toBeInTheDocument();
    await userEvent.click(
      canvas.getByRole('button', { name: 'Remove Value 1 of --brand' }),
    );
    await expect(first).toHaveFocus();
    await expect(first).toHaveValue('blue');
    await userEvent.click(
      canvas.getByRole('button', { name: 'Remove Value 1 of --brand' }),
    );
    await expect(
      canvas.getByRole('textbox', { name: 'New value for --brand' }),
    ).toHaveFocus();
  },
};

/**
 * Value edits build on the newest settings, not on what the popover shows: in the
 * manager a write shows only after a round trip through the preview.
 */
export const QuickValueEdits: Story = {
  args: {
    initial: {
      variables: { brand: { active: 'red', on: true, values: ['red', 'blue', 'green'] } },
    },
    roundTrip: 400,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: /^Values for color: / }));
    const color = within(canvas.getByRole('group', { name: 'Values for color' }));
    await userEvent.click(color.getByRole('checkbox', { name: /^magenta/ }));
    await userEvent.click(color.getByRole('checkbox', { name: /^lime/ }));
    await waitFor(() =>
      expect(
        canvas.getByRole('button', { name: /^Values for color: 3 selected/ }),
      ).toBeVisible(),
    );
    await expect(color.getByRole('checkbox', { name: /^magenta/ })).not.toBeChecked();
    await expect(color.getByRole('checkbox', { name: /^lime/ })).not.toBeChecked();

    // An edit committed by leaving the field, then a removal at once.
    await openSection(canvas, 'Custom variables');
    await retype(canvas.getByRole('textbox', { name: 'Value 1 of --brand' }), 'pink');
    await userEvent.tab();
    await userEvent.click(
      canvas.getByRole('button', { name: 'Remove Value 3 of --brand' }),
    );
    await waitFor(() =>
      expect(canvas.queryByRole('textbox', { name: 'Value 3 of --brand' })).toBeNull(),
    );
    // The active value followed the edit.
    await expect(canvas.getByText(/^Values \(2, active:/)).toHaveTextContent(
      'active: pink',
    );
    await expect(canvas.getByRole('textbox', { name: 'Value 1 of --brand' })).toHaveValue(
      'pink',
    );
    await expect(canvas.getByRole('textbox', { name: 'Value 2 of --brand' })).toHaveValue(
      'blue',
    );
  },
};

export const PrototypeNamesAndFocus: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openSection(canvas, 'Custom variables');
    const name = canvas.getByRole('textbox', { name: 'New variable name, without --' });
    for (const variable of ['constructor', '__proto__', 'toString']) {
      await userEvent.type(name, `${variable}{Enter}`);
      await expect(canvas.getByRole('checkbox', { name: `--${variable}` })).toBeChecked();
    }
    await userEvent.click(
      canvas.getByRole('button', { name: 'Remove variable --__proto__' }),
    );
    await expect(canvas.getByRole('checkbox', { name: '--toString' })).toHaveFocus();
    await userEvent.click(
      canvas.getByRole('button', { name: 'Remove variable --toString' }),
    );
    await expect(canvas.getByRole('checkbox', { name: '--constructor' })).toHaveFocus();
    await userEvent.click(
      canvas.getByRole('button', { name: 'Remove variable --constructor' }),
    );
    await expect(name).toHaveFocus();
  },
};

export const VariableHints: Story = {
  args: {
    initial: {
      variables: {
        scoped: { on: true, values: ['red'] },
        unused: { on: true, values: ['red'] },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openSection(canvas, 'Custom variables');
    await expect(canvas.getByText(/--unused has no value in this story/)).toBeVisible();
    await expect(
      canvas.getByText(/--scoped is set on an element inside the story/),
    ).toBeVisible();
  },
};

export const SectionsStartFolded: Story = {
  args: { initial: { formControls: true, variables: { brand: { on: true } } } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const variables = canvas.getByRole('button', { name: 'Custom variables 1 variable' });
    const formControls = canvas.getByRole('button', { name: 'Form controls on' });
    await expect(variables).toHaveAttribute('aria-expanded', 'false');
    await expect(formControls).toHaveAttribute('aria-expanded', 'false');
    await expect(canvas.queryByRole('checkbox', { name: '--brand' })).toBeNull();
    await expect(
      canvas.queryByRole('checkbox', { name: 'Form control inheritance' }),
    ).toBeNull();

    await userEvent.click(variables);
    await expect(variables).toHaveAttribute('aria-expanded', 'true');
    await expect(canvas.getByRole('checkbox', { name: '--brand' })).toBeChecked();
    await userEvent.click(formControls);
    await expect(
      canvas.getByRole('checkbox', { name: 'Form control inheritance' }),
    ).toBeChecked();
  },
};

export const BuiltinCssIsVisible: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', {
        expanded: false,
        name: 'Values for color: 5 selected · magenta',
      }),
    );
    await expect(canvas.getByText('#f0f')).toBeVisible();
    await expect(canvas.getByRole('heading', { level: 2 })).toHaveTextContent(
      'Cascade disco',
    );
    await expect(canvas.getAllByRole('heading', { level: 3 })).toHaveLength(4);
  },
};

export const PageValueSurvivesOtherChanges: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', {
        expanded: false,
        name: 'Values for color: 5 selected · magenta',
      }),
    );
    const values = within(canvas.getByRole('group', { name: 'Values for color' }));
    const page = values.getByRole('checkbox', { name: 'Page value' });
    // On by default.
    await expect(page).toBeChecked();
    await userEvent.selectOptions(
      canvas.getByRole('combobox', { name: /Active value/ }),
      'Page value',
    );
    // Turning other values off and on keeps Page value in the list and active.
    await userEvent.click(values.getByRole('checkbox', { name: /^lime/ }));
    await userEvent.click(values.getByRole('checkbox', { name: /^lime/ }));
    await expect(page).toBeChecked();
    await expect(
      canvas.getByRole('combobox', { name: /Active value/ }),
    ).toHaveDisplayValue('Page value');
  },
};

export const FastAnimationNeedsConfirmation: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const speed = canvas.getByRole('textbox', { name: /Speed/ });
    const allow = canvas.getByRole('checkbox', { name: /Allow more than 3 changes/ });
    await expect(allow).not.toBeChecked();
    await expect(canvas.getByText(/photosensitive/)).toBeVisible();
    await expect(allow).toHaveAccessibleDescription(/photosensitive/);

    // Like the other fields, the speed is used on Enter or when focus leaves, not on
    // every keystroke.
    await retype(speed, '5');
    await expect(canvas.queryByText(/Running at 3 changes per second/)).toBeNull();
    await userEvent.keyboard('{Enter}');
    await expect(canvas.getByText(/Running at 3 changes per second/)).toBeVisible();
    await expect(speed).toHaveAccessibleDescription(/^Running at 3 changes per second/);
    await userEvent.click(allow);
    await expect(canvas.queryByText(/Running at 3 changes per second/)).toBeNull();
    await expect(speed).toHaveAccessibleDescription('');

    for (const bad of ['x', '1e3', '0x10', '11', '0']) {
      await retype(speed, bad);
      await expect(speed).toHaveAttribute('aria-invalid', 'true');
      await expect(speed).toHaveAccessibleErrorMessage(
        /^Enter a number from 0\.01 to 10\./,
      );
    }
    // Invalid text is never used.
    await userEvent.tab();
    await expect(canvas.queryByText(/Running at 3 changes per second/)).toBeNull();
    await retype(speed, '2,5');
    await expect(speed).toHaveAttribute('aria-invalid', 'false');
    await expect(speed).not.toHaveAccessibleErrorMessage();
    await userEvent.tab();
    await expect(speed).toHaveValue('2,5');
  },
};

/** The animation is on, but nothing that is on has more than one value. */
export const NothingToAnimate: Story = {
  args: {
    initial: {
      formControls: true,
      properties: { direction: { on: true, values: ['rtl'] } },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText(/^Nothing to animate/)).toBeNull();
    await userEvent.click(canvas.getByRole('checkbox', { name: 'Animate values' }));
    await expect(canvas.getByText(/^Nothing to animate/)).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: /^Values for direction/ }));
    await userEvent.click(canvas.getByRole('checkbox', { name: 'Page value' }));
    await expect(canvas.queryByText(/^Nothing to animate/)).toBeNull();
  },
};

export const ReducedMotion: Story = {
  args: { reducedMotion: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const allow = canvas.getByRole('checkbox', { name: /Allow more than 3 changes/ });
    await expect(allow).toBeDisabled();
    const speed = canvas.getByRole('textbox', { name: /Speed/ });
    await retype(speed, '9{Enter}');
    await expect(
      canvas.getByText(/Faster is not available while your system is set to reduce/),
    ).toBeVisible();
  },
};

export const ResetCanBeUndone: Story = {
  args: { initial: { properties: { color: { on: true } } } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole('button', { name: 'Undo reset' })).toBeNull();
    // The popover's content is remounted on reset: look the field up each time.
    const speed = () => canvas.getByRole('textbox', { name: /Speed/ });
    await retype(speed(), '2{Enter}');
    await userEvent.click(canvas.getByRole('checkbox', { name: 'Animate values' }));
    const reset = canvas.getByRole('button', { name: 'Reset to defaults' });
    await userEvent.click(reset);
    await expect(canvas.getByRole('checkbox', { name: 'color' })).not.toBeChecked();
    await expect(speed()).toHaveValue('1');
    await expect(reset).toHaveFocus();

    // Undo brings everything back, except that the animation stays off.
    await userEvent.click(canvas.getByRole('button', { name: 'Undo reset' }));
    // The Undo button goes away: focus moves back to Reset, not out of the popover.
    await waitFor(() => expect(reset).toHaveFocus());
    await expect(canvas.getByRole('checkbox', { name: 'color' })).toBeChecked();
    await expect(speed()).toHaveValue('2');
    await expect(
      canvas.getByRole('checkbox', { name: 'Animate values' }),
    ).not.toBeChecked();
    await expect(canvas.queryByRole('button', { name: 'Undo reset' })).toBeNull();

    // Open sections and rows stay open across a reset and its undo; half-typed text
    // does not survive them.
    await openSection(canvas, 'Custom variables');
    await openSection(canvas, 'Form controls');
    await userEvent.click(canvas.getByRole('button', { name: /^Values for color: / }));
    const name = () =>
      canvas.getByRole('textbox', { name: 'New variable name, without --' });
    await userEvent.type(name(), 'half');
    await userEvent.click(reset);
    for (const section of [
      /^Custom variables /,
      /^Form controls /,
      /^Values for color/,
    ]) {
      await expect(canvas.getByRole('button', { name: section })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
    }
    await expect(name()).toHaveValue('');
    await userEvent.click(canvas.getByRole('button', { name: 'Undo reset' }));
    await expect(canvas.getByRole('button', { name: /^Form controls / })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    // After a reset, the next change ends the chance to undo it.
    await userEvent.click(reset);
    await userEvent.click(canvas.getByRole('checkbox', { name: 'color' }));
    await expect(canvas.queryByRole('button', { name: 'Undo reset' })).toBeNull();
  },
};
