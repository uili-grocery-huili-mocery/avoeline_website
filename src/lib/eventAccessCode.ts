import "server-only";

import { supabaseAdmin } from "@/data/supabase";
import { TABLES } from "@/data/collections";
import { getConnectionsEncryptionKey } from "@/src/env";
import { decryptSecret, encryptSecret } from "@/src/lib/email/secretCrypto";
import { logger } from "@/src/lib/logger";
import {
  accessCodeMatchesHash,
  accessCodeMatchesPlain,
  deriveAccessCodeKey,
  hashAccessCodeWithKey,
} from "./eventAccessCode.logic";

/**
 * Event access codes at rest: a keyed hash to check them and an encrypted copy so the
 * organizer can still see them (migration 20261215120000). The plain `access_code`
 * column is legacy: read as a fallback, cleared on every save.
 */

function accessCodeKey(): Buffer {
  const secret = getConnectionsEncryptionKey();
  if (!secret) {
    throw new Error("CONNECTIONS_ENCRYPTION_KEY is required to store event access codes.");
  }
  return deriveAccessCodeKey(secret);
}

/** Columns to write for a new/changed code (null or "" removes the code). */
export function eventAccessCodeColumns(code: string | null | undefined): {
  access_code: null;
  access_code_hash: string | null;
  access_code_enc: string | null;
} {
  const plain = String(code ?? "").trim();
  if (!plain) return { access_code: null, access_code_hash: null, access_code_enc: null };
  return {
    access_code: null,
    access_code_hash: hashAccessCodeWithKey(plain, accessCodeKey()),
    access_code_enc: encryptSecret(plain),
  };
}

type CodeFields = { accessCodeHash?: string | null; accessCode?: string | null };

/** Does the event require a code? */
export function eventHasAccessCode(event: CodeFields | null | undefined): boolean {
  return !!String(event?.accessCodeHash ?? "").trim() || !!String(event?.accessCode ?? "").trim();
}

/** Is `submitted` the event's code? Constant-time; legacy plain codes still accepted. */
export function eventAccessCodeMatches(
  event: CodeFields | null | undefined,
  submitted: string | null | undefined,
): boolean {
  const code = String(submitted ?? "").trim();
  if (!event || !code) return false;
  const hash = String(event.accessCodeHash ?? "").trim();
  if (hash) return accessCodeMatchesHash(code, hash, accessCodeKey());
  return accessCodeMatchesPlain(code, String(event.accessCode ?? ""));
}

/** The plain code for the organizer's Access page (owner/staff pages only). */
export async function revealEventAccessCode(eventId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from(TABLES.EVENTS)
    .select("access_code_enc, access_code")
    .eq("id", eventId)
    .maybeSingle();
  if (error || !data) return null;
  const enc = String(data.access_code_enc ?? "").trim();
  if (enc) {
    try {
      return decryptSecret(enc);
    } catch (err) {
      logger.error("[revealEventAccessCode] decrypt failed", {
        eventId,
        err: err instanceof Error ? err.message : "unknown",
      });
      return null;
    }
  }
  const legacy = String(data.access_code ?? "").trim();
  return legacy || null;
}
