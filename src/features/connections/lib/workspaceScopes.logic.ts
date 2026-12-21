/**
 * Scopes / capabilities for the "Connect Google" workspace flow (Settings → Connections).
 * Never requested at sign-in: sign-in asks only for openid email profile.
 */

import type { ConnectionCapability } from "../types";

export const WORKSPACE_OAUTH_CAPABILITY = "workspace" as const;

export const WORKSPACE_CAPABILITIES: ConnectionCapability[] = [
  "email.send",
  "calendar",
  "meet",
  "drive.files",
  "sheets.sync",
];

export const WORKSPACE_GOOGLE_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/drive.file",
] as const;

export function isWorkspaceOAuthCapability(capability: string): boolean {
  return capability === WORKSPACE_OAUTH_CAPABILITY;
}
