// Text matching for client-side search boxes. Persian and Arabic letters that people type interchangeably
// (ي/ی, ك/ک, أ/ا, ة/ه, harakat) compare equal, Persian and Arabic-Indic digits equal Latin ones, and spaces and half-spaces (ZWNJ) are ignored, so
// "گروههای کاربری", "گروه‌های" and "گروه های" all find «گروه‌های کاربری».
export const DROPDOWN_SEARCH_MIN_OPTIONS = 6;

const LETTER_VARIANTS: ReadonlyArray<readonly [RegExp, string | ((match: string) => string)]> = [
  [/[يى]/g, 'ی'],
  [/ك/g, 'ک'],
  [/[أإآٱ]/g, 'ا'],
  [/ة/g, 'ه'],
  [/ؤ/g, 'و'],
  [/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0)],
  [/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660)],
  [/[ً-ٰٟـ]/g, ''],
];

function normalizeSearchText(text: string): string {
  return LETTER_VARIANTS.reduce((result, [pattern, replacement]) => result.replace(pattern, replacement as string), text.toLocaleLowerCase());
}

/** Splits a search query into normalized words; an empty array means "no search". */
export function toSearchTokens(query: string): string[] {
  return normalizeSearchText(query)
    .split(/[\s‌‍]+/)
    .filter(Boolean);
}

/** True when every query word appears in the text. */
export function matchesSearchTokens(text: string, tokens: readonly string[]): boolean {
  const compact = normalizeSearchText(text).replace(/[\s‌‍]+/g, '');
  return tokens.every((token) => compact.includes(token));
}
