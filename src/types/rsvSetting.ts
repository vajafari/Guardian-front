export type ReservationSlotType = 1 | 2; // 1 Minutes, 2 Daily
export type MembershipPlanDurationUnit = 1 | 2; // 1 Day, 2 PersianMonth

/** GET ReservationSetting/GetByBuildingSpaceId — camelCase; empty body when the space has none yet. */
export interface ReservationSetting {
  id: string;
  buildingSpaceId: string;
  slotType: ReservationSlotType;
  slotLengthInMinutes: number | null;
  minSlotCount: number;
  maxSlotCount: number;
  slotPrice: number;
  serviceBillingTypeId: string | null;
  depositAmount: number | null;
  cancelDeadlineInHours: number;
  earlyEntryInMinutes: number;
  maxDaysAhead: number | null;
  maxReservationsPerUnitPerMonth: number | null;
  isApprovalRequired: boolean;
}

/** POST ReservationSetting/Save body — one request per space: inserts the first time, updates after. */
export type ReservationSettingSavePayload = Omit<ReservationSetting, 'id'>;

export interface MembershipPlan {
  id: string;
  title: string;
  durationValue: number | null;
  durationUnit: MembershipPlanDurationUnit | null;
  trafficCount: number | null;
  price: number;
  isActive: boolean;
}

export interface MembershipSetting {
  id: string;
  buildingSpaceId: string;
  serviceBillingTypeId: string | null;
  isApprovalRequired: boolean;
  maxActiveMemberCount: number | null;
  membershipPlans: MembershipPlan[];
}

/** POST MembershipSetting/Save body — plans are a full-replace list: a plan without id is new, one missing from the list is deleted. */
export interface MembershipSettingSavePayload {
  buildingSpaceId: string;
  serviceBillingTypeId: string | null;
  isApprovalRequired: boolean;
  maxActiveMemberCount: number | null;
  membershipPlans: MembershipPlan[];
}

export type RsvSettingErrorCode =
  | 'setting-invalid'
  | 'not-reservable'
  | 'not-membership-enabled'
  | 'plan-invalid'
  | 'plan-needs-duration-or-traffic'
  | 'plan-title-duplicate'
  | 'plan-traffic-needs-counting-door'
  | 'billing-type-required'
  | 'billing-type-invalid'
  | 'deposit-needs-accounting-entity'
  | 'has-dependents'
  | 'not-found'
  | 'network-error'
  | 'unknown';

export class RsvSettingError extends Error {
  code: RsvSettingErrorCode;
  constructor(code: RsvSettingErrorCode) {
    super(code);
    this.code = code;
    this.name = 'RsvSettingError';
  }
}
