/**
 * C6 boundary facade (P12): feature code outside connections/ reaches Google providers
 * only through connections/server. Keep this a thin re-export.
 */
export { GoogleDriveClient } from "../providers/google/drive";
export type { GoogleMappedError } from "../providers/google/errors";
