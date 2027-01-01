import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { VISITOR_FORM_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import {
  VisitorFormError, type VisitorForm, type VisitorFormErrorCode, type VisitorFormLogRow, type VisitorFormPlace,
  type VisitorFormSavePayload, type VisitorFormSaveResult,
} from '../types/visitorForm';

const ERROR_CODES: ReadonlyArray<[code: number, name: VisitorFormErrorCode]> = [
  [18553, 'place-required'], // VisitorFormStatusPlaceIsNotValid
  [18554, 'place-not-accepting'], // VisitorFormStatusPlaceDoesNotAcceptVisitors
  [18555, 'end-required'], // VisitorFormStatusEndDateTimeIsRequired
  [18556, 'end-before-start'], // VisitorFormStatusEndDateTimeMustBeAfterStartDateTime
  [18557, 'end-passed'], // VisitorFormStatusEndDateTimeHasPassed
  [18558, 'too-long'], // VisitorFormStatusDurationIsLongerThanMaxDuration
  [18559, 'recurrence-invalid'], // VisitorFormStatusRecurrenceIsNotValid
  [18560, 'recurrence-no-visit'], // VisitorFormStatusRecurrenceHasNoVisit
  [18561, 'cannot-be-changed'], // VisitorFormStatusVisitorFormCanNotBeChanged
  [18562, 'text-too-long'], // VisitorFormStatusTextIsTooLong
  [18563, 'query-failed'], // VisitorFormStatusValidationQueryFailed
  [18504, 'not-found'], // VisitorFormNotFoundInDatabaseOrYouAreNotAuthorizeToAccess
  [4506, 'place-not-found'], // BuildingStatusBuildingUnitNotFoundInDatabase
  [4510, 'place-not-found'], // BuildingStatusBuildingSpaceNotFoundInDatabaseOrYouAreNotAuthorizeToAccessIt
  [63, 'not-licensed'], // ApplicationIsNotSupported
];

function mapVisitorFormError(err: unknown, fallback: VisitorFormErrorCode): VisitorFormError {
  if (!(err instanceof AxiosError)) return new VisitorFormError('unknown');
  if (!err.response) return new VisitorFormError('network-error');
  const errorCodes = extractErrorCodes(err.response.data);
  return new VisitorFormError(ERROR_CODES.find(([code]) => errorCodes.includes(code))?.[1] ?? fallback);
}

export async function getVisitorFormById(id: string): Promise<VisitorForm> {
  try {
    const { data } = await httpClient.get<VisitorForm | ''>(VISITOR_FORM_ENDPOINTS.getById(id));
    if (!data) throw new VisitorFormError('not-found');
    return data;
  } catch (err) {
    throw err instanceof VisitorFormError ? err : mapVisitorFormError(err, 'load-failed');
  }
}

/** The units and spaces that accept guests, of the buildings the user may see. */
export async function getVisitorFormPlaces(): Promise<VisitorFormPlace[]> {
  try {
    const { data } = await httpClient.get<VisitorFormPlace[]>(VISITOR_FORM_ENDPOINTS.getPlaces);
    return data;
  } catch (err) {
    throw mapVisitorFormError(err, 'load-failed');
  }
}

/** The history of a form, the newest change first. */
export async function getVisitorFormLog(id: string): Promise<VisitorFormLogRow[]> {
  try {
    const { data } = await httpClient.get<VisitorFormLogRow[]>(VISITOR_FORM_ENDPOINTS.getLogChangeData(id));
    return data;
  } catch (err) {
    throw mapVisitorFormError(err, 'load-failed');
  }
}

/** Adds the form, or changes it when the payload has an id. An error of the admin's query, or a warning not accepted yet, comes back unsaved. */
export async function saveVisitorForm(payload: VisitorFormSavePayload, isWarningAccepted: boolean): Promise<VisitorFormSaveResult> {
  try {
    const { data } = await httpClient.post<VisitorFormSaveResult>(VISITOR_FORM_ENDPOINTS.save(payload.id ? 1 : 0), { ...payload, isWarningAccepted });
    return data;
  } catch (err) {
    throw mapVisitorFormError(err, 'unknown');
  }
}

export async function cancelVisitorForm(id: string, cancelReason: string | null): Promise<void> {
  try {
    await httpClient.post(VISITOR_FORM_ENDPOINTS.cancel, { id, cancelReason });
  } catch (err) {
    throw mapVisitorFormError(err, 'unknown');
  }
}
