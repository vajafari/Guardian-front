/**
 * Calendar/CalendarTemplate StartTime/EndTime are encoded as hour*100+minute
 * (e.g. 820 for 8:20, 1745 for 17:45) — convert to/from <input type="time">'s "HH:MM".
 */
export function timeNumberToHHMM(value: number): string {
  const hours = Math.floor(value / 100);
  const minutes = value % 100;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function hhmmToTimeNumber(hhmm: string): number {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return hours * 100 + minutes;
}
