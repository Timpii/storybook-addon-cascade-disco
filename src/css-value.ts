// Checks on the text of a CSS value that need no browser.

/**
 * CSS's own first step: "\r\n", "\r" and "\f" become "\n", and NUL becomes U+FFFD.
 * See https://drafts.csswg.org/css-syntax/#input-preprocessing
 */
function preprocess(text: string): string {
  return text.replaceAll(/\r\n?|\f/g, '\n').replaceAll('\0', '�');
}

/** Brackets and quotes are balanced, with no comment or statement characters. */
export function isBalanced(input: string): boolean {
  const text = preprocess(input);
  if (text.includes('/*') || text.includes('*/')) {
    return false;
  }
  const closers: string[] = [];
  const pairs: Record<string, string> = { '(': ')', '[': ']' };
  let quote: string | undefined;
  for (let i = 0; i < text.length; i++) {
    const char = text.charAt(i);
    if (quote) {
      if (char === '\\') {
        i++;
      } else if (char === quote) {
        quote = undefined;
      } else if (char === '\n') {
        return false;
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
    } else if (char === ';' || char === '{' || char === '}') {
      return false;
    } else if (char === '\\') {
      i++;
    } else if (pairs[char]) {
      closers.push(pairs[char] as string);
    } else if ((char === ')' || char === ']') && closers.pop() !== char) {
      return false;
    }
  }
  return quote === undefined && closers.length === 0;
}

/**
 * Replaces CSS escapes (`\75`, `\/`) with the characters they stand for, as a CSS parser
 * reads them. A backslash before a line break is removed with it: inside a string that
 * continues the line, and anywhere else CSS rejects it, so nothing loads.
 * See https://drafts.csswg.org/css-syntax/#consume-escaped-code-point
 */
export function unescapeCss(text: string): string {
  return preprocess(text).replaceAll(
    /\\(?:([0-9a-fA-F]{1,6})[ \t\n]?|(\n)|(.))/gsv,
    (_, hex?: string, _lineBreak?: string, char?: string) => {
      if (hex === undefined) {
        return char ?? '';
      }
      const code = Number.parseInt(hex, 16);
      const isSurrogate = code >= 0xd800 && code <= 0xdfff;
      return code === 0 || isSurrogate || code > 0x10ffff
        ? '�'
        : String.fromCodePoint(code);
    },
  );
}

/**
 * Whether a value could make the page load something from another site, such as
 * `url(//host/x)` or `image-set("https://host/x" 1x)`. A story may use the variable in a
 * `background`, and the settings can come from a link somebody else wrote.
 *
 * The check is on the text, not on real CSS parsing, so it is strict: `//` or a network
 * scheme anywhere in the value counts, also inside a plain string. Relative addresses
 * and `data:` are fine. {@link loadsFile} refuses the functions that load; this still
 * matters for plain strings, which the project's own CSS could pass to `src(var(--x))`
 * or `image-set(var(--x) 1x)`.
 */
export function loadsFromOtherSite(text: string): boolean {
  // Read it the way a URL parser would: escapes resolved, "\" as "/", no tabs or
  // line breaks.
  const plain = unescapeCss(text)
    .replaceAll(/[\t\n\r\f]/g, '')
    .replaceAll('\\', '/')
    .toLowerCase();
  return plain.includes('//') || /(?:^|[^a-z0-9+.-])(?:https?|wss?|ftp):/.test(plain);
}

/** The longest value a link or the popover may set. */
export const MAX_VALUE_LENGTH = 500;

/**
 * CSS functions that load a file: their addresses (or strings, in `image-set()` and
 * `image()`) are fetched, also from the story's own site, with the viewer's cookies.
 */
const LOADING_FUNCTION =
  /(?<![\-\w\u0080-\u{10ffff}])(?:-webkit-|-moz-)?(?:url|src|image|image-set|cross-fade)\(/iv;

/** Whether a value uses a function that loads a file, such as `url()` or `image-set()`. */
export function loadsFile(text: string): boolean {
  return LOADING_FUNCTION.test(unescapeCss(text));
}

/**
 * Whether a value holds control characters, such as text direction overrides, which can
 * make the popover or a story show misleading text. CSS whitespace is fine.
 */
export function hasControlCharacters(text: string): boolean {
  return /(?![\t\n\r\f])[\p{Cc}\p{Bidi_Control}]/v.test(unescapeCss(text));
}

/**
 * Why a value from a link or the popover is refused, or undefined when it is allowed.
 * The project's own parameter defaults are not checked.
 */
export function refusal(value: string): string | undefined {
  if (value.length > MAX_VALUE_LENGTH) {
    return `Use at most ${MAX_VALUE_LENGTH} characters.`;
  }
  if (!isBalanced(value)) {
    return 'Not valid CSS: check quotes and brackets, and remove comments, ";", "{" and "}".';
  }
  if (hasControlCharacters(value)) {
    return 'Control characters, such as text direction marks, are not allowed.';
  }
  if (loadsFile(value)) {
    return 'Values that load a file, such as url() or image-set(), are not allowed, so that a link cannot add an address for the story to request.';
  }
  if (loadsFromOtherSite(value)) {
    return 'Values with "//" or a web address are not allowed, so that a link cannot add an address on another site.';
  }
  return undefined;
}
