import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { PERSON_DEVICE_ENROLL_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import {
  PersonDeviceEnrollError,
  type PersonDeviceEnroll,
  type PersonDeviceEnrollPayload,
  type PersonVisibleLightImage,
} from '../types/personDeviceEnroll';

const PRODUCER_NOT_SUPPORTED = 78;
const PERSON_STATUS_PERSON_NOT_FOUND = 6001;
const VERIFICATION_STYLE_IS_NOT_VALID = [6021, 6023, 6032, 6053];
const PRIVILEGE_IS_NOT_VALID = [6022, 6024, 6026, 6033, 6054];
const PERSON_DEVICE_ENROLL_DATA_PRODUCER_IS_NOT_VALID = 6075;
const PERSON_DEVICE_ENROLL_DATA_SDK_VERSION_IS_NOT_VALID = 6076;
const DEVICE_ENROLL_DATA_MUST_HAVE_DEVICE_NUMBER = 6077;
const DEVICE_ENROLL_DATA_MUST_NOT_HAVE_DEVICE_NUMBER = 6078;
const DEVICE_STATUS_DEVICE_NOT_FOUND = 13507;

function mapPersonDeviceEnrollError(err: unknown): PersonDeviceEnrollError {
  if (!(err instanceof AxiosError)) return new PersonDeviceEnrollError('unknown');
  if (!err.response) return new PersonDeviceEnrollError('network-error');
  if (err.response.status === 403) return new PersonDeviceEnrollError('forbidden');
  const errorCodes = extractErrorCodes(err.response.data);
  const has = (code: number) => errorCodes.includes(code);
  if (has(PRODUCER_NOT_SUPPORTED)) return new PersonDeviceEnrollError('producer-not-licensed');
  if (has(PERSON_DEVICE_ENROLL_DATA_PRODUCER_IS_NOT_VALID) || has(PERSON_DEVICE_ENROLL_DATA_SDK_VERSION_IS_NOT_VALID)) {
    return new PersonDeviceEnrollError('producer-invalid');
  }
  if (VERIFICATION_STYLE_IS_NOT_VALID.some(has)) return new PersonDeviceEnrollError('verification-style-invalid');
  if (PRIVILEGE_IS_NOT_VALID.some(has)) return new PersonDeviceEnrollError('privilege-invalid');
  if (has(DEVICE_ENROLL_DATA_MUST_HAVE_DEVICE_NUMBER)) return new PersonDeviceEnrollError('device-required');
  if (has(DEVICE_ENROLL_DATA_MUST_NOT_HAVE_DEVICE_NUMBER)) return new PersonDeviceEnrollError('device-not-allowed');
  if (has(DEVICE_STATUS_DEVICE_NOT_FOUND)) return new PersonDeviceEnrollError('device-not-found');
  if (has(PERSON_STATUS_PERSON_NOT_FOUND)) return new PersonDeviceEnrollError('person-not-found');
  return new PersonDeviceEnrollError('unknown');
}

/** Every hardware row of the person: the general ones (no device) and the device-specific ones. */
export async function getPersonDeviceEnrolls(personId: string): Promise<PersonDeviceEnroll[]> {
  try {
    const { data } = await httpClient.get<PersonDeviceEnroll[]>(PERSON_DEVICE_ENROLL_ENDPOINTS.getByPersonId(personId));
    return data ?? [];
  } catch (err) {
    throw mapPersonDeviceEnrollError(err);
  }
}

/** The person's visible-light (face photo) templates, one per producer, as the devices captured them. */
export async function getPersonVisibleLightImages(personId: string): Promise<PersonVisibleLightImage[]> {
  try {
    const { data } = await httpClient.get<PersonVisibleLightImage[]>(PERSON_DEVICE_ENROLL_ENDPOINTS.getVisibleImages(personId));
    return data ?? [];
  } catch (err) {
    throw mapPersonDeviceEnrollError(err);
  }
}

/**
 * Saves a row and resyncs the person (the device results are published centrally by httpClient). A general row (deviceId null)
 * is upserted by person + producer + SDK; a device row is added or updated, and its producer/SDK come from the device.
 */
export async function savePersonDeviceEnroll(payload: PersonDeviceEnrollPayload, isNew: boolean): Promise<void> {
  const url = payload.deviceId === null
    ? PERSON_DEVICE_ENROLL_ENDPOINTS.saveGeneral
    : isNew ? PERSON_DEVICE_ENROLL_ENDPOINTS.add : PERSON_DEVICE_ENROLL_ENDPOINTS.update;
  try {
    await httpClient.post(url, payload);
  } catch (err) {
    throw mapPersonDeviceEnrollError(err);
  }
}

export async function deletePersonVisibleLightImage(id: string): Promise<void> {
  try {
    await httpClient.post(PERSON_DEVICE_ENROLL_ENDPOINTS.deleteVisibleImage(id));
  } catch (err) {
    throw mapPersonDeviceEnrollError(err);
  }
}

export async function deletePersonDeviceEnroll(id: string): Promise<void> {
  try {
    await httpClient.post(PERSON_DEVICE_ENROLL_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapPersonDeviceEnrollError(err);
  }
}
