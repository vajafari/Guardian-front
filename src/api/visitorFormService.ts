import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { VISITOR_FORM_ENDPOINTS } from './config';
import { publishDeviceResults } from './deviceResultsBus';
import { extractErrorCodes } from './errorCodes';
import {
  VisitorFormError, type VisitorForm, type VisitorFormErrorCode, type VisitorFormLogRow, type VisitorFormPlace,
  type VisitorFormSavePayload, type VisitorFormSaveResult,
} from '../types/visitorForm';
import type { ParkPlaceGroupFullInfo } from '../types/parkPlaceGroup';
import type { GridViewResponse } from '../types/gridView';
import { visitorFormOfRow } from '../utils/visitorForm';
import { buildGridViewQueryParams } from './gridViewProtocol';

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
  [18564, 'not-pending'], // VisitorFormStatusVisitorFormIsNotPending
  [18565, 'reject-reason-required'], // VisitorFormStatusRejectReasonIsRequired
  [18566, 'place-of-resident'], // VisitorFormStatusPlaceOfResidentRequestCanNotBeChanged
  [18567, 'not-principal'], // VisitorFormStatusResidentIsNotPrincipalOfPlace
  [18568, 'no-qr-code'], // VisitorFormStatusQrCodeIsNotAvailable
  [18569, 'identification-required'], // VisitorFormStatusIdentificationTypeIsRequired
  [18570, 'identification-not-active'], // VisitorFormStatusIdentificationTypeIsNotActive
  [18571, 'identification-needs-approval'], // VisitorFormStatusIdentificationTypeNeedsConfirmedForm
  [18572, 'no-card-to-return'], // VisitorFormStatusHasNoCardToReturn
  [18545, 'card-number-required'], // VisitorFormIdentificationTypeValueCanNotBeEmpty
  [18541, 'card-number-used'], // VisitorFormCardNumberAlreadyAssigned
  [18573, 'face-required'], // VisitorFormStatusFaceImageIsRequired
  [18574, 'cars-not-accepted'], // VisitorFormStatusPlaceDoesNotAcceptCars
  [19001, 'plate-required'], // CarStatusMustHavePlateString
  [19004, 'plate-repeated'], // CarStatusPlateStringMustBeUnique
  [19032, 'plate-type-invalid'], // CarStatusPlateTypeIsNotValid
  [21018, 'park-place-group-not-found'], // ParkingStatusParkPlaceGroupNotFoundInDatabase
  [12, 'face-not-uploaded'], // UploadedExtensionFileIsNotValid
  [17, 'face-not-uploaded'], // GeneralUploadedFileCanNotFound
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
    // The answer is not the list itself, so `httpClient` does not find the results in it.
    publishDeviceResults(data.deviceResults);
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

/** The guest gave the card back: their access ends now, and the card may go to another guest. */
export async function returnVisitorFormCard(id: string): Promise<void> {
  try {
    await httpClient.post(VISITOR_FORM_ENDPOINTS.returnCard(id));
  } catch (err) {
    throw mapVisitorFormError(err, 'unknown');
  }
}

/** A manager accepts the request of a resident. `parkPlaceGroupId`: another park place group for the cars of the guest; null keeps the one of the request. */
export async function approveVisitorForm(id: string, parkPlaceGroupId: string | null = null): Promise<void> {
  try {
    await httpClient.post(VISITOR_FORM_ENDPOINTS.approve(id), undefined, { params: { parkPlaceGroupId } });
  } catch (err) {
    throw mapVisitorFormError(err, 'unknown');
  }
}

/** A manager turns the request of a resident down; the resident sees the reason. */
export async function rejectVisitorForm(id: string, rejectReason: string | null): Promise<void> {
  try {
    await httpClient.post(VISITOR_FORM_ENDPOINTS.reject, { id, rejectReason });
  } catch (err) {
    throw mapVisitorFormError(err, 'unknown');
  }
}

/** The units and spaces that the signed-in resident may invite guests to: they hold the contract, and the place accepts guests. */
export async function getMyVisitorFormPlaces(): Promise<VisitorFormPlace[]> {
  try {
    const { data } = await httpClient.get<VisitorFormPlace[]>(VISITOR_FORM_ENDPOINTS.myPlaces);
    return data;
  } catch (err) {
    throw mapVisitorFormError(err, 'load-failed');
  }
}

/** The park place groups of the resident's own active cars: the guest may take the place of one of them. */
export async function getMyParkPlaceGroups(): Promise<ParkPlaceGroupFullInfo[]> {
  const { data } = await httpClient.get<ParkPlaceGroupFullInfo[]>(VISITOR_FORM_ENDPOINTS.myParkPlaceGroups);
  return data;
}

/** One form of the resident's own places, read through their grid: a resident has no right to `GetById`. */
export async function getMyVisitorForm(id: string): Promise<VisitorForm> {
  try {
    const params = buildGridViewQueryParams([{ propertyName: 'Id', operator: 'equal', value: id }], [], 1, 1);
    const { data } = await httpClient.get<GridViewResponse<object>>(VISITOR_FORM_ENDPOINTS.myGridView, { params });
    if (!data.rows[0]) throw new VisitorFormError('not-found');
    return visitorFormOfRow(data.rows[0]);
  } catch (err) {
    throw err instanceof VisitorFormError ? err : mapVisitorFormError(err, 'load-failed');
  }
}

/** The signed-in resident invites a guest. The answer says whether the request waits for approval. */
export async function addMyVisitorForm(payload: VisitorFormSavePayload, isWarningAccepted: boolean): Promise<VisitorFormSaveResult> {
  try {
    const { data } = await httpClient.post<VisitorFormSaveResult>(VISITOR_FORM_ENDPOINTS.myAdd, { ...payload, isWarningAccepted });
    return data;
  } catch (err) {
    throw mapVisitorFormError(err, 'unknown');
  }
}

export async function cancelMyVisitorForm(id: string, cancelReason: string | null): Promise<void> {
  try {
    await httpClient.post(VISITOR_FORM_ENDPOINTS.myCancel, { id, cancelReason });
  } catch (err) {
    throw mapVisitorFormError(err, 'unknown');
  }
}

/** The QR code of a confirmed guest, a PNG: for the staff, or for the resident of the place. */
export async function getVisitorFormQrCode(id: string, isResident: boolean): Promise<Blob> {
  const { data } = await httpClient.get<Blob>(isResident ? VISITOR_FORM_ENDPOINTS.myQrCode(id) : VISITOR_FORM_ENDPOINTS.qrCode(id), { responseType: 'blob' });
  return data;
}

/** The photo of a guest who is known by the face, for the staff only; null without one. */
export async function getVisitorFormFaceImage(id: string): Promise<Blob | null> {
  const { data } = await httpClient.get<Blob>(VISITOR_FORM_ENDPOINTS.faceImage(id), { responseType: 'blob' });
  return data.size > 0 ? data : null;
}
