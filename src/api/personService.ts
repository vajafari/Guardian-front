import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { PERSON_ENDPOINTS } from './config';
import { buildGridViewQueryParams } from './gridViewProtocol';
import { extractErrorCodes } from './errorCodes';
import type { GridViewResponse } from '../types/gridView';
import type { PersonAndDeviceOperationResult } from '../types/guardianControllerBoard';
import {
  PersonError,
  type PersonActivateRequest,
  type PersonFullInfo,
  type PersonFullInfoWithDeviceGridRow,
  type PersonInactivateRequest,
  type PersonPayload,
  type PersonSummary,
} from '../types/person';

export interface SearchPersonsOptions {
  itemsPerPage?: number;
  isActive?: boolean | null;
  signal?: AbortSignal;
}

function encodeSearchQuery(text: string): string {
  if (!text) {
    return '';
  }
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

export async function searchPersonsByFullName(
  query: string,
  { itemsPerPage = 50, isActive = true, signal }: SearchPersonsOptions = {},
): Promise<PersonSummary[]> {
  const { data } = await httpClient.get<PersonSummary[]>(
    PERSON_ENDPOINTS.searchSummaryByFullName(itemsPerPage, isActive === null ? 2 : isActive ? 1 : 0),
    { params: { q: encodeSearchQuery(query) }, signal },
  );
  return data;
}

export async function getFirstUnusedPersonNumberOnDevice(): Promise<number> {
  const { data } = await httpClient.get<number>(PERSON_ENDPOINTS.getFirstUnusedPersonNumberOnDevice);
  return data;
}

export async function getPersonSummaries(ids: readonly string[], signal?: AbortSignal): Promise<PersonSummary[]> {
  const people: PersonSummary[] = [];
  for (let offset = 0; offset < ids.length; offset += 500) {
    const { data } = await httpClient.post<PersonSummary[]>(
      PERSON_ENDPOINTS.getSummaryByIds, { ids: ids.slice(offset, offset + 500) }, { signal },
    );
    people.push(...data);
  }
  return people;
}

export async function getPeopleFullInfoWithDevice(ids: readonly string[], signal?: AbortSignal): Promise<PersonFullInfoWithDeviceGridRow[]> {
  const people: PersonFullInfoWithDeviceGridRow[] = [];
  // Keep the encoded GUID filter short enough for the server's query-string limit.
  const batchSize = 40;
  for (let offset = 0; offset < ids.length; offset += batchSize) {
    const batch = ids.slice(offset, offset + batchSize);
    const params = buildGridViewQueryParams([{ propertyName: 'Id', operator: 'contain', value: batch.join(',') }], [], 1, batch.length);
    const { data } = await httpClient.get<GridViewResponse<PersonFullInfoWithDeviceGridRow>>(
      PERSON_ENDPOINTS.gridFullInfoWithDevice, { params, signal },
    );
    if (!Array.isArray(data?.rows)) throw new Error('Invalid person grid response');
    people.push(...data.rows);
  }
  return people;
}

/** `includeLocations` also reads the person's direct locations (personLocations). */
export async function getPersonById(id: string, { includeLocations = false } = {}): Promise<PersonFullInfo | null> {
  const searchParams = new URLSearchParams();
  searchParams.append('Ids', id);
  if (includeLocations) searchParams.append('IncludePersonLocations', 'true');
  const { data } = await httpClient.get<PersonFullInfo | null>(
    `${PERSON_ENDPOINTS.getById}?${searchParams.toString()}`,
  );
  return data ?? null;
}

/** The person's photo (Person/GetImage), or null when there is none (the backend answers 204 without a body). */
export async function getPersonImage(personId: string): Promise<Blob | null> {
  const { data, status } = await httpClient.get<Blob>(PERSON_ENDPOINTS.getImage(personId), { responseType: 'blob' });
  return status === 204 || !data || data.size === 0 ? null : data;
}

const PERSON_STATUS_PERSON_NOT_FOUND = 6001;
const PERSON_STATUS_EMAIL_IS_NOT_VALID = 6006;
const PERSON_STATUS_PERSON_NUMBER_ON_DEVICE_MUST_BE_UNIQUE = 6020;
const PERSON_STATUS_PERSON_NUMBER_ON_DEVICE_IS_NOT_VALID = 6029;
const PERSON_STATUS_NATIONAL_ID_MUST_BE_UNIQUE = 6040;
const PERSON_STATUS_NATIONAL_ID_IS_NOT_VALID = 6072;
const PERSON_STATUS_UNIQUE_IDENTIFICATION_CODE_ID_MANDATORY = 6074;
const PERSON_STATUS_END_DATE_MUST_BE_GREATER_THAN_START_DATE = 6008;
/** Both "activate an active person" and "inactivate an inactive person" (another user changed the status first). */
const PERSON_STATUS_ALREADY_IN_THAT_STATUS = 6031;
/** Person/Update with a new photo: the temp upload is gone (17), has no file name (18) or a bad extension (12). */
const UPLOADED_EXTENSION_FILE_IS_NOT_VALID = 12;
const GENERAL_UPLOADED_FILE_CAN_NOT_FOUND = 17;
const GENERAL_FILE_NAME_IS_EMPTY = 18;

function mapPersonError(err: unknown): PersonError {
  if (!(err instanceof AxiosError)) {
    return new PersonError('unknown');
  }
  if (!err.response) {
    return new PersonError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(PERSON_STATUS_PERSON_NOT_FOUND)) {
    return new PersonError('not-found');
  }
  if (errorCodes.includes(PERSON_STATUS_END_DATE_MUST_BE_GREATER_THAN_START_DATE)) {
    return new PersonError('end-before-start');
  }
  if (errorCodes.includes(PERSON_STATUS_ALREADY_IN_THAT_STATUS)) {
    return new PersonError('status-already-changed');
  }
  if (errorCodes.includes(PERSON_STATUS_PERSON_NUMBER_ON_DEVICE_MUST_BE_UNIQUE)) {
    return new PersonError('number-duplicate');
  }
  if (errorCodes.includes(PERSON_STATUS_PERSON_NUMBER_ON_DEVICE_IS_NOT_VALID)) {
    return new PersonError('number-invalid');
  }
  if (errorCodes.includes(PERSON_STATUS_NATIONAL_ID_MUST_BE_UNIQUE)) {
    return new PersonError('national-id-duplicate');
  }
  if (errorCodes.includes(PERSON_STATUS_NATIONAL_ID_IS_NOT_VALID)) {
    return new PersonError('national-id-invalid');
  }
  if (errorCodes.includes(PERSON_STATUS_UNIQUE_IDENTIFICATION_CODE_ID_MANDATORY)) {
    return new PersonError('unique-code-required');
  }
  if (errorCodes.includes(PERSON_STATUS_EMAIL_IS_NOT_VALID)) {
    return new PersonError('email-invalid');
  }
  if ([UPLOADED_EXTENSION_FILE_IS_NOT_VALID, GENERAL_UPLOADED_FILE_CAN_NOT_FOUND, GENERAL_FILE_NAME_IS_EMPTY]
    .some((code) => errorCodes.includes(code))) {
    return new PersonError('image-invalid');
  }
  return new PersonError('unknown');
}

/** The id of the person with this number on device (unique), from the person summary grid; null when not found. */
async function findPersonIdByNumber(personNumberOnDevice: number): Promise<string | null> {
  const params = buildGridViewQueryParams(
    [{ propertyName: 'PersonNumberOnDevice', operator: 'equal', value: String(personNumberOnDevice) }], [], 1, 1,
  );
  const { data } = await httpClient.get<GridViewResponse<{ Id: string }>>(PERSON_ENDPOINTS.gridView, { params });
  return data?.rows?.[0]?.Id ?? null;
}

/**
 * Adds the person and returns its id. Person/Add gives the person an id of its own and answers with the device results only,
 * so the id is read back by the person's number on device; null when that read fails (the person is saved anyway).
 */
export async function addPerson(payload: PersonPayload): Promise<string | null> {
  if (!payload.firstName.trim() || !payload.lastName.trim() || (payload.gender !== 1 && payload.gender !== 2)) {
    throw new PersonError('missing-fields');
  }

  try {
    await httpClient.post(PERSON_ENDPOINTS.add, payload);
  } catch (err) {
    throw mapPersonError(err);
  }
  return findPersonIdByNumber(payload.personNumberOnDevice).catch(() => null);
}

export async function updatePerson(payload: PersonPayload): Promise<void> {
  if (!payload.firstName.trim() || !payload.lastName.trim() || (payload.gender !== 1 && payload.gender !== 2)) {
    throw new PersonError('missing-fields');
  }

  try {
    await httpClient.post(PERSON_ENDPOINTS.update, payload);
  } catch (err) {
    throw mapPersonError(err);
  }
}

/**
 * Puts a saved person under a contract of a contractor, or (null) out of any contract: the person is read and sent back with
 * only the contract changed — and the type set to «پرسنل پیمانکار» when a contract is given. The photo and the direct locations
 * stay as they are, and the person is not synced with the devices (the contract is not something the devices hold).
 * Throws PersonError — also `missing-fields` for an old person without a gender, which must be completed on the person's page.
 */
export async function setPersonContractorContract(personId: string, contractorContractId: string | null): Promise<void> {
  let person: PersonFullInfo | null;
  try {
    person = await getPersonById(personId);
  } catch (err) {
    throw mapPersonError(err);
  }
  if (!person) {
    throw new PersonError('not-found');
  }
  await updatePerson({
    id: person.id,
    personType: contractorContractId ? 2 : person.personType,
    gender: person.gender as PersonPayload['gender'],
    contractorContractId,
    personNumberOnDevice: person.personNumberOnDevice,
    firstName: person.firstName ?? '',
    lastName: person.lastName ?? '',
    nationalId: person.nationalId || null,
    otherUniqueIdentificationCode: person.otherUniqueIdentificationCode || null,
    cellPhoneNumber: person.cellPhoneNumber || null,
    fixedTel: person.fixedTel || null,
    email: person.email || null,
    address: person.address || null,
    fatherName: person.fatherName || null,
    startDate: person.startDate,
    endDate: person.endDate ?? null,
    birthday: person.birthday || null,
    emergencyContacts: person.emergencyContacts || null,
    additionalDescription: person.additionalDescription || null,
    isActive: person.isActive,
    fieldOfStudyId: person.fieldOfStudyId || null,
    positionId: person.positionId || null,
    inactiveDescription: person.inactiveDescription ?? null,
    description: person.description || null,
    locationIds: null,
    updateLocations: false,
    syncWithDevices: false,
    hasImage: false,
    imagePath: null,
    isImageChanged: false,
  });
}

export async function activatePerson(payload: PersonActivateRequest): Promise<void> {
  try {
    await httpClient.post(PERSON_ENDPOINTS.activate, payload);
  } catch (err) {
    throw mapPersonError(err);
  }
}

/** Sends the person to every device of their allowed locations and removes them from the others; [] when sync is off. */
export async function syncPerson(personId: string): Promise<PersonAndDeviceOperationResult[]> {
  try {
    const { data } = await httpClient.post<PersonAndDeviceOperationResult[]>(PERSON_ENDPOINTS.sync(personId), undefined,
      { ownDeviceResults: true });
    return data ?? [];
  } catch (err) {
    throw mapPersonError(err);
  }
}

export async function inactivatePerson(payload: PersonInactivateRequest): Promise<void> {
  if (!payload.reasonOfInactive.trim()) {
    throw new PersonError('missing-fields');
  }

  try {
    await httpClient.post(PERSON_ENDPOINTS.inactivate, payload);
  } catch (err) {
    throw mapPersonError(err);
  }
}
