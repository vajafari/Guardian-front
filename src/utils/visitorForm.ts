import type { TFunction } from 'i18next';
import type { CarPlateType } from '../types/car';
import type { VisitorForm, VisitorFormCar } from '../types/visitorForm';
import { composePlate, plateDisplayText } from './carPlate';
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

/** A car in the guest form: a saved one is only shown, a new one is typed in the parts of its plate. */
export interface VisitorCarField {
  key: number;
  savedPlate: string | null;
  plateType: CarPlateType;
  parts: string[];
}

export function visitorCarFieldsOf(form: VisitorForm | null): VisitorCarField[] {
  return (form?.cars ?? []).map(({ plateString, plateType }, index) => ({ key: index + 1, savedPlate: plateString, plateType, parts: [] }));
}

export function visitorCarsOfFields(cars: readonly VisitorCarField[]): VisitorFormCar[] {
  return cars.map(({ savedPlate, plateType, parts }) => ({ plateString: savedPlate ?? composePlate(plateType, parts), plateType }));
}

/** The plates of a guest, which the server joins with «، », each in its printed order; «—» without a car. */
export function visitorCarPlatesText(t: TFunction, carPlates: string | null): string {
  return carPlates ? carPlates.split('، ').map((plate) => isolateLtr(plateDisplayText(plate))).join(t('visitorForms.listSeparator')) : '—';
}

/** A row of a guest grid as a form: the same fields, whose names start with a capital letter in a grid. */
export function visitorFormOfRow(row: object): VisitorForm {
  return Object.fromEntries(Object.entries(row).map(([name, value]) => [name.charAt(0).toLowerCase() + name.slice(1), value])) as unknown as VisitorForm;
}
