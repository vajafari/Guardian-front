import axios from 'axios';
import { API_BASE_URL, GENERAL_INFO_ENDPOINTS } from './config';
import type { ApplicationInfo } from '../types/applicationInfo';

/** Plain axios like the login: the endpoint is anonymous and is read before anyone signs in. */
export async function getApplicationInfo(): Promise<ApplicationInfo> {
  const { data } = await axios.get<ApplicationInfo>(`${API_BASE_URL}${GENERAL_INFO_ENDPOINTS.getApplicationInfo}`);
  return data;
}
