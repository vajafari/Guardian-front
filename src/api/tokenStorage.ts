import type { AuthUser } from '../types/auth';

const TOKEN_KEY = 'guardian.token';
const REFRESH_TOKEN_KEY = 'guardian.refreshToken';
const USER_KEY = 'guardian.user';
const LOGIN_CONNECTION_ID_KEY = 'guardian.loginConnectionId';

/** Dispatched when the interceptor gives up on a refresh and forces a logout. */
export const AUTH_SESSION_EXPIRED_EVENT = 'guardian:session-expired';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function getStoredUser(): AuthUser | null {
  const raw = localStorage.getItem(USER_KEY);
  return raw ? (JSON.parse(raw) as AuthUser) : null;
}

export function setSession(session: { token: string; refreshToken: string; user: AuthUser }): void {
  localStorage.setItem(TOKEN_KEY, session.token);
  localStorage.setItem(REFRESH_TOKEN_KEY, session.refreshToken);
  localStorage.setItem(USER_KEY, JSON.stringify(session.user));
}

/** Called by the response interceptor after a successful silent refresh. */
export function updateTokens(token: string, refreshToken: string): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

/**
 * The id of this browser that every sign-in carries: the backend counts the wrong passwords per id. It is made once and stays after a
 * sign-out, so `clearSession` keeps it. `getRandomValues` also works on a page without https, where `randomUUID` does not exist.
 */
export function getLoginConnectionId(): string {
  let id = localStorage.getItem(LOGIN_CONNECTION_ID_KEY);
  if (!id) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(LOGIN_CONNECTION_ID_KEY, id);
  }
  return id;
}

/** Clears the session and lets AuthContext know outside of any React event handler. */
export function forceSessionExpired(): void {
  clearSession();
  window.dispatchEvent(new Event(AUTH_SESSION_EXPIRED_EVENT));
}
