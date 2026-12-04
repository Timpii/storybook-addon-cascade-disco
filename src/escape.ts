// Free text in the global is escaped so that it passes Storybook's URL check (only
// [a-zA-Z0-9 _-] in strings) and never looks like a number. Each byte outside
// [a-zA-Z0-9 -] becomes "_" plus two hex digits. The first character is escaped unless
// it is a letter.

const SAFE = /[A-Za-z0-9 -]/;
const LETTER = /[A-Za-z]/;
const ESCAPED = /^(?:[A-Za-z0-9 -]|_[0-9a-fA-F]{2})*$/;

export function escapeText(text: string): string {
  let out = '';
  let first = true;
  for (const byte of new TextEncoder().encode(text)) {
    const char = String.fromCharCode(byte);
    const keep = byte < 128 && (first ? LETTER.test(char) : SAFE.test(char));
    out += keep ? char : `_${byte.toString(16).padStart(2, '0')}`;
    first = false;
  }
  return out;
}

/** Returns undefined when the text is not valid escaped text. */
export function unescapeText(text: string): string | undefined {
  if (!ESCAPED.test(text)) {
    return undefined;
  }
  // Each "_" starts a byte, as "%" does in a URL. Invalid UTF-8 throws, and unlike
  // TextDecoder this keeps a leading byte order mark.
  try {
    return decodeURIComponent(text.replaceAll('_', '%'));
  } catch {
    return undefined;
  }
}
