/** DeviceOperationLogTypeEnumeration: the kinds of events of a door. Their names are `deviceEvents.<number>`. */

/** The two kinds that stand for a passage: they are in the traffic reports, not in the device event report. */
export const VALID_PASSAGE_EVENT = 39;
export const REFUSED_PASSAGE_EVENT = 77;

/** What a Guardian board reports of its doors, in the order of the camera action form. */
export const DOOR_EVENTS: readonly number[] = [5, 4, 42, 1001, 8, 7, 1002];

/** What the reader of a door may report; which of them arrive depends on its model. Refusals first, then the lock, the device, the users. */
export const READER_EVENTS: readonly number[] = [
  3, 44, 43, 45, 9, 36, 10, 6, 33, 50, 51, 48, 49, 1, 2, 11, 12, 25, 26, 47,
  20, 27, 34, 13, 37, 14, 19, 41, 35, 16, 46, 17, 38, 18, 22, 28, 29, 30, 31, 32,
];

/** Every event that a camera action can be defined for. */
export const CAMERA_ACTION_EVENTS: readonly number[] = [VALID_PASSAGE_EVENT, REFUSED_PASSAGE_EVENT, ...DOOR_EVENTS, ...READER_EVENTS];

/** Kinds that no rule is made for (kept in the backend's list), but that a report can still have. */
const OTHER_EVENTS: readonly number[] = [
  52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 65, 66, 67, 68, 69, 70, 72, 73, 74,
  75, 76,
];

/** The kinds of the device event report. */
export const DEVICE_LOG_EVENTS: readonly number[] = [...DOOR_EVENTS, ...READER_EVENTS, ...OTHER_EVENTS, 0];
