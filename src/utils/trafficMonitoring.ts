import type { Building } from '../types/building';
import type { BuildingDoorFullInfo } from '../types/buildingDoor';
import {
  ALLOWED_TRAFFIC,
  EXIT_DIRECTION,
  PLATE_CAMERA_SOURCE,
  REFUSED_TRAFFIC,
  type Traffic,
  type TrafficFilters,
  type TrafficMessage,
} from '../types/trafficMonitoring';
import { parseApiValue } from './dateTime';

export const NO_TRAFFIC_FILTERS: TrafficFilters = {
  buildingIds: [], doorIds: [], deviceIds: [], usages: [], sources: [], ioTypes: [], results: [],
};

/** A traffic of the backend (stored or live) for the page; null for the hub's other events, which are not traffic. */
export function toTraffic({ eventType, validAttendanceEventData, invalidAttendanceEventData }: TrafficMessage): Traffic | null {
  const result = eventType === ALLOWED_TRAFFIC ? ALLOWED_TRAFFIC : eventType === REFUSED_TRAFFIC ? REFUSED_TRAFFIC : null;
  const data = result === ALLOWED_TRAFFIC ? validAttendanceEventData : invalidAttendanceEventData;
  if (!result || !data) return null;
  const { attendance, personInfo, cameraInfo, deviceInfo, doorInfo, buildingInfo, carInfo } = data;
  const moment = parseApiValue(attendance.attendanceDateTime);
  return {
    id: attendance.id,
    result,
    dateTime: moment?.kind === 'instant' ? moment.date.toISOString() : attendance.attendanceDateTime,
    uniqueId: attendance.attendanceUniqueId ?? '',
    personId: personInfo.personId ?? '',
    fullName: [personInfo.firstName, personInfo.lastName].filter(Boolean).join(' '),
    personNumber: personInfo.personNumberOnDevice ?? '',
    position: personInfo.positionTitle ?? '',
    ioType: attendance.ioType ?? '',
    refusalReason: attendance.validateResult ?? '',
    verificationStyle: attendance.verificationStyle ?? '',
    cardNumber: attendance.rfCardNumber ?? '',
    usage: attendance.doorUsage,
    source: attendance.attendanceSource,
    buildingId: buildingInfo?.buildingId ?? '',
    building: buildingInfo?.buildingTitle ?? '',
    doorId: doorInfo?.doorId ?? '',
    door: doorInfo?.doorTitle ?? '',
    readerDeviceId: doorInfo?.readerDeviceId ?? '',
    deviceId: deviceInfo?.deviceId ?? '',
    device: deviceInfo?.deviceTitle ?? '',
    cameraId: cameraInfo?.cameraId ?? '',
    camera: cameraInfo?.cameraTitle ?? '',
    plate: attendance.plateString || carInfo?.plateString || '',
    car: carInfo?.title ?? '',
    carTag: carInfo?.tagNumber ?? '',
  };
}

/**
 * Whether a live traffic belongs on the page. The same meaning as the filters of `GetLatestRecordsForMonitoring`, so what comes live and
 * what is read again after it never differ.
 */
export function matchesTrafficFilters(traffic: Traffic, filters: TrafficFilters): boolean {
  const passes = <TValue>(chosen: readonly TValue[], value: TValue | '') => chosen.length === 0 || chosen.includes(value as TValue);
  // A traffic that a plate camera read did not go through the reader of its door.
  const deviceIds = [traffic.deviceId, traffic.cameraId ? '' : traffic.readerDeviceId];
  return passes(filters.buildingIds, traffic.buildingId)
    && passes(filters.doorIds, traffic.doorId)
    && (filters.deviceIds.length === 0 || filters.deviceIds.some((id) => deviceIds.includes(id)))
    && passes(filters.usages, traffic.usage)
    && passes(filters.sources, traffic.source)
    && passes(filters.ioTypes, traffic.ioType)
    && passes(filters.results, traffic.result);
}

/**
 * The list (newest first) with one more traffic, cut to `count`. A traffic takes the place of its own time, so what a board sends late does
 * not look new. A plate camera reads a waiting car again and again: a new reading replaces the refused ones of the same car before it.
 */
export function addTraffic(traffics: readonly Traffic[], traffic: Traffic, count: number): Traffic[] {
  const isEarlierReading = (other: Traffic) => traffic.source === PLATE_CAMERA_SOURCE && traffic.uniqueId !== ''
    && other.result === REFUSED_TRAFFIC && other.uniqueId === traffic.uniqueId;
  const others = traffics.filter((other) => other.id !== traffic.id && !isEarlierReading(other));
  const place = others.findIndex((other) => other.dateTime <= traffic.dateTime);
  others.splice(place < 0 ? others.length : place, 0, traffic);
  return others.slice(0, count);
}

/** The tone of a card or a table row (styles/components.css): refused, going out, or any other passage. */
export function trafficToneClass({ result, ioType }: Traffic): string {
  if (result === REFUSED_TRAFFIC) return 'traffic-tone-refused';
  return ioType === EXIT_DIRECTION ? 'traffic-tone-exit' : 'traffic-tone-allowed';
}

/** The buildings and doors that the user may see. */
export interface TrafficPlaces {
  buildings: Building[];
  doors: BuildingDoorFullInfo[];
}

/** A board or a reader that the traffics can be filtered by, with the buildings of its doors. */
export interface TrafficDevice {
  id: string;
  title: string;
  /** A reader is named together with its door. */
  doorTitle?: string;
  buildingIds: string[];
}

/** The devices behind the doors: first the boards, then the readers. */
export function trafficDevices(doors: readonly BuildingDoorFullInfo[]): TrafficDevice[] {
  const boards = new Map<string, TrafficDevice>();
  const readers = new Map<string, TrafficDevice>();
  for (const door of doors) {
    const board = boards.get(door.deviceId) ?? { id: door.deviceId, title: door.deviceTitle, buildingIds: [] };
    board.buildingIds.push(door.buildingId);
    boards.set(board.id, board);
    if (door.readerDeviceId) {
      readers.set(door.readerDeviceId, {
        id: door.readerDeviceId, title: door.readerDeviceTitle ?? '', doorTitle: door.title, buildingIds: [door.buildingId],
      });
    }
  }
  return [...boards.values(), ...readers.values()];
}

/**
 * The saved filters without the buildings, doors and devices that are gone or that the user may no longer see: such a choice is in no list,
 * so the user could not take it back, and it would hide every traffic.
 */
export function knownTrafficFilters(filters: TrafficFilters, places: TrafficPlaces | null | undefined): TrafficFilters {
  if (!places) return filters;
  const known = (ids: readonly string[], items: readonly { id: string }[]) => ids.filter((id) => items.some((item) => item.id === id));
  return {
    ...filters,
    buildingIds: known(filters.buildingIds, places.buildings),
    doorIds: known(filters.doorIds, places.doors),
    deviceIds: known(filters.deviceIds, trafficDevices(places.doors)),
  };
}

/** The answer of the server as the new list. A traffic that is the same as before keeps its object, so its card and photo stay as they are. */
export function replaceTraffics(current: readonly Traffic[] | null, latest: readonly Traffic[]): Traffic[] {
  const shown = new Map((current ?? []).map((traffic) => [traffic.id, traffic]));
  return latest.map((traffic) => {
    const before = shown.get(traffic.id);
    return before && JSON.stringify(before) === JSON.stringify(traffic) ? before : traffic;
  });
}
