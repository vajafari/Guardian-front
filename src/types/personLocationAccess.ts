/** PersonLocationSourceEnumeration. */
export type PersonLocationSource = 1 | 2 | 3 | 4 | 5 | 6;
// 1 Manual, 2 Contract, 3 ContractElevator, 4 TempPermission, 5 ElevatorFloor, 6 Cabinet

export interface PersonLocationAccessReportFilter {
  personIds?: string[];
  locationIds?: string[];
  atDateTime?: string;
}

/** Response row from POST /api/core/Person/LocationAccessReport — not paged, one row per (person, location, source). */
export interface PersonLocationAccessFullInfo {
  personId: string;
  locationId: string;
  sourceType: PersonLocationSource;
  contractId: string | null;
  tempPermissionId: string | null;
  startDateTime: string | null;
  endDateTime: string | null;
  personNumberOnDevice: number;
  firstName: string | null;
  lastName: string | null;
  nationalId: string | null;
  locationNumber: number;
  locationTitle: string;
  contractNumber: string | null;
  contractTitle: string | null;
}
