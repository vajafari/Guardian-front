import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { PERSON_ENDPOINTS } from './config';
import { buildGridViewQueryParams } from './gridViewProtocol';
import type { GridViewResponse } from '../types/gridView';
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

export async function getPersonById(id: string): Promise<PersonFullInfo | null> {
  const searchParams = new URLSearchParams();
  searchParams.append('Ids', id);
  const { data } = await httpClient.get<PersonFullInfo | null>(
    `${PERSON_ENDPOINTS.getById}?${searchParams.toString()}`,
  );
  return data ?? null;
}

function mapPersonError(err: unknown): PersonError {
  if (!(err instanceof AxiosError)) {
    return new PersonError('unknown');
  }
  if (!err.response) {
    return new PersonError('network-error');
  }
  return new PersonError('unknown');
}

export async function addPerson(payload: PersonPayload): Promise<void> {
  if (!payload.firstName.trim() || !payload.lastName.trim() || (payload.gender !== 1 && payload.gender !== 2)) {
    throw new PersonError('missing-fields');
  }

  try {
    await httpClient.post(PERSON_ENDPOINTS.add, payload);
  } catch (err) {
    throw mapPersonError(err);
  }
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

export async function activatePerson(payload: PersonActivateRequest): Promise<void> {
  try {
    await httpClient.post(PERSON_ENDPOINTS.activate, payload);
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
