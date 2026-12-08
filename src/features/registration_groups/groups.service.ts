import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { logger } from "@/src/lib/logger";
import type { RegistrationGroup } from "./types";

function mapGroup(row: Record<string, unknown>, memberIds: string[] = []): RegistrationGroup {
  return {
    id: String(row.id),
    eventId: String(row.event_id),
    groupName: String(row.group_name || ""),
    leadRegistrationId: row.lead_registration_id ? String(row.lead_registration_id) : null,
    paymentStatus: String(row.payment_status || "pending"),
    paymentProofPath: row.payment_proof_path ? String(row.payment_proof_path) : null,
    memberIds,
    createdAt: String(row.created_at || ""),
  };
}

/**
 * Phase D: group membership lives in `registration_group_members` (link table owned by this
 * module), kept in step with registrations.group_id by a database trigger. Until that
 * migration is applied the members come from registrations.group_id.
 */
async function memberIdsByGroup(groupIds: string[]): Promise<Map<string, string[]>> {
  const byGroup = new Map<string, string[]>();
  if (!groupIds.length) return byGroup;
  const push = (gid: string, rid: string) => {
    const list = byGroup.get(gid) ?? [];
    list.push(rid);
    byGroup.set(gid, list);
  };
  const { data: links, error } = await supabaseAdmin
    .from(TABLES.REGISTRATION_GROUP_MEMBERS)
    .select("group_id, registration_id")
    .in("group_id", groupIds);
  if (!error) {
    for (const r of links ?? []) push(String(r.group_id), String(r.registration_id));
    return byGroup;
  }
  logger.warn("[groups] link table read failed, using registrations.group_id", {
    err: error.message,
  });
  const { data: regs } = await supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .select("id, group_id")
    .in("group_id", groupIds);
  for (const r of regs ?? []) if (r.group_id) push(String(r.group_id), String(r.id));
  return byGroup;
}

/** Groups of several events with their member registration ids. */
export async function listRegistrationGroupsForEvents(
  eventIds: string[],
): Promise<RegistrationGroup[]> {
  const ids = [...new Set(eventIds.filter(Boolean))];
  if (!ids.length) return [];
  const { data: groups, error } = await supabaseAdmin
    .from(TABLES.REGISTRATION_GROUPS)
    .select("*")
    .in("event_id", ids);
  if (error) throw error;
  if (!groups?.length) return [];
  const byGroup = await memberIdsByGroup(groups.map((g) => String(g.id)));
  return groups.map((g) => mapGroup(g as Record<string, unknown>, byGroup.get(String(g.id)) ?? []));
}

export async function listRegistrationGroups(eventId: string): Promise<RegistrationGroup[]> {
  if (!eventId) return [];
  return listRegistrationGroupsForEvents([eventId]);
}

export async function createRegistrationGroup(input: {
  eventId: string;
  groupName: string;
  leadRegistrationId: string;
  paymentStatus?: string;
  paymentProofPath?: string | null;
}): Promise<RegistrationGroup> {
  const { data, error } = await supabaseAdmin
    .from(TABLES.REGISTRATION_GROUPS)
    .insert({
      event_id: input.eventId,
      group_name: input.groupName.trim() || "Group",
      lead_registration_id: input.leadRegistrationId,
      payment_status: input.paymentStatus || "pending",
      payment_proof_path: input.paymentProofPath ?? null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return mapGroup(data as Record<string, unknown>, [input.leadRegistrationId]);
}

export async function attachRegistrationsToGroup(
  groupId: string,
  registrationIds: string[],
): Promise<void> {
  const ids = registrationIds.filter(Boolean);
  if (!ids.length) return;
  const { error } = await supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .update({ group_id: groupId })
    .in("id", ids);
  if (error) throw error;
}
