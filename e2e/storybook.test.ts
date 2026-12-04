// Tests against the built Storybook in real browsers.
//
// The first is the reading side of the URL round trip. Storybook's `parseArgsParam` is
// not exported, so it opens the preview with the settings in the address and compares
// the global that arrives. The writing side is in test/url.test.ts.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { Browser, Frame, Page } from 'playwright';
import { chromium, firefox, webkit } from 'playwright';
import { buildArgsParam } from 'storybook/internal/router';
import { encode, resolve, sanitize } from '../src/settings.ts';
import { sample } from '../test/url-sample.ts';
import type { StaticStorybook } from './static-storybook.ts';
import { startStaticStorybook, withBrowser } from './static-storybook.ts';

const STORY = 'cascade-disco-sample--untouched';

let storybook: StaticStorybook;
before(async () => {
  storybook = await startStaticStorybook();
});
after(() => storybook?.close());

for (const type of [chromium, firefox, webkit]) {
  test(`the global arrives in the preview as it was encoded (${type.name()})`, async () => {
    const stored = encode(sample);
    const param = buildArgsParam({}, { cascadeDisco: stored });
    assert.ok(param, 'the global was dropped from the URL');
    await withBrowser(type, async (browser) => {
      const page = await browser.newPage();
      await page.goto(
        `${storybook.url}/iframe.html?id=${STORY}&viewMode=story&globals=${encodeURIComponent(param)}`,
      );
      await page.locator('#storybook-root > *').first().waitFor();
      const arrived = await page.evaluate(() => {
        const preview = (
          window as unknown as {
            // biome-ignore lint/style/useNamingConvention: Storybook's own global
            __STORYBOOK_PREVIEW__: {
              storyStoreValue: { userGlobals: { get(): Record<string, unknown> } };
            };
          }
        ).__STORYBOOK_PREVIEW__;
        return preview.storyStoreValue.userGlobals.get()['cascadeDisco'];
      });
      // JSON drops nothing here: the stored form has no `undefined`.
      assert.deepEqual(arrived, JSON.parse(JSON.stringify(stored)));
      assert.deepEqual(sanitize(arrived, { source: 'global' }), sample);

      // What the preview makes of it: the property with no values left stays that way.
      const resolved = resolve({}, sanitize(arrived, { source: 'global' }));
      assert.deepEqual(resolved.properties['cursor']?.values, []);
      assert.deepEqual(resolved.variables['unset']?.values, []);
    });
  });
}

// Every story's play function in the real preview. `npm run test:stories` runs them too,
// but through Vitest, where a decorator's effects run before `play`; in Storybook itself
// they run after it. A story has to pass both ways.
for (const type of [chromium, firefox, webkit]) {
  test(`every story passes in the built Storybook (${type.name()})`, async () => {
    const index = (await (await fetch(`${storybook.url}/index.json`)).json()) as {
      entries: Record<string, { id: string; type: string }>;
    };
    const ids = Object.values(index.entries)
      .filter((entry) => entry.type === 'story')
      .map((entry) => entry.id);
    assert.ok(ids.length > 0, 'no stories in the build');
    const failures: string[] = [];
    await withBrowser(type, async (browser) => {
      const page = await browser.newPage();
      // Listen from the moment Storybook creates its channel: a quick story is done
      // before a script added after loading would hear about it.
      await page.addInitScript(() => {
        type Channel = { on(event: string, listener: (payload: unknown) => void): void };
        const state = window as unknown as { __storyResult?: string };
        const settle = (result: string) => {
          state.__storyResult ??= result;
        };
        const fail = (what: string) => (payload: unknown) =>
          settle(`${what}: ${JSON.stringify(payload)?.slice(0, 400)}`);
        let channel: Channel | undefined;
        Object.defineProperty(window, '__STORYBOOK_ADDONS_CHANNEL__', {
          configurable: true,
          get: () => channel,
          set: (value: Channel) => {
            channel = value;
            // Storybook sends this only when rendering and `play` both succeeded.
            value.on('storyRendered', () => settle('ok'));
            value.on('playFunctionThrewException', fail('play failed'));
            value.on('unhandledErrorsWhilePlaying', fail('unhandled error'));
            value.on('storyThrewException', fail('story threw'));
            value.on('storyErrored', fail('story errored'));
            value.on('storyMissing', fail('story missing'));
          },
        });
      });
      for (const id of ids) {
        await page.goto(`${storybook.url}/iframe.html?id=${id}&viewMode=story`);
        const result = await page
          .waitForFunction(
            () => (window as unknown as { __storyResult?: string }).__storyResult,
            undefined,
            { timeout: 30_000 },
          )
          .then((handle) => handle.jsonValue())
          .catch(() => 'timed out');
        if (result !== 'ok') {
          failures.push(`${id}: ${result}`);
        }
      }
    });
    assert.deepEqual(failures, []);
  });
}

// --- The manager: toolbar button and popover in Storybook's own UI ---
//
// These depend on Storybook's UI as well as on the addon, so they stick to the main
// path. The popover on its own is tested in stories/Panel.stories.tsx.

async function openManager(
  browser: Browser,
  story: string,
  viewport = { height: 900, width: 1200 },
): Promise<Page> {
  const page = await browser.newPage({ viewport });
  await page.goto(`${storybook.url}/?path=/story/${story}`);
  await page
    .frameLocator('#storybook-preview-iframe')
    .locator('#storybook-root > *')
    .first()
    .waitFor();
  return page;
}

function preview(page: Page): Frame {
  const frame = page.frame({ name: 'storybook-preview-iframe' });
  assert.ok(frame, 'no preview iframe');
  return frame;
}

/** Waits until focus is on the toolbar button, which happens a moment after closing. */
const focusOnButton = (page: Page, name: RegExp) =>
  page.waitForFunction(
    (source) =>
      new RegExp(source).test(document.activeElement?.getAttribute('aria-label') ?? ''),
    name.source,
    { timeout: 5000 },
  );

const TOOL = /^Cascade disco/;
const bodyColor = (page: Page, color: string, is = true) =>
  preview(page).waitForFunction(
    ([expected, wanted]) =>
      (getComputedStyle(document.body).color === expected) === wanted,
    [color, is] as const,
    { timeout: 5000 },
  );
const MAGENTA = 'rgb(255, 0, 255)';

/** How often the body's colour changes in the preview during `ms`. */
const colourChanges = (page: Page, ms: number) =>
  preview(page).evaluate(
    (duration) =>
      new Promise<number>((resolve) => {
        let last = getComputedStyle(document.body).color;
        let count = 0;
        const start = performance.now();
        const timer = setInterval(() => {
          const now = getComputedStyle(document.body).color;
          if (now !== last) {
            count++;
            last = now;
          }
          if (performance.now() - start >= duration) {
            clearInterval(timer);
            resolve(count);
          }
        }, 10);
      }),
    ms,
  );

for (const type of [chromium, firefox, webkit]) {
  test(`the toolbar and popover work in the manager (${type.name()})`, async () => {
    await withBrowser(type, async (browser) => {
      const page = await openManager(browser, 'cascade-disco-sample--untouched');
      const button = page.getByRole('button', { name: TOOL });
      assert.equal(await button.getAttribute('aria-label'), 'Cascade disco');

      // A switch in the popover reaches the story, the button and the address.
      await button.click();
      await page.getByRole('checkbox', { exact: true, name: 'color' }).click();
      await bodyColor(page, MAGENTA);
      await page
        .getByRole('button', { exact: true, name: 'Cascade disco (active)' })
        .waitFor();
      await page.waitForURL(/cascadeDisco\.properties\.color\.on:!true/);

      // Escape closes the popover and gives focus back to the button.
      await page.keyboard.press('Escape');
      await page.getByRole('checkbox', { exact: true, name: 'color' }).waitFor({
        state: 'detached',
      });
      await focusOnButton(page, TOOL);

      // Reset and undo go through Storybook's globals.
      await button.click();
      await page.getByRole('button', { name: 'Reset to defaults' }).click();
      await bodyColor(page, MAGENTA, false);
      await page.getByRole('button', { name: 'Undo reset' }).click();
      await bodyColor(page, MAGENTA);

      // The hint about a variable comes from the preview, on request. The sample story
      // uses --brand-color and never sets it.
      await page.getByRole('button', { name: /^Custom variables / }).click();
      const name = page.getByRole('textbox', { name: 'New variable name, without --' });
      await name.fill('brand-color');
      await name.press('Enter');
      await page.getByText(/--brand-color has no value in this story/).waitFor();
      const value = page.getByRole('textbox', { name: 'New value for --brand-color' });
      await value.fill('rgb(1, 2, 3)');
      await value.press('Enter');
      await preview(page).waitForFunction(
        () =>
          getComputedStyle(document.body).getPropertyValue('--brand-color').trim() ===
          'rgb(1, 2, 3)',
      );

      // `disable: true` hides the button.
      const disabled = await openManager(
        browser,
        'cascade-disco-sample--disabled-by-parameter',
      );
      assert.equal(await disabled.getByRole('button', { name: TOOL }).count(), 0);
    });
  });
}

for (const type of [chromium, firefox, webkit]) {
  test(`the animation keeps to the speed limits (${type.name()})`, async () => {
    await withBrowser(type, async (browser) => {
      const page = await openManager(browser, 'cascade-disco-sample--untouched');
      await page.getByRole('button', { name: TOOL }).click();
      await page.getByRole('checkbox', { exact: true, name: 'color' }).click();
      await bodyColor(page, MAGENTA);

      // The speed limits, measured in the story. Speed 9 runs at 3 changes per second
      // until the user confirms, and again while the system asks for reduced motion.
      // A busy machine drops timer ticks but never adds any, so the limits are checked
      // from above only. "Confirmed" has to beat the limit to show the checkbox works.
      await page.getByRole('checkbox', { name: 'Animate values' }).click();
      const speed = page.getByRole('textbox', { name: /^Speed/ });
      await speed.fill('9');
      await speed.press('Enter');
      await page.getByText(/Running at 3 changes per second/).waitFor();
      await page.waitForTimeout(400);
      const limited = await colourChanges(page, 2000);
      assert.ok(limited <= 8, `unconfirmed: ${limited} changes in 2 s`);
      await page
        .getByRole('button', { exact: true, name: 'Cascade disco (active, animating)' })
        .waitFor();

      await page.getByRole('checkbox', { name: /Allow more than 3 changes/ }).click();
      await page.waitForTimeout(400);
      const fast = await colourChanges(page, 2000);
      assert.ok(fast > 8 && fast <= 20, `confirmed: ${fast} changes in 2 s`);

      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page
        .getByText(/Faster is not available while your system/)
        .first()
        .waitFor();
      await page.waitForTimeout(400);
      const reduced = await colourChanges(page, 2000);
      assert.ok(reduced <= 8, `reduced motion: ${reduced} changes in 2 s`);
    });
  });
}

/** Turns on color, then the animation at the given speed (3 or less). */
async function animateColor(page: Page, speed: string): Promise<void> {
  await page.getByRole('button', { name: TOOL }).click();
  await page.getByRole('checkbox', { exact: true, name: 'color' }).click();
  await bodyColor(page, MAGENTA);
  const field = page.getByRole('textbox', { name: /^Speed/ });
  await field.fill(speed);
  await field.press('Enter');
  await page.getByRole('checkbox', { name: 'Animate values' }).click();
  await page
    .getByRole('button', { exact: true, name: 'Cascade disco (active, animating)' })
    .waitFor();
}

for (const type of [chromium, firefox, webkit]) {
  test(`rendering the story again keeps the animation going (${type.name()})`, async () => {
    await withBrowser(type, async (browser) => {
      const page = await openManager(browser, 'cascade-disco-sample--untouched');
      await animateColor(page, '3');
      await page.waitForTimeout(400);
      // Storybook runs `beforeEach` again on every render, such as a change in
      // Controls. That must neither move the animation back to the start (more colour
      // changes than the speed allows) nor add another cleanup each time.
      const cleanups = () =>
        preview(page).evaluate(
          (id) =>
            (
              window as unknown as {
                // biome-ignore lint/style/useNamingConvention: Storybook's own global
                __STORYBOOK_PREVIEW__: {
                  storyStoreValue: { cleanupCallbacks: Record<string, unknown[]> };
                };
              }
            ).__STORYBOOK_PREVIEW__.storyStoreValue.cleanupCallbacks[id]?.length ?? 0,
          STORY,
        );
      const before = await cleanups();
      const rerendering = preview(page).evaluate(
        async ({ id, ms }) => {
          const channel = (
            window as unknown as {
              // biome-ignore lint/style/useNamingConvention: Storybook's own global
              __STORYBOOK_ADDONS_CHANNEL__: {
                emit(event: string, payload: unknown): void;
              };
            }
          ).__STORYBOOK_ADDONS_CHANNEL__;
          const start = performance.now();
          for (let count = 0; performance.now() - start < ms; count++) {
            channel.emit('updateStoryArgs', { storyId: id, updatedArgs: { count } });
            await new Promise((resolve) => setTimeout(resolve, 50));
          }
        },
        { id: STORY, ms: 2000 },
      );
      const changes = await colourChanges(page, 2000);
      await rerendering;
      assert.ok(changes <= 7, `${changes} changes in 2 s at 3 per second`);
      assert.equal(await cleanups(), before);
    });
  });
}

for (const type of [chromium, firefox, webkit]) {
  test(`a new speed does not restart the animation (${type.name()})`, async () => {
    await withBrowser(type, async (browser) => {
      const page = await openManager(browser, 'cascade-disco-sample--untouched');
      await animateColor(page, '3');
      await page.waitForTimeout(400);
      // A new speed carries on from the current values, a whole step after the last
      // change: going back to the start each time would add changes.
      const field = page.getByRole('textbox', { name: /^Speed/ });
      const counting = colourChanges(page, 2000);
      for (let index = 0; index < 5; index++) {
        await field.fill(index % 2 === 0 ? '2.9' : '3');
        await field.press('Enter');
        await page.waitForTimeout(400);
      }
      const changes = await counting;
      assert.ok(changes <= 7, `${changes} changes in 2 s at 3 per second`);
      assert.ok(changes >= 2, `${changes} changes in 2 s: the animation stopped`);
    });
  });
}

for (const type of [chromium, firefox, webkit]) {
  test(`nothing to animate: no timer, and the toolbar says so (${type.name()})`, async () => {
    await withBrowser(type, async (browser) => {
      const page = await browser.newPage();
      // Counts rules written in the preview.
      await page.addInitScript(() => {
        const state = window as unknown as { __rulesWritten: number };
        state.__rulesWritten = 0;
        const insert = CSSStyleSheet.prototype.insertRule;
        CSSStyleSheet.prototype.insertRule = function (
          this: CSSStyleSheet,
          ...args: Parameters<CSSStyleSheet['insertRule']>
        ) {
          state.__rulesWritten++;
          return insert.apply(this, args);
        };
      });
      await page.goto(`${storybook.url}/?path=/story/${STORY}`);
      await page.getByRole('button', { name: TOOL }).click();
      // Only form control inheritance: active, but no value can change.
      await page.getByRole('button', { name: /^Form controls / }).click();
      await page.getByRole('checkbox', { name: 'Form control inheritance' }).click();
      await page
        .getByRole('button', { exact: true, name: 'Cascade disco (active)' })
        .waitFor();
      const field = page.getByRole('textbox', { name: /^Speed/ });
      await field.fill('3');
      await field.press('Enter');
      await page.getByRole('checkbox', { name: 'Animate values' }).click();
      await page.getByText(/^Nothing to animate/).waitFor();
      await page.waitForTimeout(300);
      const written = () =>
        preview(page).evaluate(
          () => (window as unknown as { __rulesWritten: number }).__rulesWritten,
        );
      const before = await written();
      await page.waitForTimeout(1500);
      assert.equal((await written()) - before, 0, 'rules written with nothing to move');
      assert.equal(
        await page.getByRole('button', { name: /animating/ }).count(),
        0,
        'the toolbar says animating',
      );
    });
  });
}

// A narrow, short window, as on a phone or at high browser zoom.
const NARROW = { height: 480, width: 320 };

for (const type of [chromium, firefox, webkit]) {
  test(`the popover fits a narrow window (${type.name()})`, async () => {
    await withBrowser(type, async (browser) => {
      const page = await openManager(browser, 'cascade-disco-sample--untouched', NARROW);
      await page.getByRole('button', { name: TOOL }).click();
      const panel = page
        .getByRole('heading', { level: 2, name: 'Cascade disco' })
        .locator('..');
      await panel.waitFor();
      const box = await panel.boundingBox();
      assert.ok(box, 'the popover has no box');
      const where = JSON.stringify(box);
      assert.ok(box.x >= 0 && box.x + box.width <= NARROW.width, `too wide: ${where}`);
      assert.ok(box.y >= 0 && box.y + box.height <= NARROW.height, `too tall: ${where}`);
      // The page itself did not grow a horizontal scrollbar.
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        true,
      );

      // What does not fit is reached by scrolling inside the popover: the last control
      // can be brought into view and used.
      const reset = page.getByRole('button', { name: 'Reset to defaults' });
      await reset.scrollIntoViewIfNeeded();
      const resetBox = await reset.boundingBox();
      assert.ok(resetBox, 'the reset button has no box');
      assert.ok(
        resetBox.x >= 0 &&
          resetBox.x + resetBox.width <= NARROW.width &&
          resetBox.y >= 0 &&
          resetBox.y + resetBox.height <= NARROW.height,
        `the reset button is outside the window: ${JSON.stringify(resetBox)}`,
      );
      await reset.click();
    });
  });
}

for (const type of [chromium, firefox, webkit]) {
  test(`changes made before the preview answers are all kept (${type.name()})`, async () => {
    await withBrowser(type, async (browser) => {
      const page = await openManager(browser, 'cascade-disco-sample--untouched');
      await page.getByRole('button', { name: TOOL }).click();
      await page.getByRole('checkbox', { exact: true, name: 'color' }).waitFor();
      // Two changes in one go: the second starts before the first has come back from
      // the preview.
      await page.evaluate(() => {
        for (const label of document.querySelectorAll('label')) {
          if (['color', 'font-size'].includes(label.textContent ?? '')) {
            label.querySelector('input')?.click();
          }
        }
      });
      // Both at once, not one after the other.
      await page.waitForURL(
        /^(?=.*properties\.color\.on:!true)(?=.*properties\.font-size\.on:!true)/,
        {
          timeout: 5000,
        },
      );
    });
  });
}

for (const type of [chromium, firefox, webkit]) {
  test(`two quick toggles are not lost (${type.name()})`, async () => {
    await withBrowser(type, async (browser) => {
      const page = await openManager(browser, 'cascade-disco-sample--untouched');
      await page.getByRole('button', { name: TOOL }).click();
      for (const [role, name, start] of [
        ['checkbox', 'color', false],
        ['checkbox', 'Animate values', false],
        ['switch', 'Apply Cascade disco', true],
      ] as const) {
        const toggle = page.getByRole(role, { exact: true, name });
        assert.equal(await toggle.isChecked(), start);
        // Both clicks before the first write can come back from the preview: the
        // second must undo the first, not repeat it.
        await toggle.evaluate((control: HTMLElement) => {
          control.click();
          control.click();
        });
        await page.waitForTimeout(1000);
        assert.equal(await toggle.isChecked(), start, name);
      }
    });
  });
}

for (const type of [chromium, firefox, webkit]) {
  test(`the toolbar listens to reduced motion once (${type.name()})`, async () => {
    await withBrowser(type, async (browser) => {
      const page = await browser.newPage();
      // Counts listeners added to the reduced motion query in the manager (not in the
      // preview iframe, which has its own).
      await page.addInitScript(() => {
        if (window !== window.top) {
          return;
        }
        const state = window as unknown as { __motionListeners: number };
        state.__motionListeners = 0;
        const add = MediaQueryList.prototype.addEventListener;
        MediaQueryList.prototype.addEventListener = function (
          this: MediaQueryList,
          ...args: Parameters<MediaQueryList['addEventListener']>
        ) {
          if (this.media.includes('reduced-motion')) {
            state.__motionListeners++;
          }
          add.apply(this, args);
        };
      });
      await page.goto(`${storybook.url}/?path=/story/${STORY}`);
      await page.getByRole('button', { name: TOOL }).click();
      const color = page.getByRole('checkbox', { exact: true, name: 'color' });
      const before = await page.evaluate(
        () => (window as unknown as { __motionListeners: number }).__motionListeners,
      );
      // Each click renders the toolbar again, twice (the write, then the global back).
      for (let index = 0; index < 4; index++) {
        await color.click();
        await page.waitForURL(
          index % 2 === 0
            ? /properties\.color\.on:!true/
            : /properties\.color\.on:!false/,
        );
      }
      const added = await page.evaluate(
        () => (window as unknown as { __motionListeners: number }).__motionListeners,
      );
      assert.equal(added - before, 0, `${added - before} listeners added on re-renders`);
    });
  });
}

for (const type of [chromium, firefox, webkit]) {
  test(`the button waits for the preview (${type.name()})`, async () => {
    await withBrowser(type, async (browser) => {
      // Hold the preview back, so that the manager is ready long before it. A change
      // made then would go nowhere, so the button must not be there yet.
      const page = await browser.newPage();
      const { promise: held, resolve: release } = Promise.withResolvers<void>();
      await page.route('**/iframe.html*', async (route) => {
        await held;
        await route.continue();
      });
      await page.goto(`${storybook.url}/?path=/story/${STORY}`);
      // Storybook's own tool is there, so the addon's would be too, if it did not wait.
      await page.getByRole('button', { name: 'Reload story' }).waitFor();
      assert.equal(await page.getByRole('button', { name: TOOL }).count(), 0);

      release();
      await page.getByRole('button', { name: TOOL }).click();
      await page.getByRole('checkbox', { exact: true, name: 'color' }).click();
      await bodyColor(page, MAGENTA);
    });
  });
}
