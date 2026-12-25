import type { ContractorContract } from './contractorContract';

/**
 * ContactorTypeEnumeration (the backend's spelling) — the contractor's field of work: 1 General, 2 Cleaning, 3 Security,
 * 4 MechanicalFacilities, 5 ElectricalFacilities, 6 Elevator, 7 FireSafety, 8 Landscaping, 9 PoolAndSports, 10 RepairAndRenovation,
 * 11 PestControl, 12 WasteCollection, 13 NetworkAndSurveillance, 14 Supply, 15 Other. Labels in `contractors.contactorTypes.<value>`.
 */
export type ContactorType = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;

export const CONTACTOR_TYPE_OPTIONS: ContactorType[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

/** Row shape from GET /api/core/Contractor/GridViewData (list). */
export interface Contractor {
  id: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  isActive: boolean;
  contactorType: ContactorType;
  subjectOfActivity: string | null;
  phoneNumber: string | null;
  address: string | null;
  description: string | null;
  economicCode: string | null;
}

/** GET /api/core/Contractor/GetById/{id} response — also carries its contracts. */
export interface ContractorFullInfo extends Contractor {
  contractsFullInfo: ContractorContract[];
}

/**
 * POST /api/core/Contractor/Add and /Update body. `contracts` stays empty: the backend ignores it, a contractor's
 * contracts are saved one by one through ContractorContract/Add, /Update and /Delete.
 */
export interface ContractorPayload {
  id: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  isActive: boolean;
  contactorType: ContactorType;
  subjectOfActivity: string | null;
  phoneNumber: string | null;
  address: string | null;
  description: string | null;
  economicCode: string | null;
  contracts: [];
}

export type ContractorErrorCode =
  | 'missing-fields'
  | 'not-found'
  | 'end-before-start'
  | 'type-invalid'
  | 'has-contracts'
  | 'in-use'
  | 'network-error'
  | 'unknown';

export class ContractorError extends Error {
  code: ContractorErrorCode;

  constructor(code: ContractorErrorCode) {
    super(code);
    this.code = code;
    this.name = 'ContractorError';
  }
}
