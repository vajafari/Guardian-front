import type { BuildingDoor, BuildingDoorSavePayload, DoorCalendarMode, MasterAccessPrimerResetPeriod } from '../types/buildingDoor';

const OPEN_MODE: DoorCalendarMode = 1;
const CLOSE_MODE: DoorCalendarMode = 2;
const DAILY: MasterAccessPrimerResetPeriod = 3;

export interface CloseCalendarRow {
  rowId: string;
  calendarId: string;
  accessGroupId: string;
}

/** «ویژگی ویژه درب» while it is edited: a door has either calendars or master access primer groups, never both. */
export interface DoorAccessFeature {
  kind: 'none' | 'calendar' | 'masterAccessPrimer';
  openCalendarIds: string[];
  closeRows: CloseCalendarRow[];
  masterGroupIds: string[];
  toggleMode: boolean;
  resetPeriod: MasterAccessPrimerResetPeriod;
  resetTime: number;
  applyToEnterOnly: boolean;
}

export function createCloseCalendarRow(calendarId = '', accessGroupId = ''): CloseCalendarRow {
  return { rowId: crypto.randomUUID(), calendarId, accessGroupId };
}

/** The feature of the saved door; none for a new door. */
export function readDoorAccessFeature(door: BuildingDoor | null): DoorAccessFeature {
  const calendarCodes = door?.calendarCodesFullInfo ?? [];
  const masterGroups = door?.masterAccessPrimerGroupsFullInfo ?? [];
  const closeRows = calendarCodes.filter((row) => row.calendarMode === CLOSE_MODE)
    .map((row) => createCloseCalendarRow(row.calendarId, row.accessGroupId ?? ''));
  return {
    kind: masterGroups.length > 0 ? 'masterAccessPrimer' : calendarCodes.length > 0 ? 'calendar' : 'none',
    openCalendarIds: calendarCodes.filter((row) => row.calendarMode === OPEN_MODE).map((row) => row.calendarId),
    closeRows: closeRows.length > 0 ? closeRows : [createCloseCalendarRow()],
    masterGroupIds: masterGroups.map((row) => row.accessGroupId),
    toggleMode: door?.masterAccessPrimerToggleMode ?? false,
    resetPeriod: door?.masterAccessPrimerResetPeriod ?? DAILY,
    resetTime: door?.masterAccessPrimerResetTime ?? 0,
    applyToEnterOnly: door?.masterAccessPrimerApplyToEnterOnly ?? true,
  };
}

/** The fields of the door save: only the chosen feature is sent, the other one is cleared. */
export function toDoorAccessFeaturePayload(feature: DoorAccessFeature): Pick<BuildingDoorSavePayload,
  'calendarCodes' | 'masterAccessPrimerGroups' | 'masterAccessPrimerToggleMode' | 'masterAccessPrimerResetPeriod'
  | 'masterAccessPrimerResetTime' | 'masterAccessPrimerApplyToEnterOnly'> {
  const isPrimer = feature.kind === 'masterAccessPrimer';
  return {
    calendarCodes: feature.kind !== 'calendar' ? [] : [
      ...feature.openCalendarIds.map((calendarId) => ({ calendarMode: OPEN_MODE, calendarId, accessGroupId: null })),
      ...feature.closeRows.filter((row) => row.calendarId)
        .map((row) => ({ calendarMode: CLOSE_MODE, calendarId: row.calendarId, accessGroupId: row.accessGroupId || null })),
    ],
    masterAccessPrimerGroups: isPrimer ? feature.masterGroupIds.map((accessGroupId) => ({ accessGroupId })) : [],
    masterAccessPrimerToggleMode: isPrimer && feature.toggleMode,
    masterAccessPrimerResetPeriod: isPrimer ? feature.resetPeriod : DAILY,
    masterAccessPrimerResetTime: isPrimer ? feature.resetTime : 0,
    masterAccessPrimerApplyToEnterOnly: isPrimer ? feature.applyToEnterOnly : true,
  };
}
