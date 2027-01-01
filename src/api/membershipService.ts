import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { RSV_MEMBERSHIP_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import type { PersonAndDeviceOperationResult } from '../types/guardianControllerBoard';
import {
  MembershipError,
  type MembershipContractEndWarning,
  type MembershipErrorCode,
  type MembershipFullInfo,
  type MembershipSavePayload,
  type MembershipSearchFilter,
  type MembershipStatus,
  type MyMembershipSpace,
} from '../types/membership';

const CODE_TO_ERROR: Array<[number, MembershipErrorCode]> = [
  [39200, 'not-found'],
  [39201, 'setting-not-found'],
  [39202, 'plan-not-of-space'],
  [39203, 'person-not-resident'],
  [39204, 'person-not-active'],
  [39205, 'overlaps-another'],
  [39206, 'cap-reached'],
  [39207, 'gender-has-no-window'],
  [39208, 'period-passed'],
  [39209, 'cannot-be-cancelled'],
  [39210, 'not-principal'],
  [39211, 'start-day-passed'],
  [39212, 'not-pending'],
  [39213, 'reject-reason-required'],
  [39214, 'cancel-only-before-start'],
  [39012, 'not-membership-enabled'],
  [39102, 'space-not-active'],
  [39023, 'unit-not-in-accounting-entity'],
  [4506, 'unit-not-found'],
  [73, 'date-invalid'],
];

function mapMembershipError(err: unknown): MembershipError {
  if (!(err instanceof AxiosError)) return new MembershipError('unknown');
  if (!err.response) return new MembershipError('network-error');
  const codes = extractErrorCodes(err.response.data);
  const match = CODE_TO_ERROR.find(([code]) => codes.includes(code));
  return new MembershipError(match ? match[1] : 'unknown');
}

export async function searchMemberships(filter: MembershipSearchFilter): Promise<MembershipFullInfo[]> {
  const { data } = await httpClient.post<MembershipFullInfo[]>(RSV_MEMBERSHIP_ENDPOINTS.search, { filter });
  return data;
}

export async function addMembership(payload: MembershipSavePayload): Promise<PersonAndDeviceOperationResult[]> {
  try {
    const { data } = await httpClient.post<PersonAndDeviceOperationResult[]>(RSV_MEMBERSHIP_ENDPOINTS.add, payload);
    return data ?? [];
  } catch (err) {
    throw mapMembershipError(err);
  }
}

/**
 * Asked before the save, with its body: a membership that outlives the contract of the member is saved, but it is closed when the contract ends.
 * A membership that cannot be saved is refused here with the error of the save. `isResident`: the resident asks for it, not the manager.
 */
export async function getMembershipContractEndWarning(payload: MembershipSavePayload, isResident: boolean): Promise<MembershipContractEndWarning> {
  try {
    const { data } = await httpClient.post<MembershipContractEndWarning>(
      isResident ? RSV_MEMBERSHIP_ENDPOINTS.myContractEndWarning : RSV_MEMBERSHIP_ENDPOINTS.contractEndWarning, payload);
    return data;
  } catch (err) {
    throw mapMembershipError(err);
  }
}

/** Pending or not-yet-started → cancelled; a confirmed membership from its start day on is closed (no refund). */
export async function cancelMembership(id: string, cancelReason: string | null): Promise<PersonAndDeviceOperationResult[]> {
  try {
    const { data } = await httpClient.post<PersonAndDeviceOperationResult[]>(RSV_MEMBERSHIP_ENDPOINTS.cancel, { id, cancelReason });
    return data ?? [];
  } catch (err) {
    throw mapMembershipError(err);
  }
}

export async function approveMembership(id: string): Promise<PersonAndDeviceOperationResult[]> {
  try {
    const { data } = await httpClient.post<PersonAndDeviceOperationResult[]>(RSV_MEMBERSHIP_ENDPOINTS.approve(id));
    return data ?? [];
  } catch (err) {
    throw mapMembershipError(err);
  }
}

export async function rejectMembership(id: string, rejectReason: string): Promise<void> {
  if (!rejectReason.trim()) throw new MembershipError('reject-reason-required');
  try {
    await httpClient.post(RSV_MEMBERSHIP_ENDPOINTS.reject, { id, rejectReason });
  } catch (err) {
    throw mapMembershipError(err);
  }
}

export async function getMyMembershipSpaces(): Promise<MyMembershipSpace[]> {
  const { data } = await httpClient.get<MyMembershipSpace[]>(RSV_MEMBERSHIP_ENDPOINTS.mySpaces);
  return data;
}

/** Returns the created membership's status: 1 = waiting for approval, 2 = confirmed. */
export async function addMyMembership(payload: MembershipSavePayload): Promise<MembershipStatus> {
  try {
    const { data } = await httpClient.post<{ status: MembershipStatus }>(RSV_MEMBERSHIP_ENDPOINTS.myAdd, payload);
    return data.status;
  } catch (err) {
    throw mapMembershipError(err);
  }
}

export async function searchMyMemberships(filter: MembershipSearchFilter): Promise<MembershipFullInfo[]> {
  const { data } = await httpClient.post<MembershipFullInfo[]>(RSV_MEMBERSHIP_ENDPOINTS.mySearch, { filter });
  return data;
}

export async function cancelMyMembership(id: string, cancelReason: string | null): Promise<void> {
  try {
    await httpClient.post(RSV_MEMBERSHIP_ENDPOINTS.myCancel, { id, cancelReason });
  } catch (err) {
    throw mapMembershipError(err);
  }
}
