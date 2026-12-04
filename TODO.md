# TODO

What is still open before the first release (1.0.0), and what is worth knowing
that the code does not say. Finished items are in the git history.

## Package and release

- [ ] Create the repository `Timpii/storybook-addon-cascade-disco` on GitHub.
      `package.json` already has `repository`, `bugs`, `homepage` and
      `storybook.icon` (the raw URL of `icon.png` on `main`). Re-export
      `icon.png` from `icon-hq.svg` if that changes; `icon.svg` stays the 14×14
      toolbar glyph.
- [ ] GitHub settings, by hand, before the repository is public: rulesets,
      security and Actions settings, pull requests from collaborators only, the
      `npm` environment, and trusted publishing after the first release (see
      _GitHub and CI_ in the plan). The files are in since 2026-12-03:
      `.github/` (CI with gitleaks and zizmor, weekly Storybook versions,
      Scorecard, release, Dependabot, issue forms), `CONTRIBUTING.md`,
      `SECURITY.md`, and `tsconfig.sb11.json` and `tsconfig.test.sb11.json` for
      the type check on Storybook 11.
- [ ] Take a hero screenshot or GIF (the animation) for the README (the CI, npm
      version and license badges are in).
- [ ] Publish (`npm run release`, two-factor), tag `v1.0.0`, then check the
      catalog with `npm view storybook-addon-cascade-disco --json`.

## Not tested

- [ ] Safari itself. Playwright's WebKit is in the test runs, but it is not
      Safari.
- [ ] A screen reader: the live region that announces adding, removing, reset
      and undo has never been heard.
- [ ] In the manager: docs pages, switching stories. (Checked by hand: the dark
      theme on 2026-11-16 in Chromium, the light theme on 2026-11-17 in Firefox;
      contrast measured, see below.)
- [ ] That screen readers read a field's notes (`aria-description`) and errors
      (`aria-errormessage`). The tests only check the computed names
      (2026-11-19).
- [ ] Other Storybook versions in CI: `storybook-versions.yml` (10.3 to 10.5
      with TypeScript 5, the latest 10 and 11, and `next`) is written but has
      not run on GitHub yet. Its steps passed locally for 10.3 and 11 on
      2026-12-03 (10.3 needs `--legacy-peer-deps`: older
      `@storybook/addon-vitest` wants an older Vitest).

## Decisions

- `CHANGELOG.md` is not in the 1.0.0 package (`files` is only `dist`).
- The Panel stories stay in Storybook's light theme only: no dark copies or
  theme switch. Both themes are checked by axe in the manager instead
  (`e2e/a11y.test.ts`, since 2026-11-19), and were checked by hand (see "Not
  tested").
- Stock Storybook UI wherever possible (the user, 2026-11-19, for all three
  addons): no backgrounds of the addon's own in the popover; `e2e/a11y.test.ts`
  checks that only the stock form fields and buttons paint one.
- The master switch is Storybook's `ToggleButton` in its default look (small,
  outlined), like the other two addons; action and fold buttons are `Button`. A
  pressed `ToggleButton` is 4.2 to 4.4:1 in the light theme (stock styling):
  accepted, and allowed by the axe test (2026-11-19).
- Everything else that is on or off (each property and variable, form control
  inheritance, animation) is a stock `Form.Checkbox` with its name as its label,
  as in storybook-addon-text-settings (the user, 2026-12-03; a `ToggleButton`
  read as a label and showed on and off only by colour). With the master switch
  off the checkboxes are `disabled`, so Tab skips them. Stock `Form.Select`
  fails axe on its own: see "Storybook's manager and preview".
- The peer range is `^10.3.0 || ^11.0.0`, the same in all three addons (11 added
  on 2026-12-03). The source is developed and type checked against the latest
  10.x and keeps importing `storybook/theming` (see "Storybook versions").
- No keyboard shortcuts, in either addon. `api.setAddonShortcut` overwrites the
  user's stored keys with the addon's default on every load.
- No second way to stop the animation (such as a click on the icon), for now.
- Flashing is limited by counting changes, not by judging contrast or area.
- The catalog category keyword stays `test`.
- TypeScript stays at 7 (see "Storybook versions" below for what that rules
  out).
- A bare `npm publish` is not guarded: `.npmrc` switches lifecycle scripts off.
  Use `npm run release`.

## Worth knowing

### Storybook versions

- Tried on 2026-11-13 in a copy of the repo: 10.1.0, 10.1.11, 10.2.19, 10.3.6,
  10.4.6 and 10.5.10. The unit tests and `npm run test:e2e` pass on all of them,
  in Chromium, Firefox and WebKit. The Vitest story run was not part of it: its
  addon is tied to one Storybook version.
- 10.3.0 is the first version whose `PopoverProvider` has the `ariaLabel` prop,
  which gives the popover its accessible name. On 10.1 and 10.2 the source does
  not type check and the popover has no name of its own, so the peer range
  starts at 10.3 (2026-11-17).
- Storybook 10.3 to 10.5 do not render any story with TypeScript 7 installed:
  the React preset loads `react-docgen-typescript`, which crashes. Developing
  against those versions needs TypeScript 5.
- Storybook 11.0.1 (2026-12-03), in a copy with `storybook` and the
  `@storybook/*` packages at 11.0.1: the unit tests, the type check and
  `npm run test:e2e` pass (unit 72, e2e 54), in Chromium, Firefox and WebKit.
  What 11 changed:
  - `storybook/theming` gives TypeScript and Node only `create` and `themes`
    (its `types` condition comes first); the manager and browser bundlers still
    get `styled` and the rest. `storybook/theming/emotion` has everything but
    does not exist in 10. So the source keeps `storybook/theming`, and on 11 the
    check type checks with `paths` pointing it at `dist/theming/emotion.d.ts`
    and runs the Node tests with `node --conditions=browser`.
  - `match` no longer gets `tabId`: `src/story-view.ts` reads it without either
    version's types.
  - Sidebar items have a generated element id; `data-item-id` holds the story id
    in both versions.
  - `BROWSER_TARGETS` dropped Opera (chrome147, edge150, firefox152, safari26.5,
    ios26.5); a known CSS gap for a browser that is not a target is not judged.
  - The CLI ignores `--no-open`; use `BROWSER=none storybook dev --ci`.

### `npx storybook add`

- Checked on 2026-11-16 with Storybook 10.6.7, from a local registry (Verdaccio)
  with the built package, in a new React and Vite project, once with a plain
  `preview.ts` and once with CSF factories (`definePreview`). It installs
  `storybook-addon-cascade-disco@^<latest>`, adds the name to `addons` in
  `main.ts`, and with CSF factories adds
  `import * as … from 'storybook-addon-cascade-disco/preview'` to
  `definePreview`'s `addons`. Both projects built, type checked, and the addon
  worked in Chromium (toolbar button, popover, rules in the story from a link).
  The postinstall step runs only for Storybook's own addons.

### Storybook's manager and preview

- Stock `Form.Select` puts a `<button>` inside the `<select>` (Chromium's
  customizable select). axe calls it too small in Chromium and nameless in
  Firefox, and cannot decide the select's contrast in any engine. Accepted as a
  limitation of the stock component (2026-11-19); `e2e/a11y.test.ts` skips just
  those parts.
- axe 4.14 skips everything inside the popover unless the scan changes the
  manager first: Storybook's `<html>` has `overflow: hidden` and no height, and
  the light popover is translucent over the preview iframe. `e2e/a11y.test.ts`
  says how it works around both (2026-11-19).
- `npm run storybook` does not hot-reload the manager (toolbar and popover):
  restart it after changing them. The preview reloads by itself.
- On a hot reload of the preview, the old module removes its channel listeners
  in `hot.dispose`; they used to pile up, one more per reload (found 2026-11-19
  by `npm run check:hmr`, which is run by hand, as in
  storybook-addon-image-resolution).
- Storybook runs `beforeEach` again on every render of a story (a change in
  Controls or in another toolbar global), not only when it mounts, and keeps
  every cleanup it returns until the story is torn down (`StoryRender.render` in
  `storybook/dist/preview/runtime.js`, 10.6.7). `beforeEach` used to write the
  rules at their active values each time, which moved a running animation back
  to its start on every keystroke in Controls (colour changes the speed limit
  did not count), and piled up one cleanup per render. It now writes only
  settings that are not applied yet and registers one cleanup per story (found
  2026-11-23; the e2e test "rendering the story again keeps the animation
  going").
- The popover is only themed in the toolbar. The Panel stories wrap it in the
  light theme themselves, so dark mode can only be checked there.
- In the dev Storybook, a story's `play` check can fail because of your own
  toolbar settings (e.g. `Untouched` expects no style element). The test runs
  start clean.
- Storybook's `negativeText` and `warningText` are the same in both themes and
  fall to 3.08:1 on the dark popover. `ui.ts` uses its plain `negative` and
  `warning` there (measured 2026-11-16: errors 5.55:1 light, 4.94:1 dark;
  warnings 5.54:1 and 7.47:1).

- `updateGlobals` only sends the change to the preview. The manager's `globals`
  change when the preview sends them back, a moment later. A second change built
  on the rendered globals before then undid the first, so the manager builds on
  its own newest write (`src/latest.ts`). An e2e test makes two changes at once
  to keep it that way.
- For the same reason a switch or checkbox flips the newest state, not the
  rendered one: two quick clicks on one switch used to repeat the first change
  instead of undoing it (found 2026-11-19, as in
  storybook-addon-image-resolution). The animation checkbox, kept in addon
  state, works the same way. An e2e test clicks twice at once ("two quick
  toggles are not lost").
- Value edits are changes too (add, remove or replace one value, a value or the
  Page value on or off, the active value), applied to the newest state the same
  way. They used to send the whole list as the popover showed it, so unticking
  two values quickly brought the first back, and a removal right after an edit
  undid the edit (found 2026-11-23). The `QuickValueEdits` story delays what the
  popover shows, like the round trip.
- Before the preview has loaded, `updateGlobals` goes nowhere and the preview's
  first globals replace the change, so the toolbar button appears only once
  `previewInitialized` is set (an e2e test holds the preview back to check).
  That flag never goes back to false: a change made while the preview iframe
  reloads as a whole (for example after a change to `.storybook/preview.ts`) can
  still be lost.
- Storybook's URL format only lets keys and strings made of `[a-zA-Z0-9 _-]`
  through (plus numbers, booleans, `null`, dates and simple colours); anything
  else in a global is dropped from the link.
- The popover's rows are remounted on reset and undo, to clear half-typed text.
  Which sections and rows are open is kept in `Panel`, above them, so they stay
  open (they used to fold up on every reset). A test that holds a field from
  before a reset holds a detached element: look fields up again.

### Tests

- Vitest runs a decorator's effects before `play`; Storybook itself runs them
  after it. A story can pass in one and fail in the other, which is why
  `npm run test:e2e` runs every story again in the built Storybook.
- `userEvent.clear` followed by `type` leaves the old text in a built Storybook,
  in fields whose first value came from React. The stories use a `retype`
  helper. Typing by a real user is not affected.
- The manager tests depend on Storybook's own UI, so a Storybook upgrade can
  break them without the addon being wrong.
- The speed-limit test counts colour changes over two seconds. The limits are
  checked from above only, which slowness cannot fail. The lower bounds (more
  than 8 changes with the confirmation; at least 2 while the speed changes, in
  "a new speed does not restart the animation") could fail on a badly starved
  machine.
- The speed field used to send every keystroke (typing 2.75 sent 2, 2.7 and
  2.75), and each new speed restarted the animation from its active values, a
  colour change the speed limit did not count. It is used on Enter or blur now,
  and the preview keeps the animation's state and waits a whole interval after
  the last change (found 2026-11-23).
- After a Playwright update, install its browsers by hand
  (`npx playwright install chromium firefox webkit`): `.npmrc` switches install
  scripts off, so they don't download by themselves.
- WebKit needs system libraries (`sudo npx playwright install-deps webkit`).
  After an Ubuntu release upgrade the cached build is for the old release:
  `npx playwright install --force webkit`.

### Limits of the checks in the code

- Values from a link that load a file or could reach another site are recognised
  from their text, not by parsing CSS (`refusal` in `src/css-value.ts`). It is
  strict: a plain string with `//` or `url(` in it is refused too. Parameter
  defaults are not checked, and neither is a value in the global that the
  defaults give the same variable (the user edited that variable; the whole list
  is written). They used to be checked and counted like a link's, so editing
  such a variable silently dropped its `url()` values and cut it to 20 (found
  2026-11-23). The popover still refuses such a value when it is typed. A plain
  string that a project's own CSS passes to `src(var(--x))` can still load from
  the story's own site. Escapes are resolved as the CSS syntax spec says,
  including line continuations in strings (`"h\⏎ttps:host"` is `https:host`,
  which reaches another site from an `http` page). `test/css-value.test.ts`
  checks generated values against Node's URL parser, and `e2e/css-value.test.ts`
  against Chromium, Firefox and WebKit on http and https.
- The hint about where a variable has a value looks at up to 5000 elements and
  not into shadow roots.
- Storybook's URL format has no empty list, so an empty `values` list is stored
  as `null`.
- The popover is modal: a click outside only closes it and never reaches another
  control, and Tab stays inside.
