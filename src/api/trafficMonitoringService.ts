import { httpClient } from './httpClient';
import { ATTENDANCE_ENDPOINTS } from './config';
import { asRecord, readMonitoringPageSettings, saveMonitoringPageSettings } from './monitoringProfileService';
import {
  TRAFFIC_CARD_SIZES,
  TRAFFIC_COUNTS,
  TRAFFIC_VIEWS,
  type Traffic,
  type TrafficFilters,
  type TrafficMessage,
  type TrafficMonitoringSettings,
} from '../types/trafficMonitoring';
import { addTraffic, NO_TRAFFIC_FILTERS, toTraffic } from '../utils/trafficMonitoring';

/** UserProfileMonitoringSettingCodeEnum.MonitoringGeneralByDevice: this page's entry in the user's monitoring settings. */
const MONITORING_TRAFFIC = '2';

export const DEFAULT_TRAFFIC_SETTINGS: TrafficMonitoringSettings = {
  view: 'cards', cardSize: 'medium', count: 50, isFilterBarOpen: false, filters: NO_TRAFFIC_FILTERS, fields: { order: [], hidden: [] },
};

/** The last traffics that fit the filters, newest first. */
export async function getLatestTraffics(filters: TrafficFilters, count: number, signal: AbortSignal): Promise<Traffic[]> {
  const { data } = await httpClient.post<TrafficMessage[]>(ATTENDANCE_ENDPOINTS.latestForMonitoring, {
    recordCount: count,
    eventTypes: filters.results,
    buildingIds: filters.buildingIds,
    doorIds: filters.doorIds,
    deviceIds: filters.deviceIds,
    doorUsages: filters.usages,
    attendanceSources: filters.sources,
    ioTypes: filters.ioTypes,
  }, { signal });
  // One by one from the oldest, as if they had just come live: both ways give the same list.
  return data.map(toTraffic).filter((traffic) => traffic !== null).reduceRight<Traffic[]>((list, traffic) => addTraffic(list, traffic, count), []);
}

const texts = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);
const numbers = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is number => typeof item === 'number') : []);
const oneOf = <TValue>(value: unknown, options: readonly TValue[], fallback: TValue) => options.find((option) => option === value) ?? fallback;

/** The signed-in user's saved view of the page (defaults for whatever is not saved). */
export async function getTrafficMonitoringSettings(signal: AbortSignal): Promise<TrafficMonitoringSettings> {
  const saved = await readMonitoringPageSettings(MONITORING_TRAFFIC, signal);
  const filters = asRecord(saved.filters);
  const fields = (Array.isArray(saved.rowsData) ? saved.rowsData : []).map(asRecord)
    .sort((left, right) => Number(left.sortNumber) - Number(right.sortNumber));
  return {
    view: oneOf(saved.view, TRAFFIC_VIEWS, DEFAULT_TRAFFIC_SETTINGS.view),
    cardSize: oneOf(saved.cardSize, TRAFFIC_CARD_SIZES, DEFAULT_TRAFFIC_SETTINGS.cardSize),
    count: oneOf(saved.attendanceCountToShow, TRAFFIC_COUNTS, DEFAULT_TRAFFIC_SETTINGS.count),
    isFilterBarOpen: saved.isFilterBarOpen === true,
    filters: {
      buildingIds: texts(filters.buildingIds),
      doorIds: texts(filters.doorIds),
      deviceIds: texts(filters.deviceIds),
      usages: numbers(filters.usages),
      sources: numbers(filters.sources),
      ioTypes: numbers(filters.ioTypes),
      results: numbers(filters.results),
    },
    fields: {
      order: texts(fields.map(({ propertyName }) => propertyName)),
      hidden: texts(fields.filter(({ visibility }) => visibility === false).map(({ propertyName }) => propertyName)),
    },
  };
}

/** Saves the user's view of the page. */
export async function saveTrafficMonitoringSettings({ count, fields, ...settings }: TrafficMonitoringSettings, signal: AbortSignal): Promise<void> {
  await saveMonitoringPageSettings(MONITORING_TRAFFIC, {
    ...settings,
    attendanceCountToShow: count,
    rowsData: fields.order.map((propertyName, index) => ({ propertyName, sortNumber: index, visibility: !fields.hidden.includes(propertyName) })),
  }, signal);
}
