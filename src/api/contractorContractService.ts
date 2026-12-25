import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { CONTRACTOR_CONTRACT_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import {
  ContractorContractError,
  type ContractorContract,
  type ContractorContractPayload,
} from '../types/contractorContract';

/** Delete of a contract that still has people under it (Person.ContractorContractId): the database refuses. */
const GENERAL_OBJECT_HAS_FOREIGN_KEY_CONSTRAINT = 10;
const CONTRACTOR_STATUS_CONTRACT_START_DATE_IS_NOT_VALID = 3604;
const CONTRACTOR_STATUS_CONTRACT_TITLE_IS_NOT_VALID = 3605;
const CONTRACTOR_STATUS_CONTRACT_NUMBER_IS_NOT_VALID = 3606;
const CONTRACTOR_STATUS_CONTRACT_NOT_FOUND_OR_NO_ACCESS = 3611;
const CONTRACTOR_STATUS_CONTRACT_NUMBER_MUST_BE_UNIQUE = 3613;

/** A row of GET /api/core/ContractorContract/GridViewData: PascalCase, "" instead of null for empty text and dates. */
export interface ContractorContractGridRow {
  Id: string;
  ContractorId: string;
  ContractorTitle: string;
  Title: string;
  ContractNumber: string;
  StartDate: string;
  EndDate: string;
  Description: string;
  IsActive: boolean;
  PersonCount: number;
}

function emptyToNull(value: string): string | null {
  return value === '' ? null : value;
}

export function mapContractorContractGridRow(row: ContractorContractGridRow): ContractorContract {
  return {
    id: row.Id,
    contractorId: row.ContractorId,
    title: row.Title,
    contractNumber: row.ContractNumber,
    startDate: emptyToNull(row.StartDate),
    endDate: emptyToNull(row.EndDate),
    description: emptyToNull(row.Description),
    isActive: row.IsActive,
  };
}

function mapContractorContractError(err: unknown): ContractorContractError {
  if (!(err instanceof AxiosError)) {
    return new ContractorContractError('unknown');
  }
  if (!err.response) {
    return new ContractorContractError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(CONTRACTOR_STATUS_CONTRACT_NOT_FOUND_OR_NO_ACCESS)) {
    return new ContractorContractError('not-found');
  }
  if (errorCodes.includes(CONTRACTOR_STATUS_CONTRACT_TITLE_IS_NOT_VALID)
    || errorCodes.includes(CONTRACTOR_STATUS_CONTRACT_NUMBER_IS_NOT_VALID)) {
    return new ContractorContractError('missing-fields');
  }
  if (errorCodes.includes(CONTRACTOR_STATUS_CONTRACT_START_DATE_IS_NOT_VALID)) {
    return new ContractorContractError('end-before-start');
  }
  if (errorCodes.includes(CONTRACTOR_STATUS_CONTRACT_NUMBER_MUST_BE_UNIQUE)) {
    return new ContractorContractError('number-duplicate');
  }
  if (errorCodes.includes(GENERAL_OBJECT_HAS_FOREIGN_KEY_CONSTRAINT)) {
    return new ContractorContractError('in-use');
  }
  return new ContractorContractError('unknown');
}

/**
 * Every contract of one contractor (camelCase), for the contract choice of the people tab — by contract number, like the contract
 * grid (the endpoint answers in no particular order).
 */
export async function getContractorContracts(contractorId: string): Promise<ContractorContract[]> {
  const { data } = await httpClient.get<ContractorContract[] | null>(CONTRACTOR_CONTRACT_ENDPOINTS.getAllByContractorId(contractorId));
  return [...(data ?? [])].sort((a, b) => a.contractNumber.localeCompare(b.contractNumber, undefined, { numeric: true }));
}

export async function addContractorContract(payload: ContractorContractPayload): Promise<void> {
  if (!payload.title.trim() || !payload.contractNumber.trim()) {
    throw new ContractorContractError('missing-fields');
  }

  try {
    await httpClient.post(CONTRACTOR_CONTRACT_ENDPOINTS.add, payload);
  } catch (err) {
    throw mapContractorContractError(err);
  }
}

export async function updateContractorContract(payload: ContractorContractPayload): Promise<void> {
  if (!payload.title.trim() || !payload.contractNumber.trim()) {
    throw new ContractorContractError('missing-fields');
  }

  try {
    await httpClient.post(CONTRACTOR_CONTRACT_ENDPOINTS.update, payload);
  } catch (err) {
    throw mapContractorContractError(err);
  }
}

export async function deleteContractorContract(id: string): Promise<void> {
  try {
    await httpClient.post(CONTRACTOR_CONTRACT_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapContractorContractError(err);
  }
}
