import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { CALENDAR_TEMPLATE_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { CalendarTemplateError, type CalendarTemplateFullInfo, type CalendarTemplateSavePayload } from '../types/calendar';
import { searchCalendarTemplateConflicts } from './reservationService';

const CALENDAR_STATUS_CALENDAR_TEMPLATE_NOT_FOUND_IN_DATABASE = 32000;
const CALENDAR_STATUS_CALENDAR_TEMPLATE_TITLE_IS_NOT_VALID = 32001;
const CALENDAR_STATUS_CALENDAR_TEMPLATE_DETAILS_AT_LEASE_ONE_ITEM_SHOULD_BE_DEFINED = 32002;
const CALENDAR_STATUS_CALENDAR_TEMPLATE_DAY_COUNT_IS_NOT_VALID = 32003;
const CALENDAR_STATUS_CALENDAR_TEMPLATE_DAY_INDEX_IS_NOT_VALID = 32004;
const CALENDAR_STATUS_CALENDAR_TEMPLATE_START_TIME_IS_NOT_VALID = 32005;
const CALENDAR_STATUS_CALENDAR_TEMPLATE_END_TIME_IS_NOT_VALID = 32006;
const CALENDAR_STATUS_CALENDAR_TEMPLATE_ITEM_HAS_OVERLAP = 32007;
const CALENDAR_STATUS_CALENDAR_TEMPLATE_NUMBER_IS_NOT_VALID = 36224;
const CALENDAR_STATUS_CALENDAR_TEMPLATE_NUMBER_MUST_BE_UNIQUE = 36225;
const CALENDAR_STATUS_CALENDAR_TEMPLATE_USAGE_IS_NOT_VALID = 36249;
const CALENDAR_STATUS_GENERAL_CALENDAR_CAN_NOT_HAVE_LABELS = 36250;
const CALENDAR_STATUS_SPACE_CALENDAR_ROW_LABELS_ARE_NOT_VALID = 36251;
const CALENDAR_STATUS_CALENDAR_TEMPLATE_IS_USED_IN_CALENDAR = 36223;

function mapCalendarTemplateError(err: unknown): CalendarTemplateError {
  if (!(err instanceof AxiosError)) {
    return new CalendarTemplateError('unknown');
  }
  if (!err.response) {
    return new CalendarTemplateError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_TEMPLATE_IS_USED_IN_CALENDAR)) {
    return new CalendarTemplateError('used-in-calendar');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_TEMPLATE_NUMBER_MUST_BE_UNIQUE)) {
    return new CalendarTemplateError('number-duplicate');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_TEMPLATE_NUMBER_IS_NOT_VALID)) {
    return new CalendarTemplateError('number-invalid');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_TEMPLATE_USAGE_IS_NOT_VALID)) {
    return new CalendarTemplateError('usage-invalid');
  }
  if (errorCodes.includes(CALENDAR_STATUS_GENERAL_CALENDAR_CAN_NOT_HAVE_LABELS)) {
    return new CalendarTemplateError('general-can-not-have-labels');
  }
  if (errorCodes.includes(CALENDAR_STATUS_SPACE_CALENDAR_ROW_LABELS_ARE_NOT_VALID)) {
    return new CalendarTemplateError('space-labels-invalid');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_TEMPLATE_ITEM_HAS_OVERLAP)) {
    return new CalendarTemplateError('overlap');
  }
  if (
    errorCodes.includes(CALENDAR_STATUS_CALENDAR_TEMPLATE_START_TIME_IS_NOT_VALID) ||
    errorCodes.includes(CALENDAR_STATUS_CALENDAR_TEMPLATE_END_TIME_IS_NOT_VALID)
  ) {
    return new CalendarTemplateError('start-time-invalid');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_TEMPLATE_DAY_INDEX_IS_NOT_VALID)) {
    return new CalendarTemplateError('day-index-invalid');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_TEMPLATE_DAY_COUNT_IS_NOT_VALID)) {
    return new CalendarTemplateError('day-count-invalid');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_TEMPLATE_DETAILS_AT_LEASE_ONE_ITEM_SHOULD_BE_DEFINED)) {
    return new CalendarTemplateError('details-required');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_TEMPLATE_TITLE_IS_NOT_VALID)) {
    return new CalendarTemplateError('title-invalid');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_TEMPLATE_NOT_FOUND_IN_DATABASE)) {
    return new CalendarTemplateError('not-found');
  }
  if (errorCodes.includes(39120)) {
    return new CalendarTemplateError('hits-reservations');
  }
  return new CalendarTemplateError('unknown');
}

export async function getCalendarTemplateById(id: string): Promise<CalendarTemplateFullInfo | null> {
  const { data } = await httpClient.get<CalendarTemplateFullInfo | null>(CALENDAR_TEMPLATE_ENDPOINTS.getById(id));
  return data ?? null;
}

export async function getAllCalendarTemplates(): Promise<CalendarTemplateFullInfo[]> {
  const { data } = await httpClient.get<CalendarTemplateFullInfo[]>(CALENDAR_TEMPLATE_ENDPOINTS.getAll);
  return data;
}

export async function getFirstUnusedCalendarTemplateNumber(): Promise<number> {
  const { data } = await httpClient.get<number>(CALENDAR_TEMPLATE_ENDPOINTS.getFirstUnusedNumber);
  return data;
}

export async function saveCalendarTemplate(payload: CalendarTemplateSavePayload): Promise<void> {
  if (!payload.title.trim() || payload.calendarTemplateDetails.length === 0) {
    throw new CalendarTemplateError('details-required');
  }
  try {
    if (payload.calendarUsage === 2) {
      const conflicts = await searchCalendarTemplateConflicts(payload);
      if (conflicts.length > 0) throw new CalendarTemplateError('hits-reservations', conflicts);
    }
    await httpClient.post(CALENDAR_TEMPLATE_ENDPOINTS.save, payload);
  } catch (err) {
    if (err instanceof CalendarTemplateError) throw err;
    throw mapCalendarTemplateError(err);
  }
}

export async function deleteCalendarTemplate(id: string): Promise<void> {
  try {
    await httpClient.post(CALENDAR_TEMPLATE_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapCalendarTemplateError(err);
  }
}
