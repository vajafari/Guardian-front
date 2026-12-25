/**
 * Money across the app: every amount (finance, deposits, contracts, reservations, memberships) is shown, and typed, with its
 * digits grouped by thousands — "1,234,567". Only money is grouped; counts, numbers of things, areas and percentages are not.
 *
 * The digits stay ASCII and the group mark is "," in every language: the IRANSans font the Persian UI uses draws ASCII digits as
 * Persian ones, so an amount reads the same as before in fa, and a copied amount still pastes into a spreadsheet as a number.
 * What a field keeps in state (and sends to the backend) is the plain value: ASCII digits with an optional ".fraction".
 */
import { normalizeDigits } from './dateTime';

/** Most digits of the whole part. 15 digits stay exact in a JavaScript number (the database holds up to 18). */
export const MONEY_MAX_INTEGER_DIGITS = 15;

/** Most fraction digits shown for an amount that has any (the finance columns hold whole amounts; a rate has up to 4). */
const MAX_SHOWN_FRACTION_DIGITS = 4;

const GROUP_MARK = ',';
const DECIMAL_MARK = '.';
const shownFormat = new Intl.NumberFormat('en-US', { useGrouping: true, maximumFractionDigits: MAX_SHOWN_FRACTION_DIGITS });

/** An amount for display, grouped by thousands ("1,234,567"); '—' when there is none. */
export function formatMoney(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const amount = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(amount) ? shownFormat.format(amount) : '—';
}

const isDigit = (char: string) => char >= '0' && char <= '9';

/** Typed marks that start the fraction: the full stop, the Arabic decimal mark and the slash a Persian numpad types. */
const isDecimalMark = (char: string) => char === '.' || char === '٫' || char === '/';

/**
 * Where the fraction starts in a text pasted into a whole-amount field ("1500000.00" from a bank statement, "12.5"), or -1: the last
 * decimal mark that is not followed by exactly three digits — "1.500.000" is thousands, not a fraction. Without this the digits
 * after the mark would be glued to the amount (×100).
 */
function wholeAmountFractionStart(text: string): number {
  for (let index = text.length - 1; index >= 0; index -= 1) {
    if (!isDecimalMark(text[index])) continue;
    let end = index + 1;
    while (end < text.length && isDigit(text[end])) end += 1;
    return end - index - 1 === 3 ? -1 : index;
  }
  return -1;
}

/**
 * What a user typed or pasted → the value a field keeps: ASCII digits, and a ".fraction" only when `maxFractionDigits` allows one.
 * Group marks, spaces, letters and a minus sign are dropped; Persian and Arabic digits become ASCII; leading zeros are removed;
 * the whole part is cut at MONEY_MAX_INTEGER_DIGITS. A whole-amount field (`maxFractionDigits` 0) drops a pasted fraction
 * ("1500000.00" → 1500000). '' when there is no digit.
 */
export function parseMoneyText(text: string, maxFractionDigits = 0): string {
  let integer = '';
  let fraction: string | null = null;
  const normalized = normalizeDigits(text);
  const wholeEnd = maxFractionDigits === 0 ? wholeAmountFractionStart(normalized) : -1;
  for (const char of wholeEnd >= 0 ? normalized.slice(0, wholeEnd) : normalized) {
    if (isDigit(char)) {
      if (fraction === null) integer += char;
      else if (fraction.length < maxFractionDigits) fraction += char;
    } else if (maxFractionDigits > 0 && fraction === null && isDecimalMark(char)) {
      fraction = '';
    }
  }
  integer = integer.replace(/^0+(?=\d)/, '').slice(0, MONEY_MAX_INTEGER_DIGITS);
  if (fraction === null) return integer;
  return `${integer || '0'}${DECIMAL_MARK}${fraction}`;
}

/** A kept value ("1234567", "1500.5", "15.") → the text a field shows: the whole part grouped by thousands. */
export function moneyInputText(value: string | number | null | undefined, maxFractionDigits = 0): string {
  const kept = parseMoneyText(value === null || value === undefined ? '' : String(value), maxFractionDigits);
  if (kept === '') return '';
  const [integer, fraction] = kept.split(DECIMAL_MARK);
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, GROUP_MARK);
  return fraction === undefined ? grouped : `${grouped}${DECIMAL_MARK}${fraction}`;
}

/**
 * How many digits and decimal marks (what a value is made of, not the group marks) `text` has before `end`, counted the way
 * parseMoneyText keeps them: only the first decimal mark counts, and none when the field has no fraction.
 */
export function significantCount(text: string, end = text.length, maxFractionDigits = 0): number {
  let count = 0;
  let hasDecimalMark = false;
  for (const char of normalizeDigits(text.slice(0, end))) {
    if (isDigit(char)) {
      count += 1;
    } else if (maxFractionDigits > 0 && !hasDecimalMark && isDecimalMark(char)) {
      hasDecimalMark = true;
      count += 1;
    }
  }
  return count;
}

/** The caret position in `text` that follows its first `count` digits / decimal marks (the end when it has fewer). */
export function caretAfterSignificant(text: string, count: number): number {
  if (count <= 0) return 0;
  let seen = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (isDigit(text[index]) || text[index] === DECIMAL_MARK) seen += 1;
    if (seen === count) return index + 1;
  }
  return text.length;
}
