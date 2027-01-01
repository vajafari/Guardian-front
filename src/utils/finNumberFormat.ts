import { FIN_NUMBER_FORMAT_PATTERN } from '../types/systemSetting';
import { isoToCalendar, todayIsoDate } from './dateTime';

const VALID_FORMAT = new RegExp(`^(?:${FIN_NUMBER_FORMAT_PATTERN})$`, 'u');

/** The first number of this Persian year in `format` ({yy}, {yyyy}, one counter {0000}), as it is stored; null for a format that is not valid. */
export function finNumberExample(format: string): string | null {
  if (!VALID_FORMAT.test(format)) return null;
  const year = String(isoToCalendar(todayIsoDate(), 'persian')?.year ?? '');
  return format
    .replaceAll('{yyyy}', year)
    .replaceAll('{yy}', year.slice(-2))
    .replace(/\{0+\}/u, (counter) => '1'.padStart(counter.length - 2, '0'));
}
