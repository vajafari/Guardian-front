import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { CALENDAR_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { CalendarError, type CalendarFullInfo, type CalendarListItem, type CalendarSavePayload } from '../types/calendar';
import { searchCalendarConflicts } from './reservationService';

const CALENDAR_STATUS_CALENDAR_NOT_FOUND_IN_DATABASE = 32008;
const CALENDAR_STATUS_CALENDAR_TITLE_IS_NOT_VALID = 32009;
const CALENDAR_STATUS_CALENDAR_DETAILS_AT_LEASE_ONE_ITEM_SHOULD_BE_DEFINED = 32010;
const CALENDAR_STATUS_CALENDAR_START_TIME_IS_NOT_VALID = 32011;
const CALENDAR_STATUS_CALENDAR_END_TIME_IS_NOT_VALID = 32012;
const CALENDAR_STATUS_CALENDAR_ITEM_HAS_OVERLAP = 32013;
const CALENDAR_STATUS_CALENDAR_CALENDAR_NUMBER_IS_NOT_VALID = 32014;
const CALENDAR_STATUS_CALENDAR_NUMBER_MUST_BE_UNIQUE = 36200;
const CALENDAR_STATUS_CALENDAR_IS_USED_IN_ACCESS_GROUP = 36201;
const CALENDAR_STATUS_CALENDAR_IS_USED_IN_DOOR = 36215;
const CALENDAR_STATUS_CALENDAR_TYPE_IS_NOT_VALID = 36219;
const CALENDAR_STATUS_TEMPLATE_CALENDAR_MUST_HAVE_TEMPLATE_AND_CYCLE_START_DATE = 36220;
const CALENDAR_STATUS_TEMPLATE_CALENDAR_CAN_NOT_HAVE_DETAILS = 36221;
const CALENDAR_STATUS_SPECIFIC_CALENDAR_CAN_NOT_HAVE_TEMPLATE = 36222;
const CALENDAR_STATUS_CALENDAR_IS_USED_IN_EASY_ACCESS = 36232;
const CALENDAR_STATUS_GENERAL_CALENDAR_CAN_NOT_HAVE_LABELS = 36250;
const CALENDAR_STATUS_SPACE_CALENDAR_ROW_LABELS_ARE_NOT_VALID = 36251;
const CALENDAR_STATUS_CALENDAR_TEMPLATE_USAGE_DOES_NOT_MATCH_CALENDAR = 36252;
const CALENDAR_STATUS_SPACE_IS_NEITHER_RESERVABLE_NOR_MEMBERSHIP = 36253;
const CALENDAR_STATUS_SPACE_ALREADY_HAS_CALENDAR = 36254;
const CALENDAR_STATUS_LABEL_DOES_NOT_FIT_SPACE = 36255;
const RSV_STATUS_RESERVATION_CALENDAR_CHANGE_HITS_RESERVATIONS = 39120;

function mapCalendarError(err: unknown): CalendarError {
  if (!(err instanceof AxiosError)) {
    return new CalendarError('unknown');
  }
  if (!err.response) {
    return new CalendarError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(RSV_STATUS_RESERVATION_CALENDAR_CHANGE_HITS_RESERVATIONS)) {
    return new CalendarError('hits-reservations');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_IS_USED_IN_ACCESS_GROUP)) {
    return new CalendarError('used-in-access-group');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_IS_USED_IN_DOOR)) {
    return new CalendarError('used-in-door');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_IS_USED_IN_EASY_ACCESS)) {
    return new CalendarError('used-in-easy-access');
  }
  if (errorCodes.includes(CALENDAR_STATUS_SPACE_ALREADY_HAS_CALENDAR)) {
    return new CalendarError('space-already-has-calendar');
  }
  if (errorCodes.includes(CALENDAR_STATUS_SPACE_IS_NEITHER_RESERVABLE_NOR_MEMBERSHIP)) {
    return new CalendarError('space-not-reservable-or-membership');
  }
  if (errorCodes.includes(CALENDAR_STATUS_LABEL_DOES_NOT_FIT_SPACE)) {
    return new CalendarError('label-does-not-fit-space');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_TEMPLATE_USAGE_DOES_NOT_MATCH_CALENDAR)) {
    return new CalendarError('template-usage-mismatch');
  }
  if (errorCodes.includes(CALENDAR_STATUS_GENERAL_CALENDAR_CAN_NOT_HAVE_LABELS)) {
    return new CalendarError('general-can-not-have-labels');
  }
  if (errorCodes.includes(CALENDAR_STATUS_SPACE_CALENDAR_ROW_LABELS_ARE_NOT_VALID)) {
    return new CalendarError('space-labels-invalid');
  }
  if (errorCodes.includes(CALENDAR_STATUS_SPECIFIC_CALENDAR_CAN_NOT_HAVE_TEMPLATE)) {
    return new CalendarError('specific-can-not-have-template');
  }
  if (errorCodes.includes(CALENDAR_STATUS_TEMPLATE_CALENDAR_CAN_NOT_HAVE_DETAILS)) {
    return new CalendarError('template-can-not-have-details');
  }
  if (errorCodes.includes(CALENDAR_STATUS_TEMPLATE_CALENDAR_MUST_HAVE_TEMPLATE_AND_CYCLE_START_DATE)) {
    return new CalendarError('template-needs-cycle-start-date');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_TYPE_IS_NOT_VALID)) {
    return new CalendarError('type-invalid');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_NUMBER_MUST_BE_UNIQUE)) {
    return new CalendarError('number-duplicate');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_CALENDAR_NUMBER_IS_NOT_VALID)) {
    return new CalendarError('number-invalid');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_ITEM_HAS_OVERLAP)) {
    return new CalendarError('overlap');
  }
  if (
    errorCodes.includes(CALENDAR_STATUS_CALENDAR_START_TIME_IS_NOT_VALID) ||
    errorCodes.includes(CALENDAR_STATUS_CALENDAR_END_TIME_IS_NOT_VALID)
  ) {
    return new CalendarError('start-time-invalid');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_DETAILS_AT_LEASE_ONE_ITEM_SHOULD_BE_DEFINED)) {
    return new CalendarError('details-required');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_TITLE_IS_NOT_VALID)) {
    return new CalendarError('title-invalid');
  }
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_NOT_FOUND_IN_DATABASE)) {
    return new CalendarError('not-found');
  }
  return new CalendarError('unknown');
}

export async function getCalendarById(id: string): Promise<CalendarFullInfo | null> {
  const { data } = await httpClient.get<CalendarFullInfo | null>(CALENDAR_ENDPOINTS.getById(id));
  return data ?? null;
}

/** All calendars without their days — used by pickers (board door CalendarCodes, AccessGroup's access data). */
export async function getAllCalendars(): Promise<CalendarListItem[]> {
  const { data } = await httpClient.get<CalendarListItem[]>(CALENDAR_ENDPOINTS.getAll);
  return data;
}

export async function getFirstUnusedCalendarNumber(): Promise<number> {
  const { data } = await httpClient.get<number>(CALENDAR_ENDPOINTS.getFirstUnusedNumber);
  return data;
}

export async function saveCalendar(payload: CalendarSavePayload, isEdit: boolean): Promise<void> {
  if (!payload.title.trim()) {
    throw new CalendarError('title-invalid');
  }
  if (payload.calendarType === 1 && payload.calendarDetails.length === 0) {
    throw new CalendarError('details-required');
  }
  if (payload.calendarType === 2 && (!payload.calendarTemplateId || !payload.cycleStartDate)) {
    throw new CalendarError('template-needs-cycle-start-date');
  }
  try {
    if (isEdit && payload.buildingSpaceId) {
      const conflicts = await searchCalendarConflicts(payload);
      if (conflicts.length > 0) throw new CalendarError('hits-reservations', conflicts);
    }
    await httpClient.post(CALENDAR_ENDPOINTS.save(isEdit ? 1 : 0), payload);
  } catch (err) {
    if (err instanceof CalendarError) throw err;
    throw mapCalendarError(err);
  }
}

export async function deleteCalendar(id: string): Promise<void> {
  try {
    const calendar = await getCalendarById(id);
    if (calendar?.buildingSpaceId) {
      // Deleting a space calendar is checked like deactivating it.
      const conflicts = await searchCalendarConflicts({
        id: calendar.id,
        calendarNumber: calendar.calendarNumber,
        title: calendar.title,
        isActive: false,
        calendarType: calendar.calendarType,
        calendarTemplateId: calendar.calendarTemplateId,
        cycleStartDate: calendar.cycleStartDate,
        buildingSpaceId: calendar.buildingSpaceId,
        calendarDetails: calendar.calendarDetails,
      });
      if (conflicts.length > 0) throw new CalendarError('hits-reservations', conflicts);
    }
    await httpClient.post(CALENDAR_ENDPOINTS.delete(id));
  } catch (err) {
    if (err instanceof CalendarError) throw err;
    throw mapCalendarError(err);
  }
}
