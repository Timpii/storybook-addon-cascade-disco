// Checks loadsFromOtherSite against real browsers: generated values go into a custom
// property used as a background image, and the browser's computed value says where it
// would load from. Every value that reaches another site must be one the check refuses.
// The pages are served on both http and https, as `https:host` is relative on an https
// page but reaches another site from http, which is how `storybook dev` serves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BrowserType } from 'playwright';
import { chromium, firefox, webkit } from 'playwright';
import { loadsFromOtherSite } from '../src/css-value.ts';
import { cssCases, otherSite } from '../test/css-cases.ts';
import { withBrowser } from './static-storybook.ts';

const BASES = [
  'http://storybook.example/iframe.html',
  'https://storybook.example/iframe.html',
];
const CASES = cssCases(7, 3000);

/** The addresses in a computed `background-image`, such as `url("https://x/y.png")`. */
function urlsIn(computed: string): string[] {
  return [...computed.matchAll(/url\("((?:[^"\\]|\\.)*)"\)/g)].map((match) =>
    (match[1] ?? '').replaceAll(/\\(.)/g, '$1'),
  );
}

async function computedImages(type: BrowserType, base: string, values: string[]) {
  return withBrowser(type, async (browser) => {
    const page = await browser.newPage();
    // Nothing is fetched from the network: every request gets an empty page.
    await page.route('**/*', (route) =>
      route.fulfill({ body: '<body></body>', contentType: 'text/html' }),
    );
    await page.goto(base);
    return await page.evaluate(
      (list) =>
        list.map((value) => {
          const body = document.body;
          body.style.removeProperty('--x');
          body.style.setProperty('--x', value);
          body.style.backgroundImage = 'var(--x)';
          return getComputedStyle(body).backgroundImage;
        }),
      values,
    );
  });
}

for (const type of [chromium, firefox, webkit]) {
  for (const base of BASES) {
    const scheme = new URL(base).protocol;
    test(`no generated value reaches another site unnoticed (${type.name()}, ${scheme})`, async () => {
      const computed = await computedImages(
        type,
        base,
        CASES.map(({ css }) => css),
      );
      let reaching = 0;
      const missed: string[] = [];
      computed.forEach((image, index) => {
        const { css } = CASES[index] as (typeof CASES)[number];
        const other = urlsIn(image).find((url) => otherSite(url, base));
        if (other !== undefined) {
          reaching++;
          if (!loadsFromOtherSite(css)) {
            missed.push(`${JSON.stringify(css)} loads ${other}`);
          }
        }
      });
      assert.deepEqual(missed, []);
      // The cases must really reach other sites in this browser, or the test proves nothing.
      assert.ok(reaching > 1000, `only ${reaching} values reach another site`);
    });
  }
}
