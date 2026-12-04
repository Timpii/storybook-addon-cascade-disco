import React from 'react';

/**
 * A four-pointed star around (x, y): each point is `reach` from the centre, and the
 * curves between them pass `waist` from it, so the points are sharp.
 */
function twinkle(x: number, y: number, reach: number, waist: number): string {
  const tips = [
    [x, y - reach],
    [x + reach, y],
    [x, y + reach],
    [x - reach, y],
  ];
  const bends = [
    [x + waist, y - waist],
    [x + waist, y + waist],
    [x - waist, y + waist],
    [x - waist, y - waist],
  ];
  const curves = bends.map(([bx, by], i) => {
    const [tx, ty] = tips[(i + 1) % 4] ?? [x, y];
    return `C${bx} ${by} ${bx} ${by} ${tx} ${ty}`;
  });
  return `M${x} ${y - reach}${curves.join('')}Z`;
}

/** Twinkles turn around their own centres, given in the icon's coordinates. */
const AROUND_BIG = { transformBox: 'view-box', transformOrigin: '3.5px 7.5px' } as const;
const AROUND_SMALL = { transformBox: 'view-box', transformOrigin: '11px 4px' } as const;

/**
 * A big and a small disco ball, each hanging from a line. Follows the theme through
 * currentColor. Each ball has a hidden twinkle at its inner top left, which the toolbar
 * button shows in turn, in its own colour, while the animation runs (see ui.ts). The big
 * one reaches a little past the icon's left edge.
 */
export const CascadeDiscoIcon = () => (
  <svg
    aria-hidden="true"
    fill="none"
    focusable="false"
    height="14"
    overflow="visible"
    stroke="currentColor"
    strokeLinecap="round"
    strokeWidth="1"
    viewBox="0 0 14 14"
    width="14"
    xmlns="http://www.w3.org/2000/svg"
  >
    <clipPath id="cascade-disco-clip">
      <circle cx="5" cy="9" r="4" />
    </clipPath>
    <path d="M5 0.5V5" />
    <circle cx="5" cy="9" r="4" />
    <g clipPath="url(#cascade-disco-clip)">
      <path d="M3.5 4V14M6.5 4V14M0 7.5H10M0 10.5H10" />
    </g>
    <path d="M11.5 0.5V3" />
    <circle cx="11.5" cy="4.5" r="1.5" />
    <path d="M10 4.5H13" />
    <path
      className="cascade-disco-twinkle cascade-disco-twinkle-big"
      d={twinkle(3.5, 7.5, 4.5, 0.35)}
      opacity="0"
      stroke="none"
      style={AROUND_BIG}
    />
    <path
      className="cascade-disco-twinkle cascade-disco-twinkle-small"
      d={twinkle(11, 4, 2.25, 0.25)}
      opacity="0"
      stroke="none"
      style={AROUND_SMALL}
    />
  </svg>
);
