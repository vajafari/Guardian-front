/** PersonLocationSourceEnumeration. */
export type PersonLocationSource = 1 | 2 | 3 | 5 | 6;
// 1 Manual, 2 Contract, 3 ContractElevator, 5 ElevatorFloor, 6 Cabinet (4, TempPermission, was removed in the backend)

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
  personNumberOnDevice: number;
  firstName: string | null;
  lastName: string | null;
  nationalId: string | null;
  locationNumber: number;
  locationTitle: string;
  /** The person's own start/end (SQL `date`). */
  personStartDate: string;
  personEndDate: string | null;
  personIsActive: boolean;
  contractNumber: string | null;
  contractTitle: string | null;
  /** Filled for the contract sources (2, 3) only; SQL `date`. */
  contractStartDate: string | null;
  contractEndDate: string | null;
}
