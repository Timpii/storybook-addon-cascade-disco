import { definePreviewAddon } from 'storybook/internal/csf';
import * as addonAnnotations from './preview.ts';
import type { CascadeDiscoInput, CascadeDiscoParameters } from './settings.ts';

export type {
  CascadeDiscoInput,
  CascadeDiscoParameters,
  ItemInput,
} from './settings.ts';

/** Types for CSF factories: `definePreview({ addons: [cascadeDisco()] })`. */
export default function cascadeDisco() {
  return definePreviewAddon<{
    parameters: { cascadeDisco?: CascadeDiscoParameters };
    globals: { cascadeDisco?: CascadeDiscoInput };
  }>(addonAnnotations);
}
