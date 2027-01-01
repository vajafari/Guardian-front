import type { TFunction } from 'i18next';
import type { VisitorForm } from '../types/visitorForm';
import { timeNumberToHHMM } from './calendarTime';
import { isolateLtr, weekdayNames, weekStartOf } from './dateTime';

/** The days of the week in the order of the language, each with its flag in `recurringWeekDays` (Saturday 1, Sunday 2, … Friday 64). */
export function visitorWeekDays(language: string | undefined): { flag: number; name: string }[] {
  const start = weekStartOf(language);
  return weekdayNames(language).map(({ long }, index) => ({ flag: 1 << ((start + index + 1) % 7), name: long }));
}

/** When a recurring guest comes: «شنبه، دوشنبه، 08:00 تا 12:30», or «هر روز، …» for all seven days. */
export function visitorRecurrenceText(t: TFunction, language: string | undefined, weekDays: number | null, startTime: number | null, endTime: number | null): string {
  const days = visitorWeekDays(language).filter(({ flag }) => ((weekDays ?? 0) & flag) !== 0).map(({ name }) => name);
  return t('visitorForms.recurrence', {
    days: days.length === 7 ? t('visitorForms.everyDay') : days.join(t('visitorForms.listSeparator')), from: timeNumberToHHMM(startTime ?? 0), to: timeNumberToHHMM(endTime ?? 0),
  });
}

/** The title of a unit is its number, so it is shown as «واحد 508»; a space and a unit with a name of its own keep their title. */
export function visitorPlaceTitle(t: TFunction, isUnit: boolean, title: string): string {
  return isUnit && /^\d/.test(title) ? t('visitorForms.unitTitle', { title }) : title;
}

/** What opens the doors for the guest: «کارت، شماره 1234», or the method alone when the form shows no number. */
export function visitorIdentificationText(t: TFunction, { identificationType, identificationCardValue }: Pick<VisitorForm, 'identificationType' | 'identificationCardValue'>): string {
  const method = t(`visitorSettings.identificationTypes.${identificationType}`);
  return identificationCardValue ? t('visitorForms.identificationWithNumber', { method, number: isolateLtr(identificationCardValue) }) : method;
}

/** A row of a guest grid as a form: the same fields, whose names start with a capital letter in a grid. */
export function visitorFormOfRow(row: object): VisitorForm {
  return Object.fromEntries(Object.entries(row).map(([name, value]) => [name.charAt(0).toLowerCase() + name.slice(1), value])) as unknown as VisitorForm;
}
