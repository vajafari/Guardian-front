/** PersonDoorAccessSourceEnumeration: where an access comes from. 1 access group, 2 contract, 3 temporary access. */
export type PersonDoorAccessSource = 1 | 2 | 3;

/** POST /api/core/Person/DoorAccessReport body. An empty list (or none) means no restriction. */
export interface PersonDoorAccessReportFilter {
  personIds?: string[];
  doorIds?: string[];
  /** The moment the access is checked at (an instant); empty = now. */
  atDateTime?: string;
}

/**
 * Response row of POST /api/core/Person/DoorAccessReport (matches DtoPersonDoorAccessFullInfo) — not paged. A person who
 * passes a door in several ways has one row per origin. Nothing is stored: the backend derives it from the groups, the
 * contracts and the temporary accesses.
 */
export interface PersonDoorAccess {
  personId: string;
  doorId: string;
  /** The board of the door. */
  deviceId: string;
  readerDeviceId: string | null;
  sourceType: PersonDoorAccessSource;
  accessLevelId: string;
  accessGroupId: string | null;
  contractId: string | null;
  tempAccessId: string | null;
  personNumberOnDevice: number;
  firstName: string | null;
  lastName: string | null;
  nationalId: string | null;
  /** The person's own start/end (SQL `date`). */
  personStartDate: string;
  personEndDate: string | null;
  /** An inactive person is listed, but does not pass any door. */
  personIsActive: boolean;
  doorNumber: number;
  doorTitle: string;
  deviceNumber: number;
  deviceTitle: string;
  accessLevelNumber: number;
  accessLevelTitle: string;
  accessGroupNumber: number | null;
  accessGroupTitle: string | null;
  contractNumber: string | null;
  contractTitle: string | null;
  /** SQL `date`. */
  contractStartDate: string | null;
  contractEndDate: string | null;
  /** Instants. */
  tempAccessStartDateTime: string | null;
  tempAccessEndDateTime: string | null;
}
