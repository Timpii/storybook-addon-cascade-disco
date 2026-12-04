import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, within } from 'storybook/test';
import { STYLE_ID } from '../src/constants.ts';
import { encode } from '../src/settings.ts';

const Sample = () => (
  <article style={{ maxWidth: 420 }}>
    <h2 style={{ color: 'black', fontFamily: 'sans-serif' }}>
      Opening hours (sets its own)
    </h2>
    <p>
      This paragraph sets nothing itself, so it takes whatever the body inherits. Please
      keep voices down in the reading room.
    </p>
    <p style={{ color: 'var(--brand-color, black)' }}>Uses var(--brand-color).</p>
    <button type="button">Reserve a seat</button>
  </article>
);

const meta = {
  component: Sample,
  title: 'Cascade disco/Sample',
} satisfies Meta<typeof Sample>;

export default meta;
type Story = StoryObj<typeof meta>;

const styleElement = () => document.getElementById(STYLE_ID);
const rules = () =>
  Array.from((styleElement() as HTMLStyleElement | null)?.sheet?.cssRules ?? []).map(
    (rule) => rule.cssText,
  );
const bodyStyle = () => getComputedStyle(document.body);

/** Everything off by default: the addon changes nothing. */
export const Untouched: Story = {
  play: async () => {
    await expect(styleElement()).toBeNull();
  },
};

export const ColorOn: Story = {
  parameters: { cascadeDisco: { defaults: { properties: { color: { on: true } } } } },
  play: async ({ canvasElement }) => {
    await expect(styleElement()).not.toBeNull();
    await expect(bodyStyle().color).toBe('rgb(255, 0, 255)');
    const heading = within(canvasElement).getByRole('heading');
    await expect(getComputedStyle(heading).color).toBe('rgb(0, 0, 0)');
    // The button doesn't inherit without form control inheritance.
    const button = within(canvasElement).getByRole('button');
    await expect(getComputedStyle(button).color).not.toBe('rgb(255, 0, 255)');
  },
};

export const FormControlInheritance: Story = {
  parameters: {
    cascadeDisco: {
      defaults: { formControls: true, properties: { color: { on: true } } },
    },
  },
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button');
    await expect(getComputedStyle(button).color).toBe('rgb(255, 0, 255)');
    await expect(rules().some((rule) => rule.includes(':where('))).toBe(true);
  },
};

export const PageValueLeavesPropertyAlone: Story = {
  parameters: {
    cascadeDisco: {
      defaults: { properties: { color: { active: null, on: true, values: [null] } } },
    },
  },
  play: async () => {
    await expect(rules().join('')).not.toContain('color');
  },
};

export const CustomVariable: Story = {
  parameters: {
    cascadeDisco: {
      defaults: { variables: { 'brand-color': { on: true, values: ['#ff0'] } } },
    },
  },
  play: async ({ canvasElement }) => {
    await expect(bodyStyle().getPropertyValue('--brand-color').trim()).toBe('#ff0');
    const paragraph = within(canvasElement).getByText(/Uses var/);
    await expect(getComputedStyle(paragraph).color).toBe('rgb(255, 255, 0)');
  },
};

/**
 * The user edited a variable from the defaults: the global holds its whole list again,
 * including a value a link could not add. (`globals` here stands in for the user's
 * change; real stories should not set it, see the README.)
 */
export const EditedDefaultsVariable: Story = {
  globals: {
    cascadeDisco: encode({
      variables: {
        'brand-color': { active: 'url(/a.png)', values: ['url(/a.png)', '#ff0', 'red'] },
      },
    }),
  },
  parameters: {
    cascadeDisco: {
      defaults: {
        variables: { 'brand-color': { on: true, values: ['url(/a.png)', '#ff0'] } },
      },
    },
  },
  play: async () => {
    await expect(bodyStyle().getPropertyValue('--brand-color').trim()).toBe(
      'url(/a.png)',
    );
  },
};

export const InvalidVariableValueIsNotSet: Story = {
  parameters: {
    cascadeDisco: {
      defaults: { variables: { x: { on: true, values: ['a; color: red'] } } },
    },
  },
  play: async () => {
    await expect(bodyStyle().color).not.toBe('rgb(255, 0, 0)');
  },
};

export const DisabledByParameter: Story = {
  parameters: {
    cascadeDisco: {
      defaults: { properties: { color: { on: true } } },
      disable: true,
    },
  },
  play: async () => {
    await expect(styleElement()).toBeNull();
  },
};

export const MasterOff: Story = {
  parameters: {
    cascadeDisco: {
      defaults: { enabled: false, properties: { color: { on: true } } },
    },
  },
  play: async () => {
    await expect(styleElement()).toBeNull();
  },
};
