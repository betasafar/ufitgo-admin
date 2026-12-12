export interface AdminProfile {
  id: number;
  email: string;
  name: string;
  role: string;
  permissions: string[];
}

export interface AdminLoginResponse {
  mfaRequired: false;
  mfaSetupRequired: false;
  access_token: string;
  admin: AdminProfile;
  access_token_expires_in: number;
  session: AdminSession;
}

export interface MfaRequiredResponse {
  mfaRequired: true;
  mfaSetupRequired: false;
  mfaToken: string;
}

export interface MfaSetupRequiredResponse {
  mfaRequired: false;
  mfaSetupRequired: true;
  mfaToken: string;
}

export type LoginResponse = AdminLoginResponse | MfaRequiredResponse | MfaSetupRequiredResponse;

export interface MfaSetupStart {
  qrCodeDataUrl: string;
  manualEntryKey: string;
}

export interface MfaSetupConfirmResponse extends AdminLoginResponse {
  backupCodes: string[];
}

export interface LoginCredentials {
  email: string;
  password: string;
  rememberMe: boolean;
  turnstileToken?: string;
}

export interface AdminSession {
  id: string;
  current: boolean;
  userAgent: string;
  ipAddress: string;
  rememberMe: boolean;
  createdAt: string;
  lastUsedAt: string;
  idleExpiresAt: string;
  absoluteExpiresAt: string;
}
