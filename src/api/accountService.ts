import axios, { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { extractErrorCodes } from './errorCodes';
import { API_BASE_URL, ACCOUNT_ENDPOINTS, CAPTCHA_ENDPOINTS } from './config';
import { isActiveMenuGrant } from '../data/userGroupMenus';
import {
  ChangePasswordError,
  type ChangePasswordPayload,
  type ForceChangePasswordPayload,
  type CurrentUserAccess,
} from '../types/account';

const SECURITY_IMAGE_IS_WRONG = 54;
const USER_VERIFICATION_PASSWORD_IS_NOT_VALID = 1004;
const USER_VERIFICATION_USERNAME_IS_NOT_VALID = 1006;
const USER_OLD_PASSWORD_IS_NOT_VALID = 1007;
const PASSWORD_CANNOT_BE_EQUAL_TO_USERNAME = 1008;
const PASSWORD_IS_SAME_AS_PREVIOUS = 1052;
// SystemConfigStatusPassword* — the system's password policy (min length, number, upper/lower case, symbol, repeated characters).
const PASSWORD_POLICY_CODES = [5505, 5509, 5510, 5511, 5512, 5515];

function mapChangePasswordError(err: unknown): ChangePasswordError {
  if (!(err instanceof AxiosError)) {
    return new ChangePasswordError('unknown');
  }
  if (!err.response) {
    return new ChangePasswordError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(SECURITY_IMAGE_IS_WRONG)) return new ChangePasswordError('invalid-captcha');
  if (errorCodes.includes(USER_OLD_PASSWORD_IS_NOT_VALID)) return new ChangePasswordError('invalid-old-password');
  if (errorCodes.includes(USER_VERIFICATION_USERNAME_IS_NOT_VALID)) return new ChangePasswordError('invalid-credentials');
  if (errorCodes.includes(PASSWORD_CANNOT_BE_EQUAL_TO_USERNAME)) return new ChangePasswordError('password-equals-username');
  if (errorCodes.includes(PASSWORD_IS_SAME_AS_PREVIOUS)) return new ChangePasswordError('password-same-as-previous');
  if (errorCodes.some((code) => PASSWORD_POLICY_CODES.includes(code))) return new ChangePasswordError('password-policy');
  if (errorCodes.includes(USER_VERIFICATION_PASSWORD_IS_NOT_VALID)) return new ChangePasswordError('missing-fields');
  return new ChangePasswordError('unknown');
}

/** The captcha's cidcn session cookie must round-trip with the credentials it was issued under. */
export async function getCaptchaImage(): Promise<Blob> {
  const { data } = await httpClient.get<Blob>(CAPTCHA_ENDPOINTS.image, {
    responseType: 'blob',
    withCredentials: true,
  });
  return data;
}

export async function changePassword(payload: ChangePasswordPayload): Promise<void> {
  if (!payload.oldPassword.trim() || !payload.newPassword.trim() || !payload.securityImage.trim()) {
    throw new ChangePasswordError('missing-fields');
  }

  try {
    await httpClient.post(ACCOUNT_ENDPOINTS.changePassword, payload, { withCredentials: true });
  } catch (err) {
    throw mapChangePasswordError(err);
  }
}

/**
 * Pre-login flow: no bearer token exists yet, so this hits the API directly
 * rather than via httpClient. The captcha belongs to the cidcn cookie, so the
 * request must carry it; without it every answer is refused as a wrong captcha.
 */
export async function changePasswordOnForceChange(payload: ForceChangePasswordPayload): Promise<void> {
  if (!payload.username.trim() || !payload.oldPassword.trim() || !payload.newPassword.trim()) {
    throw new ChangePasswordError('missing-fields');
  }

  try {
    await axios.post(`${API_BASE_URL}${ACCOUNT_ENDPOINTS.changePasswordOnForceChange}`, payload, { withCredentials: true });
  } catch (err) {
    throw mapChangePasswordError(err);
  }
}

const MENU_ACCESS_EDIT = 2; // MenuAccessTypes: 1 = view only, 2 = view and edit
const ADMIN_ACCESS_TYPE = 1; // AccessTypeEnumeration.Admin — the backend gives such groups the AdminGeneral role

interface CurrentUserResponse {
  user: { isSystemAdmin: boolean };
  userGroup: { accessType: number; userGroupMenus: Array<{ menuCode: number; accessType: number }> } | null;
}

export async function getCurrentUserAccess(): Promise<CurrentUserAccess> {
  const { data } = await httpClient.get<CurrentUserResponse>(ACCOUNT_ENDPOINTS.getCurrentUser);
  const grants = (data.userGroup?.userGroupMenus ?? []).filter(isActiveMenuGrant);
  return {
    isSystemAdmin: data.user.isSystemAdmin,
    isUnrestricted: data.user.isSystemAdmin || data.userGroup?.accessType === ADMIN_ACCESS_TYPE,
    menuCodes: grants.map((menu) => menu.menuCode),
    editMenuCodes: grants.filter((menu) => menu.accessType === MENU_ACCESS_EDIT).map((menu) => menu.menuCode),
  };
}
