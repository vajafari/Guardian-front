/** Row shape returned by GET /api/core/Person/SearchSummaryByFullName/{itemsPerPage}/{isActive}. */
export interface PersonSummary {
  id: string;
  personNumberOnDevice: number;
  firstName: string | null;
  lastName: string | null;
  nationalId: string | null;
  otherUniqueIdentificationCode: string | null;
}

/** PascalCase rows from GridViewPersonFullInfoWithDevice. */
export interface PersonFullInfoWithDeviceGridRow {
  Id: string;
  PersonNumberOnDevice: number;
  FirstName: string | null;
  LastName: string | null;
  NationalId: string | null;
  OtherUniqueIdentificationCode: string | null;
  [property: string]: unknown;
}

/**
 * PersonTypeEnumeration ("ماهیت فرد"): 1 Staff, 2 ContractorPerson, 3 Residence, 4 NonResidence;
 * labels in `persons.personTypes.<value>`.
 */
export type PersonType = 1 | 2 | 3 | 4;

export const PERSON_TYPE_OPTIONS: PersonType[] = [1, 2, 3, 4];

/** GenderEnumeration — now mandatory on Add/Update (error 6079 if missing/invalid). */
export type PersonGender = 1 | 2; // 1 Male, 2 Female

/** POST /api/core/Person/Add and /api/core/Person/Update body. */
export interface PersonPayload {
  id: string;
  personType: PersonType;
  gender: PersonGender;
  contractorContractId: string | null;
  personNumberOnDevice: number;
  firstName: string;
  lastName: string;
  nationalId: string | null;
  otherUniqueIdentificationCode: string | null;
  cellPhoneNumber: string | null;
  fixedTel: string | null;
  email: string | null;
  address: string | null;
  fatherName: string | null;
  startDate: string;
  endDate: string | null;
  birthday: string | null;
  emergencyContacts: string | null;
  additionalDescription: string | null;
  isActive: boolean;
  fieldOfStudyId: string | null;
  positionId: string | null;
  inactiveDescription: string | null;
  description: string | null;
  locationIds: string[] | null;
  /**
   * Whether `locationIds` replaces the person's direct locations. Left out, the backend REPLACES them for a signed-in user,
   * so an edit that does not manage locations must send false or it deletes them all.
   */
  updateLocations?: boolean;
  /** false: the person is not synced with the devices after the save (the answer then has no device results). Left out, it is synced. */
  syncWithDevices?: boolean;
  hasImage: boolean;
  imagePath: string | null;
  isImageChanged: boolean;
}

/** GET /api/core/Person/GetById response (fields we display; nested collections are not requested). */
export interface PersonFullInfo {
  id: string;
  personType: PersonType;
  /** 0 on rows created before this field was mandatory — treat as "not set" and force a selection on edit. */
  gender: PersonGender | 0;
  contractorContractId: string | null;
  personNumberOnDevice: number;
  firstName: string | null;
  lastName: string | null;
  nationalId: string | null;
  otherUniqueIdentificationCode: string | null;
  cellPhoneNumber: string | null;
  fixedTel: string | null;
  email: string | null;
  address: string | null;
  fatherName: string | null;
  startDate: string;
  endDate: string | null;
  birthday: string | null;
  emergencyContacts: string | null;
  additionalDescription: string | null;
  isActive: boolean;
  fieldOfStudyId: string | null;
  positionId: string | null;
  inactiveDescription: string | null;
  description: string | null;
  fieldOfStudyTitle: string | null;
  positionTitle: string | null;
  /** The person's direct locations; filled only when GetById is asked for them (IncludePersonLocations). */
  personLocations?: Array<{ locationId: string }> | null;
}

/** POST /api/core/Person/PersonActivate body ("فعال کردن"). */
export interface PersonActivateRequest {
  id: string;
  startDate: string;
  endDate: string | null;
  sync?: boolean;
}

/** POST /api/core/Person/PersonInactive body ("غیرفعال کردن"). */
export interface PersonInactivateRequest {
  personId: string;
  endDate: string;
  reasonOfInactive: string;
  sync?: boolean;
}

export type PersonErrorCode =
  | 'missing-fields'
  | 'not-found'
  | 'end-before-start'
  | 'status-already-changed'
  | 'image-invalid'
  | 'number-duplicate'
  | 'number-invalid'
  | 'national-id-duplicate'
  | 'national-id-invalid'
  | 'unique-code-required'
  | 'email-invalid'
  | 'network-error'
  | 'unknown';

export class PersonError extends Error {
  code: PersonErrorCode;

  constructor(code: PersonErrorCode) {
    super(code);
    this.code = code;
    this.name = 'PersonError';
  }
}
