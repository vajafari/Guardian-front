import type { MembershipSetting } from './rsvSetting';

/** MembershipStatusEnumeration. */
export type MembershipStatus = 1 | 2 | 3 | 4 | 5 | 6 | 7; // Pending, Confirmed, Rejected, Cancelled, Expired, Closed, Finished
/** MembershipRequestSourceEnumeration. */
export type MembershipRequestSource = 1 | 2; // Manager, Resident

/** Matches DtoMembershipFullInfo — camelCase. Dates are "YYYY-MM-DD"; endDate is null for traffic-only plans. */
export interface MembershipFullInfo {
  id: string;
  buildingSpaceId: string;
  buildingSpaceTitle: string;
  buildingId: string;
  membershipPlanId: string;
  membershipPlanTitle: string;
  personId: string;
  personFullName: string;
  buildingUnitId: string;
  buildingUnitTitle: string;
  contractId: string;
  startDate: string;
  endDate: string | null;
  trafficCount: number | null;
  usedTrafficCount: number | null;
  remainingTrafficCount: number | null;
  price: number;
  status: MembershipStatus;
  requestSource: MembershipRequestSource;
  description: string | null;
  cancelReason: string | null;
  rejectReason: string | null;
}

export interface MembershipSearchFilter {
  buildingSpaceIds?: string[];
  statuses?: MembershipStatus[];
}

/** POST Membership/Add body — a manager membership is confirmed immediately. */
export interface MembershipSavePayload {
  buildingSpaceId: string;
  membershipPlanId: string;
  personId: string;
  buildingUnitId: string;
  startDate: string;
  description: string | null;
}

/**
 * Membership/ContractEndWarning and /MyContractEndWarning: does the membership go on after the contract of the member ends. Days are "YYYY-MM-DD";
 * membershipEndDate is null for a traffic-only plan, contractEndDate for a contract without an end.
 */
export interface MembershipContractEndWarning {
  hasWarning: boolean;
  membershipEndDate: string | null;
  contractEndDate: string | null;
}

/** Membership/MySpaces item — the space's setting with its active plans, joined with titles (DtoMembershipSettingFullInfo). */
export interface MyMembershipSpace extends MembershipSetting {
  buildingSpaceTitle: string;
  buildingSpaceNumber: string;
  buildingId: string;
  buildingTitle: string;
}

export type MembershipErrorCode =
  | 'not-found'
  | 'setting-not-found'
  | 'plan-not-of-space'
  | 'person-not-resident'
  | 'person-not-active'
  | 'overlaps-another'
  | 'cap-reached'
  | 'gender-has-no-window'
  | 'period-passed'
  | 'cannot-be-cancelled'
  | 'not-principal'
  | 'start-day-passed'
  | 'not-pending'
  | 'reject-reason-required'
  | 'cancel-only-before-start'
  | 'not-membership-enabled'
  | 'space-not-active'
  | 'unit-not-in-accounting-entity'
  | 'unit-not-found'
  | 'date-invalid'
  | 'network-error'
  | 'unknown';

export class MembershipError extends Error {
  code: MembershipErrorCode;
  constructor(code: MembershipErrorCode) {
    super(code);
    this.code = code;
    this.name = 'MembershipError';
  }
}
