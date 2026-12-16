import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { CONTRACTOR_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { buildGridViewQueryParams } from './gridViewProtocol';
import type { GridViewResponse } from '../types/gridView';
import { ContractorError, type Contractor, type ContractorFullInfo, type ContractorPayload } from '../types/contractor';

const GENERAL_OBJECT_HAS_FOREIGN_KEY_CONSTRAINT = 10;
const CONTRACTOR_STATUS_NOT_FOUND_OR_NO_ACCESS = 3601;
const CONTRACTOR_STATUS_TITLE_IS_NOT_VALID = 3602;
const CONTRACTOR_STATUS_START_DATE_IS_NOT_VALID = 3603;
const CONTRACTOR_STATUS_CANNOT_DELETE_WITH_CONTRACTS = 3616;
const CONTRACTOR_STATUS_CONTACTOR_TYPE_IS_NOT_VALID = 3617;

/**
 * GridViewData rows come back PascalCase (unlike every other endpoint in this
 * app, which is camelCase) and use "" instead of null for empty fields —
 * this maps that shape to the rest of the app's convention.
 */
export interface ContractorGridRow {
  Id: string;
  Title: string;
  StartDate: string;
  EndDate: string;
  IsActive: boolean;
  ContactorType: number;
  SubjectOfActivity: string;
  PhoneNumber: string;
  Address: string;
  Description: string;
  EconomicCode: string;
  ContractCount: number;
  PersonCount: number;
}

function emptyToNull(value: string): string | null {
  return value === '' ? null : value;
}

export function mapContractorGridRow(row: ContractorGridRow): Contractor {
  return {
    id: row.Id,
    title: row.Title,
    startDate: emptyToNull(row.StartDate),
    endDate: emptyToNull(row.EndDate),
    isActive: row.IsActive,
    contactorType: row.ContactorType as Contractor['contactorType'],
    subjectOfActivity: emptyToNull(row.SubjectOfActivity),
    phoneNumber: emptyToNull(row.PhoneNumber),
    address: emptyToNull(row.Address),
    description: emptyToNull(row.Description),
    economicCode: emptyToNull(row.EconomicCode),
  };
}

function mapContractorError(err: unknown): ContractorError {
  if (!(err instanceof AxiosError)) {
    return new ContractorError('unknown');
  }
  if (!err.response) {
    return new ContractorError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(CONTRACTOR_STATUS_NOT_FOUND_OR_NO_ACCESS)) {
    return new ContractorError('not-found');
  }
  if (errorCodes.includes(CONTRACTOR_STATUS_TITLE_IS_NOT_VALID)) {
    return new ContractorError('missing-fields');
  }
  if (errorCodes.includes(CONTRACTOR_STATUS_START_DATE_IS_NOT_VALID)) {
    return new ContractorError('end-before-start');
  }
  if (errorCodes.includes(CONTRACTOR_STATUS_CONTACTOR_TYPE_IS_NOT_VALID)) {
    return new ContractorError('type-invalid');
  }
  if (errorCodes.includes(CONTRACTOR_STATUS_CANNOT_DELETE_WITH_CONTRACTS)) {
    return new ContractorError('has-contracts');
  }
  // Delete only: something else still points at the contractor (a user group's contractors, for one) and the database refuses.
  if (errorCodes.includes(GENERAL_OBJECT_HAS_FOREIGN_KEY_CONSTRAINT)) {
    return new ContractorError('in-use');
  }
  return new ContractorError('unknown');
}

export async function listContractors(): Promise<Contractor[]> {
  const { data } = await httpClient.get<{ rows: ContractorGridRow[] }>(CONTRACTOR_ENDPOINTS.gridView);
  return data.rows.map(mapContractorGridRow);
}

export async function getContractorById(id: string): Promise<ContractorFullInfo | null> {
  const { data } = await httpClient.get<ContractorFullInfo | null>(CONTRACTOR_ENDPOINTS.getById(id));
  return data ?? null;
}

/** The newest contractor with exactly this title, from the contractor grid; null when there is none or the title cannot be searched. */
async function findNewestContractorByTitle(title: string): Promise<Contractor | null> {
  const params = buildGridViewQueryParams(
    [{ propertyName: 'Title', operator: 'equal', value: title }], [{ propertyName: 'InsertedAt', direction: 'desc' }], 1, 1,
  );
  const { data } = await httpClient.get<GridViewResponse<ContractorGridRow>>(CONTRACTOR_ENDPOINTS.gridView, { params });
  const row = data?.rows?.[0];
  return row ? mapContractorGridRow(row) : null;
}

/**
 * Adds the contractor and returns it. Contractor/Add gives the contractor an id of its own and answers with nothing, so the
 * saved contractor is read back by its title (the newest one); null when that read fails (the contractor is saved anyway).
 */
export async function addContractor(payload: ContractorPayload): Promise<Contractor | null> {
  if (!payload.title.trim()) {
    throw new ContractorError('missing-fields');
  }

  try {
    await httpClient.post(CONTRACTOR_ENDPOINTS.add, payload);
  } catch (err) {
    throw mapContractorError(err);
  }
  return findNewestContractorByTitle(payload.title.trim()).catch(() => null);
}

export async function updateContractor(payload: ContractorPayload): Promise<void> {
  if (!payload.title.trim()) {
    throw new ContractorError('missing-fields');
  }

  try {
    await httpClient.post(CONTRACTOR_ENDPOINTS.update, payload);
  } catch (err) {
    throw mapContractorError(err);
  }
}

export async function deleteContractor(id: string): Promise<void> {
  try {
    await httpClient.post(CONTRACTOR_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapContractorError(err);
  }
}
