import { refusal } from './css-value.ts';
import { MAX_NAME_LENGTH, VARIABLE_NAME } from './settings.ts';

export interface NameCheck {
  error?: string;
  /** The name to use, without `--`. */
  name: string;
  /** The user typed a `--` prefix, which was removed. */
  strippedPrefix: boolean;
}

export function checkName(raw: string, existing: readonly string[] = []): NameCheck {
  let name = raw.trim();
  const strippedPrefix = name.startsWith('--');
  if (strippedPrefix) {
    name = name.slice(2);
  }
  if (name === '') {
    return { error: 'Enter a name.', name, strippedPrefix };
  }
  if (name.length > MAX_NAME_LENGTH) {
    return { error: `Use at most ${MAX_NAME_LENGTH} characters.`, name, strippedPrefix };
  }
  if (!VARIABLE_NAME.test(name)) {
    return {
      error: 'Use letters, digits, "-" and "_"; no spaces or other punctuation.',
      name,
      strippedPrefix,
    };
  }
  if (existing.includes(name)) {
    return { error: `--${name} is already in the list.`, name, strippedPrefix };
  }
  return { name, strippedPrefix };
}

/** Returns an error message, or undefined when the value is fine. */
export function checkValue(
  text: string,
  existing: readonly string[] = [],
): string | undefined {
  const value = text.trim();
  if (value === '') {
    return 'Enter a value.';
  }
  if (existing.includes(value)) {
    return 'This value is already in the list.';
  }
  const refused = refusal(value);
  if (refused) {
    return refused;
  }
  if (typeof document !== 'undefined') {
    // The browser is the judge: set it on a scratch declaration and read it back.
    const scratch = document.createElement('div').style;
    scratch.setProperty('--cascade-disco-check', value);
    if (scratch.getPropertyValue('--cascade-disco-check') === '') {
      return 'The browser does not accept this as a CSS value.';
    }
  }
  return undefined;
}
