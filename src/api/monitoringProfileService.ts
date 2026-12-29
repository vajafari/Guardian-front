import { httpClient } from './httpClient';
import { USER_PROFILE_ENDPOINTS } from './config';

/** UserProfileSettingCodeEnum.MonitoringSettings: one JSON for the settings of every monitoring page. */
const MONITORING_SETTINGS = 2;

interface UserProfileEntry {
  settingCode: number;
  settingValue: string;
}

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function parseSettings(settingValue: string | undefined): Record<string, unknown> {
  if (!settingValue) return {};
  try {
    return asRecord(JSON.parse(settingValue));
  } catch {
    return {};
  }
}

async function readSettings(signal: AbortSignal): Promise<Record<string, unknown>> {
  const { data } = await httpClient.get<UserProfileEntry[]>(USER_PROFILE_ENDPOINTS.getAll, { signal });
  return parseSettings(data.find(({ settingCode }) => settingCode === MONITORING_SETTINGS)?.settingValue);
}

/** What the signed-in user saved for one monitoring page (`page`: UserProfileMonitoringSettingCodeEnum); empty when nothing is saved. */
export async function readMonitoringPageSettings(page: string, signal: AbortSignal): Promise<Record<string, unknown>> {
  const root = await readSettings(signal);
  return asRecord(asRecord(root.monitoringSettings)[page]);
}

/** Saves the user's settings of one monitoring page; those of the other pages in the same profile entry are kept. */
export async function saveMonitoringPageSettings(page: string, settings: object, signal: AbortSignal): Promise<void> {
  const root = await readSettings(signal);
  const monitoringSettings = asRecord(root.monitoringSettings);
  await httpClient.post(USER_PROFILE_ENDPOINTS.save, {
    settingCode: MONITORING_SETTINGS,
    settingValue: JSON.stringify({
      ...root,
      monitoringSettings: { ...monitoringSettings, [page]: { ...asRecord(monitoringSettings[page]), ...settings } },
    }),
  }, { signal });
}
