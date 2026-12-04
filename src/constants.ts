export const ADDON_ID = 'storybook-addon-cascade-disco';
export const GLOBAL_KEY = 'cascadeDisco';
export const PARAM_KEY = 'cascadeDisco';
export const STYLE_ID = 'storybook-addon-cascade-disco';

/** The media query for the system's reduced motion setting. */
export const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/** Manager to preview: the animation settings. */
export const ANIMATION_EVENT = `${ADDON_ID}/animation`;
/** Preview to manager: ask for the animation settings again. */
export const REQUEST_ANIMATION_EVENT = `${ADDON_ID}/request-animation`;
/** Preview to manager: custom variables that have no value in the story. */
export const VARIABLES_INFO_EVENT = `${ADDON_ID}/variables-info`;
/**
 * Manager to preview: look where these variables have a value. Only asked while the
 * popover is open, because looking can mean going through the story's elements.
 */
export const REQUEST_VARIABLES_INFO_EVENT = `${ADDON_ID}/request-variables-info`;

export interface VariablesInfoRequest {
  /** Names without `--`. */
  names: string[];
}

/** Preview to manager: where the custom variables have no value. */
export interface VariablesInfo {
  /**
   * Names of variables that have no value on `<body>` but are set on an element inside
   * it: a value on the body does not reach that element or what is inside it.
   */
  elsewhere: string[];
  /** Names (without `--`) of variables that have no value anywhere in the current story. */
  empty: string[];
}
