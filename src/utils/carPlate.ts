import type { CarPlateType } from '../types/car';
import { normalizeDigits } from './dateTime';

/**
 * Iranian plate layouts per `CarPlateTypeEnumeration`. A plate is typed in parts and saved as one `PlateString`: the parts
 * in the order printed on the plate (read left to right), Latin digits, one space between parts — national "12 ب 345 67",
 * motorcycle "123 45678". The backend compares it as-is with the plate camera's string, so the camera software builds the
 * same string (agreed with the backend team). `PlateString` holds at most 20 characters.
 */
export type PlateSegment =
  /** Digits only; `leadingZero: false` = the first digit is 1-9. */
  | { kind: 'digits'; part: PlatePart; length: number; leadingZero: boolean }
  /** One of a fixed list (the letter of a national plate, D/S, a free zone). */
  | { kind: 'choice'; part: PlatePart; options: readonly string[] }
  /** Printed on every plate of the type and part of the string (گ of a temporary passage plate). */
  | { kind: 'fixed'; part: PlatePart; text: string }
  /** Any text (the free-format type). */
  | { kind: 'text'; part: PlatePart; maxLength: number };

export type PlatePart = 'series' | 'letter' | 'serial' | 'province' | 'city' | 'number' | 'zone' | 'text';

export const PLATE_STRING_MAX_LENGTH = 20;

/** The plate types in the order a form offers them: the common ones first, free text last. */
export const PLATE_TYPE_OPTIONS: readonly CarPlateType[] = [0, 2, 3, 4, 5, 6, 7, 1];

/** Letters of national plates (personal, taxi, public, government, police, military, agricultural, disabled ...);
 * ژ stands for the wheelchair sign of a disabled or veteran driver's plate. گ is the temporary passage type and D / S the
 * diplomatic type, so they are not offered here. */
export const NATIONAL_PLATE_LETTERS = [
  'الف', 'ب', 'پ', 'ت', 'ث', 'ج', 'د', 'ز', 'س', 'ش', 'ص', 'ط', 'ع', 'ف', 'ق', 'ک', 'ل', 'م', 'ن', 'و', 'ه', 'ی', 'ژ',
] as const;
export const DISABLED_PLATE_LETTER = 'ژ';
export const DIPLOMATIC_PLATE_LETTERS = ['D', 'S'] as const;
/** Iran's free trade zones; the zone's name is printed on its plates. Saved in Persian. */
export const FREE_ZONES = ['کیش', 'قشم', 'اروند', 'چابهار', 'انزلی', 'ارس', 'ماکو'] as const;

const series = { kind: 'digits', part: 'series', length: 2, leadingZero: false } as const;
const serial = { kind: 'digits', part: 'serial', length: 3, leadingZero: false } as const;
const province = { kind: 'digits', part: 'province', length: 2, leadingZero: false } as const;

const PLATE_LAYOUTS: Record<CarPlateType, readonly PlateSegment[]> = {
  // 12 ب 345 | ایران 67
  0: [series, { kind: 'choice', part: 'letter', options: NATIONAL_PLATE_LETTERS }, serial, province],
  1: [{ kind: 'text', part: 'text', maxLength: PLATE_STRING_MAX_LENGTH }],
  // 123 (city code, top row) 45678 (number, bottom row); neither starts with 0.
  2: [{ kind: 'digits', part: 'city', length: 3, leadingZero: false }, { kind: 'digits', part: 'number', length: 5, leadingZero: false }],
  // 12 گ 345 | ایران 67
  3: [series, { kind: 'fixed', part: 'letter', text: 'گ' }, serial, province],
  // the zone's name and logo, 5 digits
  4: [{ kind: 'choice', part: 'zone', options: FREE_ZONES }, { kind: 'digits', part: 'number', length: 5, leadingZero: true }],
  // «تاریخی» and a 5-digit number
  5: [{ kind: 'digits', part: 'number', length: 5, leadingZero: true }],
  // 12 D 345 | 67 — D diplomat, S embassy service
  6: [series, { kind: 'choice', part: 'letter', options: DIPLOMATIC_PLATE_LETTERS }, serial, province],
  // «تشریفات» and a 4-digit number
  7: [{ kind: 'digits', part: 'number', length: 4, leadingZero: true }],
};

export function plateLayout(plateType: CarPlateType): readonly PlateSegment[] {
  return PLATE_LAYOUTS[plateType];
}

/** True for the layouts printed like a national plate, with the province code in a box at the end. */
export function hasProvinceBox(plateType: CarPlateType): boolean {
  return plateLayout(plateType).some((segment) => segment.part === 'province');
}

export function emptyPlateParts(plateType: CarPlateType): string[] {
  return plateLayout(plateType).map((segment) => (segment.kind === 'fixed' ? segment.text : ''));
}

/** Persian / Arabic digits typed into a digit part become Latin; anything else is dropped. */
export function cleanPlateDigits(text: string, length: number): string {
  return normalizeDigits(text).replace(/\D/g, '').slice(0, length);
}

export type PlatePartError = 'required' | 'length' | 'leading-zero' | 'choice';

export function platePartError(segment: PlateSegment, value: string): PlatePartError | null {
  const trimmed = value.trim();
  if (!trimmed) return segment.kind === 'choice' ? 'choice' : 'required';
  switch (segment.kind) {
    case 'digits':
      if (!new RegExp(`^\\d{${segment.length}}$`).test(trimmed)) return 'length';
      return !segment.leadingZero && trimmed.startsWith('0') ? 'leading-zero' : null;
    case 'choice':
      return segment.options.includes(trimmed) ? null : 'choice';
    case 'fixed':
      return trimmed === segment.text ? null : 'choice';
    case 'text':
      return trimmed.length > segment.maxLength ? 'length' : null;
  }
}

export function isPlateComplete(plateType: CarPlateType, parts: readonly string[]): boolean {
  return plateLayout(plateType).every((segment, index) => platePartError(segment, parts[index] ?? '') === null);
}

/** The `PlateString` of the parts: printed order, one space between parts. */
export function composePlate(plateType: CarPlateType, parts: readonly string[]): string {
  return plateLayout(plateType).map((_, index) => (parts[index] ?? '').trim()).join(' ');
}

/**
 * A `PlateString` for display, in printed order also inside RTL text: shown in an LTR box (`<bdi dir="ltr">`,
 * `isolateLtr`), digits after a Persian letter would still join the letter's right-to-left run ("12 ب 345 67" read as
 * "12 67 345 ب"), so a left-to-right mark follows each Persian word. Never saved or sent.
 */
export function plateDisplayText(plateString: string): string {
  return plateString.replace(/[\u0600-\u06FF]+/g, (word) => `${word}\u200E`);
}

/** The parts of a saved `PlateString`, or null when it does not fit the type's layout (e.g. typed as free text before). */
export function parsePlate(plateType: CarPlateType, plateString: string): string[] | null {
  const layout = plateLayout(plateType);
  const parts = layout.length === 1 && layout[0].kind === 'text'
    ? [plateString.trim()]
    : normalizeDigits(plateString).trim().split(/\s+/);
  if (parts.length !== layout.length) return null;
  return layout.every((segment, index) => platePartError(segment, parts[index]) === null) ? parts : null;
}

/** The parts after the plate type changes: digit parts that sit in the same place with the same length are kept
 * (national ↔ temporary passage ↔ diplomatic), the rest start empty. */
export function convertPlateParts(from: CarPlateType, to: CarPlateType, parts: readonly string[]): string[] {
  const fromLayout = plateLayout(from);
  return plateLayout(to).map((segment, index) => {
    const previous = fromLayout[index];
    if (segment.kind === 'fixed') return segment.text;
    return segment.kind === 'digits' && previous?.kind === 'digits' && previous.length === segment.length
      && previous.part === segment.part ? parts[index] ?? '' : '';
  });
}
