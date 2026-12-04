# Changelog

## 1.0.0

First release. The shape of the `cascadeDisco` global follows semantic
versioning: an incompatible change comes with a new major version.

- Works with Storybook 10 (10.3 or later) and Storybook 11.
- Toolbar button and popover with a master switch (on by default) and a checkbox
  for each of 19 built-in inherited CSS properties (all off by default), each
  with a list of extreme values, an active value and a Page value.
- Custom CSS variables with free-text values, checked as you type and applied on
  Enter or when you leave the field. Values that load a file (`url()`,
  `image-set()` and the like), values that could reach another site, and control
  characters are not accepted. A link and the popover hold at most 50 variables,
  20 values each, 100 characters per name and 500 per value.
- Form control inheritance: makes buttons, inputs, selects and textareas inherit
  from `<body>`.
- Animation of the values: sequential or all at once, 1 change per second by
  default, always off when Storybook loads, never restored from a link. More
  than 3 changes per second need a confirmation, which is not available with
  reduced motion; the maximum is 10.
- Reset to defaults, with undo.
- An empty list of values is stored as `null`, because Storybook's URL format
  drops empty lists.
- Settings live in the `cascadeDisco` global (shareable by URL); per-story
  defaults and opt-out through `parameters.cascadeDisco`.
