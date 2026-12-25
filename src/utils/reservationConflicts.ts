import type { ReservationFullInfo } from '../types/reservation';
import { formatApiDateTime, isolateLtr } from './dateTime';

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** One line summarising reservations a calendar change would hit: "space start (reserver)", capped, with a "+N more" tail. */
export function reservationConflictsText(conflicts: ReservationFullInfo[], t: Translate, language: string | undefined, limit = 5): string {
  const shown = conflicts.slice(0, limit).map((row) => `${row.buildingSpaceTitle} ${isolateLtr(formatApiDateTime(row.startDateTime, language))} (${row.reserverFullName})`);
  const more = conflicts.length > limit ? ` ${t('reservations.conflictMore', { count: conflicts.length - limit })}` : '';
  return shown.join(' — ') + more;
}
