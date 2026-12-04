// The popover's styled parts and the small types its files share.

import type { CSSObject, StorybookTheme } from 'storybook/theming';
import { keyframes, styled } from 'storybook/theming';
import { REDUCED_MOTION } from './constants.ts';

// The Theme type is not augmented with Storybook's theme under nodenext, so say it here.
// Component props come along for styles that depend on them. The same in all three addons.
export const themed =
  <P extends object = object>(fn: (theme: StorybookTheme, props: P) => CSSObject) =>
  ({ theme, ...props }: P & { theme?: unknown }) =>
    fn(theme as StorybookTheme, props as unknown as P);

/**
 * Storybook's `negativeText` and `warningText` are made for light backgrounds: on the
 * dark theme's popover they fall below 4.5:1. Its plain colours read well there.
 */
const errorColor = (theme: StorybookTheme) =>
  theme['base'] === 'dark' ? theme.color.negative : theme.color.negativeText;
const warningColor = (theme: StorybookTheme) =>
  theme['base'] === 'dark' ? theme.color.warning : theme.color.warningText;

export type Announce = (text: string) => void;

/** Whether a section or row is open, kept by the popover (see `Panel`). */
export interface Fold {
  onToggle: () => void;
  open: boolean;
}

export const Wrapper = styled.div(
  themed((theme) => ({
    // The master switch or a button directly in a column keeps its own width.
    '& > button': { alignSelf: 'flex-start' },
    '& fieldset': { border: 0, margin: 0, minWidth: 0, padding: 0 },
    '& p': { lineHeight: 1.4, margin: 0 },
    boxSizing: 'border-box',
    color: theme.color.defaultText,
    display: 'flex',
    flexDirection: 'column',
    fontSize: theme.typography.size.s2,
    gap: 10,
    maxHeight: '75vh',
    maxWidth: '90vw',
    overflowY: 'auto',
    padding: 12,
    width: 360,
  })),
);

export const Heading = styled.h2(
  themed((theme) => ({
    border: 0,
    fontSize: 'inherit',
    fontWeight: theme.typography.weight.bold,
    lineHeight: 'inherit',
    margin: 0,
    padding: '0 0 2px',
  })),
);

const visuallyHidden: CSSObject = {
  border: 0,
  clipPath: 'inset(50%)',
  height: 1,
  margin: -1,
  overflow: 'hidden',
  padding: 0,
  position: 'absolute',
  whiteSpace: 'nowrap',
  width: 1,
};

/** For screen readers only. */
export const Announcer = styled.div(visuallyHidden);
/** Text for screen readers only, inside visible text. */
export const VisuallyHidden = styled.span(visuallyHidden);

export const Css = styled.code(
  themed((theme) => ({
    color: theme.barTextColor,
    fontSize: theme.typography.size.s1,
    overflowWrap: 'anywhere',
  })),
);

export const Section = styled.div(
  themed((theme) => ({
    '& > button': { alignSelf: 'flex-start' },
    borderTop: `1px solid ${theme.appBorderColor}`,
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    paddingTop: 10,
  })),
);

/** A label with a checkbox or radio button before its text. */
export const CheckRow = styled.label({ alignItems: 'center', display: 'flex', gap: 8 });

export const Muted = styled.p(
  themed((theme) => ({ color: theme.barTextColor, fontSize: theme.typography.size.s1 })),
);

export const ErrorText = styled.p(
  themed((theme) => ({ color: errorColor(theme), fontSize: theme.typography.size.s1 })),
);

/** Something is probably wrong, but nothing is invalid. */
export const WarningText = styled.p(
  themed((theme) => ({ color: warningColor(theme), fontSize: theme.typography.size.s1 })),
);

/** A field, or a row of fields, with its messages under it. */
export const Field = styled.div({
  '& > button': { alignSelf: 'flex-start' },
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
});

export const Stack = styled.div({ display: 'flex', flexDirection: 'column', gap: 6 });
/**
 * The row gaps keep small checkboxes and radio buttons at least 24px apart (WCAG 2.5.8,
 * target size), found by axe.
 */
export const ValueList = styled.div({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px 14px',
});
/** A column of controls: a section's content, or the order radio buttons. */
export const Column = styled.div({
  '& > button': { alignSelf: 'flex-start' },
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
});

/** A row with an item's checkbox on the left and its values disclosure on the right. */
export const ItemRow = styled.div({
  alignItems: 'center',
  display: 'flex',
  gap: 8,
  justifyContent: 'space-between',
});

/** The disclosure arrow: right when closed, down when open. Hidden from screen readers. */
export const Arrow = styled.span({
  '&::after': { content: '"▸"' },
  '&[data-open="true"]::after': { content: '"▾"' },
});

export const ItemBody = styled(Stack)({ marginLeft: 24, paddingTop: 6 });

/** What a folded section holds, next to its title. */
export const SectionStatus = styled.span(
  themed((theme) => ({
    color: theme.barTextColor,
    fontSize: theme.typography.size.s1,
    fontWeight: 'normal',
  })),
);

/** A value option: the checkbox stays at the top when its text wraps. */
export const ValueOption = styled(CheckRow)({ alignItems: 'flex-start' });
export const Wrap = styled.div({ display: 'flex', flexWrap: 'wrap', gap: '4px 12px' });
export const InputRow = styled.div({ alignItems: 'flex-start', display: 'flex', gap: 6 });
export const Grow = styled.div({ flex: 1, minWidth: 0 });
export const Legend = styled.legend(
  themed((theme) => ({
    color: theme.barTextColor,
    fontSize: theme.typography.size.s1,
    padding: 0,
  })),
);

export const PAGE = 'Page value';

/** The speed field sits after its label, as wide as a few digits. */
export const SpeedRow = styled.div({ alignItems: 'center', display: 'flex', gap: 8 });
export const SpeedCell = styled.div({ width: 80 });
/**
 * Lines up with the text of the check row above it (a 14px checkbox and an 8px gap).
 * Padding, not margin: the popover's `& p { margin: 0 }` would win over a margin.
 */
export const CheckNote = styled(Muted)({ paddingLeft: 22 });

/**
 * A twinkle fades in while it turns a quarter, then fades out, in the first 40% of the
 * cycle. The small ball's twinkle starts half a cycle later, so they take turns.
 */
const twinkle = keyframes({
  '0%': { opacity: 0, transform: 'rotate(0deg)' },
  '20%': { opacity: 1 },
  '40%, 100%': { opacity: 0, transform: 'rotate(90deg)' },
});

/**
 * The toolbar button: Storybook's own highlighted look. While the animation runs, a
 * twinkle shows on the big ball, then on the small one (one round every 2 seconds), so
 * that it shows with the popover closed. With reduced motion the big ball's twinkle
 * stays, still.
 */
export function toolButtonStyles(theme: StorybookTheme): CSSObject {
  return {
    // White on the dark toolbar, where it reads as a sparkle; on the light one white
    // would vanish, so the colour opposite the background.
    '& .cascade-disco-twinkle': {
      fill: theme['base'] === 'dark' ? theme.color.lightest : theme.color.darkest,
    },
    '&[data-active="true"]': {
      background: theme.background.hoverable,
      color: theme.color.secondary,
    },
    '&[data-animating="true"] .cascade-disco-twinkle-big': {
      animation: `${twinkle} 2s ease-in-out infinite`,
    },
    '&[data-animating="true"] .cascade-disco-twinkle-small': {
      animation: `${twinkle} 2s ease-in-out 1s infinite`,
    },
    [`@media ${REDUCED_MOTION}`]: {
      '&[data-animating="true"] .cascade-disco-twinkle-big': {
        animation: 'none',
        opacity: 1,
      },
      '&[data-animating="true"] .cascade-disco-twinkle-small': { animation: 'none' },
    },
  };
}
