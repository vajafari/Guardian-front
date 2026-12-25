import { parseGridProfile, type GridProfile } from '../utils/gridProfile';
import { USER_PROFILE_ENDPOINTS } from './config';
import { httpClient } from './httpClient';

const GRID_VIEW_SETTINGS = 1;

interface UserProfileEntry {
  settingCode: number;
  settingValue: string;
}

export async function getGridProfile(signal: AbortSignal): Promise<GridProfile> {
  const { data } = await httpClient.get<UserProfileEntry[]>(USER_PROFILE_ENDPOINTS.getAll, { signal });
  const entry = data.find(({ settingCode }) => settingCode === GRID_VIEW_SETTINGS);
  return entry ? parseGridProfile(entry.settingValue) : {};
}

export async function saveGridProfile(profile: GridProfile, signal: AbortSignal): Promise<void> {
  await httpClient.post(USER_PROFILE_ENDPOINTS.save, {
    settingCode: GRID_VIEW_SETTINGS,
    settingValue: JSON.stringify(profile),
  }, { signal });
}
