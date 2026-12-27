import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { RSV_SETTING_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import {
  RsvSettingError,
  type MembershipSetting,
  type MembershipSettingSavePayload,
  type ReservationSetting,
  type ReservationSettingSavePayload,
} from '../types/rsvSetting';

const RESERVATION_SETTING_NOT_FOUND = 39000;
const RESERVATION_SETTING_IS_NOT_VALID = 39001;
const BUILDING_SPACE_IS_NOT_RESERVABLE = 39002;
const MEMBERSHIP_SETTING_NOT_FOUND = 39010;
const MEMBERSHIP_SETTING_IS_NOT_VALID = 39011;
const BUILDING_SPACE_IS_NOT_MEMBERSHIP_ENABLED = 39012;
const MEMBERSHIP_PLAN_IS_NOT_VALID = 39013;
const MEMBERSHIP_PLAN_NEEDS_DURATION_OR_TRAFFIC_COUNT = 39014;
const MEMBERSHIP_PLAN_TITLE_MUST_BE_UNIQUE = 39015;
const MEMBERSHIP_PLAN_TRAFFIC_COUNT_NEEDS_COUNTING_DOOR = 39016;
const SERVICE_BILLING_TYPE_IS_REQUIRED = 39020;
const SERVICE_BILLING_TYPE_IS_NOT_VALID = 39021;
const RESERVATION_SETTING_DEPOSIT_NEEDS_ACCOUNTING_ENTITY = 39022;
const GENERAL_OBJECT_HAS_FOREIGN_KEY_CONSTRAINT = 10;

function mapRsvSettingError(err: unknown): RsvSettingError {
  if (!(err instanceof AxiosError)) return new RsvSettingError('unknown');
  if (!err.response) return new RsvSettingError('network-error');
  const codes = extractErrorCodes(err.response.data);
  if (codes.includes(MEMBERSHIP_PLAN_NEEDS_DURATION_OR_TRAFFIC_COUNT)) return new RsvSettingError('plan-needs-duration-or-traffic');
  if (codes.includes(MEMBERSHIP_PLAN_TITLE_MUST_BE_UNIQUE)) return new RsvSettingError('plan-title-duplicate');
  if (codes.includes(MEMBERSHIP_PLAN_TRAFFIC_COUNT_NEEDS_COUNTING_DOOR)) return new RsvSettingError('plan-traffic-needs-counting-door');
  if (codes.includes(MEMBERSHIP_PLAN_IS_NOT_VALID)) return new RsvSettingError('plan-invalid');
  if (codes.includes(SERVICE_BILLING_TYPE_IS_REQUIRED)) return new RsvSettingError('billing-type-required');
  if (codes.includes(SERVICE_BILLING_TYPE_IS_NOT_VALID)) return new RsvSettingError('billing-type-invalid');
  if (codes.includes(RESERVATION_SETTING_DEPOSIT_NEEDS_ACCOUNTING_ENTITY)) return new RsvSettingError('deposit-needs-accounting-entity');
  if (codes.includes(BUILDING_SPACE_IS_NOT_RESERVABLE)) return new RsvSettingError('not-reservable');
  if (codes.includes(BUILDING_SPACE_IS_NOT_MEMBERSHIP_ENABLED)) return new RsvSettingError('not-membership-enabled');
  if (codes.includes(RESERVATION_SETTING_IS_NOT_VALID) || codes.includes(MEMBERSHIP_SETTING_IS_NOT_VALID)) return new RsvSettingError('setting-invalid');
  if (codes.includes(RESERVATION_SETTING_NOT_FOUND) || codes.includes(MEMBERSHIP_SETTING_NOT_FOUND)) return new RsvSettingError('not-found');
  if (codes.includes(GENERAL_OBJECT_HAS_FOREIGN_KEY_CONSTRAINT)) return new RsvSettingError('has-dependents');
  return new RsvSettingError('unknown');
}

/** The backend answers with an empty body for a space that has no setting yet. */
export async function getReservationSetting(buildingSpaceId: string): Promise<ReservationSetting | null> {
  const { data } = await httpClient.get<ReservationSetting | ''>(RSV_SETTING_ENDPOINTS.getReservationSetting(buildingSpaceId));
  return data || null;
}

export async function saveReservationSetting(payload: ReservationSettingSavePayload): Promise<void> {
  try {
    await httpClient.post(RSV_SETTING_ENDPOINTS.saveReservationSetting, payload);
  } catch (err) {
    throw mapRsvSettingError(err);
  }
}

export async function deleteReservationSetting(id: string): Promise<void> {
  try {
    await httpClient.post(RSV_SETTING_ENDPOINTS.deleteReservationSetting(id));
  } catch (err) {
    throw mapRsvSettingError(err);
  }
}

export async function getMembershipSetting(buildingSpaceId: string): Promise<MembershipSetting | null> {
  const { data } = await httpClient.get<MembershipSetting | ''>(RSV_SETTING_ENDPOINTS.getMembershipSetting(buildingSpaceId));
  return data || null;
}

export async function saveMembershipSetting(payload: MembershipSettingSavePayload): Promise<void> {
  try {
    await httpClient.post(RSV_SETTING_ENDPOINTS.saveMembershipSetting, payload);
  } catch (err) {
    throw mapRsvSettingError(err);
  }
}

export async function deleteMembershipSetting(id: string): Promise<void> {
  try {
    await httpClient.post(RSV_SETTING_ENDPOINTS.deleteMembershipSetting(id));
  } catch (err) {
    throw mapRsvSettingError(err);
  }
}
