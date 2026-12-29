import axios from 'axios';
import type { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { refreshSession } from './authService';
import { API_BASE_URL, REQUEST_TIMEOUT_MS } from './config';
import { getRefreshToken, getToken, forceSessionExpired, updateTokens } from './tokenStorage';
import { isDeviceResultList, publishDeviceResults } from './deviceResultsBus';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** The caller shows the per-device sync results itself, so the central results dialog stays closed for this call. */
    ownDeviceResults?: boolean;
  }
}

/**
 * Authenticated client for calling the backend once signed in. Requests get a Bearer token attached automatically; a 401 renews the
 * session silently (`renewSession`) and sends the original request once more.
 */
export const httpClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: REQUEST_TIMEOUT_MS,
});

httpClient.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/** The server's own answer that this session is over. A server that is off, busy or out of reach says nothing about the session. */
const SESSION_REFUSED_STATUSES: readonly number[] = [400, 401, 403];

let runningRenewal: Promise<void> | null = null;

/**
 * Renews the session: a new token and session cookie, and the session lives on from now. Callers at the same moment share one request.
 * It fails when the server does not answer, and the user stays signed in; only a refusal of the server ends the session here too, and
 * AuthContext is told with AUTH_SESSION_EXPIRED_EVENT.
 */
export function renewSession(): Promise<void> {
  runningRenewal ??= requestRenewal().finally(() => { runningRenewal = null; });
  return runningRenewal;
}

async function requestRenewal(): Promise<void> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    forceSessionExpired();
    throw new Error('Not signed in');
  }
  // The user may sign out, or someone else sign in, before the answer comes: it is for this session only.
  const isStillThisSession = () => getRefreshToken() === refreshToken;
  try {
    const data = await refreshSession(refreshToken);
    if (!isStillThisSession()) throw new Error('Signed out meanwhile');
    updateTokens(data.token, data.refreshToken);
  } catch (error) {
    const isRefused = axios.isAxiosError(error) && SESSION_REFUSED_STATUSES.includes(error.response?.status ?? 0);
    if (isRefused && isStillThisSession()) forceSessionExpired();
    throw error;
  }
}

type RetryableRequestConfig = InternalAxiosRequestConfig & { _retry?: boolean };

httpClient.interceptors.response.use(
  (response) => {
    // Save/delete endpoints that sync people to devices answer with per-person, per-device outcomes; surface them centrally.
    if (!response.config.ownDeviceResults && isDeviceResultList(response.data)) {
      publishDeviceResults(response.data);
    }
    return response;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;

    if (error.response?.status !== 401 || !originalRequest || originalRequest._retry) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;
    await renewSession();
    return httpClient(originalRequest);
  },
);
