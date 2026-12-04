// Generated CSS values that try to make the page load from another site, written in the
// many ways CSS allows: escapes of every kind, line continuations, odd case, URL parser
// quirks. Each case also keeps what a CSS parser reads out of it (`decoded`) and the URL
// text inside (`url`), built alongside rather than parsed back, so tests can compare the
// code under test against a real URL parser and real browsers.

export interface CssCase {
  /** The value as typed. */
  css: string;
  /** The value with its escapes resolved, as a CSS parser reads it. */
  decoded: string;
  /** The address inside, before the URL parser resolves it. */
  url: string;
}

/** A small seeded generator (mulberry32), so a failure can be repeated. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Random = () => number;

function pick<T>(random: Random, list: readonly T[]): T {
  return list[Math.floor(random() * list.length)] as T;
}

const PREFIXES = ['', '', '', ' ', '\u0001', '\u001f '];
const SCHEMES = [
  '',
  '',
  '',
  'http:',
  'https:',
  'HTTPS:',
  'hTtP:',
  'ws:',
  'wss:',
  'ftp:',
  'file:',
  'data:',
  'blob:http:',
  'javascript:',
  'xhttps:',
  'http+x:',
  'h\tttps:',
  'ht\ntp:',
];
const SLASHES = [
  '',
  '',
  '/',
  '//',
  '///',
  '\\',
  '\\\\',
  '/\\',
  '\\/',
  '/\t/',
  '/\n/',
  '/\r/',
];
const HOSTS = [
  'other.example',
  'storybook.example',
  'other.example:8080',
  '127.0.0.1',
  'user@other.example',
  'OTHER.example',
  'x.png',
];
const PATHS = ['', '/', '/x.png', '/a/b.png', '?q', '#f', '/%2f%2fx'];

/** Line breaks after a backslash inside a string: a line continuation. */
const CONTINUATIONS = ['\\\n', '\\\r\n', '\\\r', '\\\f'];
/** Whitespace that ends a hex escape and is part of it. */
const HEX_ENDS = [' ', '\t', '\n', '\r\n', '\r', '\f'];

/** The address: often one that loads from another site, sometimes harmless. */
function address(random: Random): string {
  return (
    pick(random, PREFIXES) +
    pick(random, SCHEMES) +
    pick(random, SLASHES) +
    pick(random, HOSTS) +
    pick(random, PATHS)
  );
}

type Context = 'bare' | '"' | "'";

/**
 * One character, written so that CSS reads it back as itself. `next` is the first
 * character written after it, which decides whether a hex escape needs its whitespace.
 */
function encodeChar(
  char: string,
  context: Context,
  next: string | undefined,
  random: Random,
) {
  const code = char.codePointAt(0) ?? 0;
  const isBreak = char === '\n' || char === '\r' || char === '\f';
  const literalOk =
    char !== '\\' &&
    !isBreak &&
    (context === 'bare'
      ? code > 0x20 && code !== 0x7f && !`"'()`.includes(char)
      : char !== context);
  const simpleOk = !isBreak && !/[0-9a-fA-F]/.test(char);
  const choice = random();
  if (literalOk && choice < 0.5) {
    return char;
  }
  if (simpleOk && choice < 0.75) {
    return `\\${char}`;
  }
  let hex = code.toString(16);
  hex = '0'.repeat(Math.floor(random() * (7 - hex.length))) + hex;
  hex = random() < 0.5 ? hex.toUpperCase() : hex;
  const needsEnd =
    next !== undefined &&
    (/[ \t\n\r\f]/.test(next) || (hex.length < 6 && /[0-9a-fA-F]/.test(next)));
  if (!needsEnd && random() < 0.6) {
    return `\\${hex}`;
  }
  // "\r" followed by "\n" would be one line break: the escape would take both.
  const ends = next === '\n' ? HEX_ENDS.filter((end) => end !== '\r') : HEX_ENDS;
  return `\\${hex}${pick(random, ends)}`;
}

/**
 * Writes text so that CSS reads it back unchanged in the given context. `after` is what
 * will be written right after it.
 */
export function encode(
  text: string,
  context: Context,
  random: Random,
  after = '',
): string {
  let out = after;
  const chars = [...text];
  for (let i = chars.length - 1; i >= 0; i--) {
    if (context !== 'bare' && random() < 0.08) {
      out = pick(random, CONTINUATIONS) + out;
    }
    out = encodeChar(chars[i] as string, context, out[0], random) + out;
  }
  return out.slice(0, out.length - after.length);
}

/** A function name in mixed case, sometimes escaped: as written, and as CSS reads it. */
function name(text: string, random: Random): [css: string, decoded: string] {
  const cased = [...text]
    .map((char) => (random() < 0.3 ? char.toUpperCase() : char))
    .join('');
  return [random() < 0.5 ? cased : encode(cased, 'bare', random), cased];
}

/** One generated case. */
export function cssCase(random: Random): CssCase {
  const url = address(random);
  const space = pick(random, ['', '', ' ', '\n', '\t']);
  const [urlName, urlRead] = name('url', random);
  const [setName, setRead] = name('image-set', random);
  // Unquoted, the address can't hold whitespace or quotes unless they are escaped; the
  // encoder escapes them.
  switch (Math.floor(random() * 5)) {
    case 0:
      return {
        css: `${urlName}(${space}${encode(url, 'bare', random, space)}${space})`,
        decoded: `${urlRead}(${space}${url}${space})`,
        url,
      };
    case 1:
      return {
        css: `${urlName}("${encode(url, '"', random)}")`,
        decoded: `${urlRead}("${url}")`,
        url,
      };
    case 2:
      return {
        css: `${urlName}('${encode(url, "'", random)}')`,
        decoded: `${urlRead}('${url}')`,
        url,
      };
    case 3:
      return {
        css: `${setName}("${encode(url, '"', random)}" 1x)`,
        decoded: `${setRead}("${url}" 1x)`,
        url,
      };
    default:
      return {
        css: `${setName}(${urlName}(${encode(url, 'bare', random)}) 2x)`,
        decoded: `${setRead}(${urlRead}(${url}) 2x)`,
        url,
      };
  }
}

export function cssCases(seed: number, count: number): CssCase[] {
  const random = seeded(seed);
  return Array.from({ length: count }, () => cssCase(random));
}

/** The kinds of address that can load: other schemes have no host or are not fetched. */
const NETWORK = new Set(['http:', 'https:', 'ws:', 'wss:', 'ftp:']);

/** Whether an address, resolved on a page at `base`, points to another site. */
export function otherSite(url: string, base: string): boolean {
  let resolved: URL;
  try {
    resolved = new URL(url, base);
    if (resolved.protocol === 'blob:') {
      resolved = new URL(resolved.pathname);
    }
  } catch {
    return false;
  }
  return NETWORK.has(resolved.protocol) && resolved.host !== new URL(base).host;
}
