import axios, { AxiosError } from 'axios';
import { API_BASE_URL, AUTH_ENDPOINTS, REQUEST_TIMEOUT_MS, SESSION_COOKIE } from './config';
import { extractErrorCodes } from './errorCodes';
import { getLoginConnectionId } from './tokenStorage';
import { AuthError, type AuthTokenResponse, type LoginCredentials, type LoginResult } from '../types/auth';

/**
 * Codes the backend reports for a correct username/password that still can't sign in (CentralAuthComponent):
 * 1051 AccountingStatusPasswordMustBeChanged — the password was never changed (every user created by an admin) or is older than the
 * configured interval; the forced-change flow fixes it. 1009 AccountingStatusUserVerificationUserIsExpired — the account's own
 * ExpireDate has passed; changing the password does NOT help. 1034 / 1033 — too many wrong passwords from this browser (the try that
 * passed the limit, and every try after it): no password is accepted until the lock ends. (1039 is a plain invalid-credentials failure.)
 * 22 / 68 — the licence of this installation has ended, or the server has no valid licence file: nobody can sign in.
 */
const PASSWORD_MUST_BE_CHANGED_ERROR_CODE = 1051;
const ACCOUNT_EXPIRED_ERROR_CODE = 1009;
const TEMPORARILY_LOCKED_ERROR_CODES = [1033, 1034];
const LICENSE_EXPIRED_ERROR_CODE = 22;
const LICENSE_MISSING_ERROR_CODE = 68;

function mapAuthError(err: unknown): AuthError {
  if (!(err instanceof AxiosError)) {
    return new AuthError('unknown');
  }
  if (!err.response) {
    return new AuthError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(PASSWORD_MUST_BE_CHANGED_ERROR_CODE)) {
    return new AuthError('password-expired');
  }
  if (errorCodes.includes(ACCOUNT_EXPIRED_ERROR_CODE)) {
    return new AuthError('account-expired');
  }
  if (errorCodes.some((code) => TEMPORARILY_LOCKED_ERROR_CODES.includes(code))) {
    return new AuthError('temporarily-locked');
  }
  if (errorCodes.includes(LICENSE_EXPIRED_ERROR_CODE)) {
    return new AuthError('license-expired');
  }
  if (errorCodes.includes(LICENSE_MISSING_ERROR_CODE)) {
    return new AuthError('license-missing');
  }
  if (errorCodes.length > 0 || err.response.status === 401 || err.response.status === 400) {
    return new AuthError('invalid-credentials');
  }
  return new AuthError('unknown');
}

export async function login({ username, password }: LoginCredentials): Promise<LoginResult> {
  if (!username.trim() || !password.trim()) {
    throw new AuthError('missing-credentials');
  }

  let data: AuthTokenResponse;
  try {
    const response = await axios.post<AuthTokenResponse>(`${API_BASE_URL}${AUTH_ENDPOINTS.token}`, {
      userId: username,
      secret: password,
    }, { ...SESSION_COOKIE, headers: { 'X-Pds-Connection-Id': getLoginConnectionId() } });
    data = response.data;
  } catch (err) {
    throw mapAuthError(err);
  }

  if (data.isOtpRequired) {
    // No OTP verification step exists yet — surface this rather than pretending sign-in succeeded.
    throw new AuthError('otp-required');
  }

  return {
    token: data.token,
    refreshToken: data.refreshToken,
    user: { userId: username, entityTitle: data.entityTitle },
  };
}

export async function refreshSession(refreshToken: string): Promise<AuthTokenResponse> {
  const { data } = await axios.post<AuthTokenResponse>(`${API_BASE_URL}${AUTH_ENDPOINTS.refreshToken}`, {
    id: refreshToken,
  }, { ...SESSION_COOKIE, timeout: REQUEST_TIMEOUT_MS });
  return data;
}

export async function logout(token: string): Promise<void> {
  await axios.post(`${API_BASE_URL}${AUTH_ENDPOINTS.logout}`, null, {
    ...SESSION_COOKIE,
    headers: { Authorization: `Bearer ${token}` },
  });
}
