export interface ChangePasswordPayload {
  oldPassword: string;
  newPassword: string;
  securityImage: string;
}

/**
 * POST /api/core/Account/ChangePasswordOnForceChangeByUser — used pre-login,
 * when the backend rejects sign-in because the password expired. No auth
 * token exists yet, so the username is supplied explicitly. `securityImage`
 * is checked as in ChangePasswordPayload; the captcha needs no token.
 */
export interface ForceChangePasswordPayload {
  username: string;
  oldPassword: string;
  newPassword: string;
  securityImage: string;
}

export type ChangePasswordErrorCode =
  | 'missing-fields'
  | 'passwords-do-not-match'
  | 'invalid-old-password'
  | 'invalid-captcha'
  | 'invalid-credentials'
  | 'password-equals-username'
  | 'password-same-as-previous'
  | 'password-policy'
  | 'network-error'
  | 'unknown';

export class ChangePasswordError extends Error {
  code: ChangePasswordErrorCode;

  constructor(code: ChangePasswordErrorCode) {
    super(code);
    this.code = code;
    this.name = 'ChangePasswordError';
  }
}

/** What the UI needs from Account/GetCurrentUser to decide which menus to show. */
export interface CurrentUserAccess {
  /** A few things, such as a query on the whole database, are open to system admins only and not to groups of the Admin access type. */
  isSystemAdmin: boolean;
  /** System admins and groups of the Admin access type pass every permission check on the backend. */
  isUnrestricted: boolean;
  /** Menu codes granted to the user's group (view or edit). */
  menuCodes: number[];
  /** The subset granted with edit (not view-only) access. */
  editMenuCodes: number[];
}
