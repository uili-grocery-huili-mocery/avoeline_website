-- Database performance (QA 2026-12-09, Supabase-linter checks re-run on a fresh replay).
-- Indexes only + policy rewrites with identical meaning. No data changes.
--
-- 1. Foreign keys used as query filters had no index (joins, `.eq(fk)`, cascades on
--    delete). "Who did it" audit columns (created_by, granted_by, decided_by…) are
--    deliberately not indexed — never filtered on — except teams.created_by, which the
--    staff-library query filters by. Removed features (mentors, announcements) skipped.
create index if not exists badge_meetups_linked_event_id_idx on public.badge_meetups (linked_event_id);
create index if not exists category_field_sets_super_category_id_idx on public.category_field_sets (super_category_id);
create index if not exists certificate_jobs_event_id_idx on public.certificate_jobs (event_id);
create index if not exists checklist_templates_event_format_id_idx on public.checklist_templates (event_format_id);
create index if not exists checklist_templates_super_category_id_idx on public.checklist_templates (super_category_id);
create index if not exists connection_reconnect_tokens_connection_id_idx on public.connection_reconnect_tokens (connection_id);
create index if not exists drive_backups_organizer_id_idx on public.drive_backups (organizer_id);
create index if not exists email_send_batches_event_id_idx on public.email_send_batches (event_id);
create index if not exists event_access_tiers_event_id_idx on public.event_access_tiers (event_id);
create index if not exists event_agenda_items_linked_child_event_id_idx on public.event_agenda_items (linked_child_event_id);
create index if not exists event_checklist_items_event_id_idx on public.event_checklist_items (event_id);
create index if not exists event_invites_registration_id_idx on public.event_invites (registration_id);
create index if not exists event_sponsors_partners_user_id_idx on public.event_sponsors_partners (user_id);
create index if not exists event_staff_assignment_members_team_id_idx on public.event_staff_assignment_members (team_id);
create index if not exists event_staff_assignments_lead_member_id_idx on public.event_staff_assignments (lead_member_id);
create index if not exists feedback_analyses_event_id_idx on public.feedback_analyses (event_id);
create index if not exists hackathon_anomalies_event_id_idx on public.hackathon_anomalies (event_id);
create index if not exists hackathon_anomalies_hackathon_team_id_idx on public.hackathon_anomalies (hackathon_team_id);
create index if not exists hackathon_attendance_event_id_idx on public.hackathon_attendance (event_id);
create index if not exists hackathon_attendance_hackathon_team_id_idx on public.hackathon_attendance (hackathon_team_id);
create index if not exists hackathon_attendance_user_id_idx on public.hackathon_attendance (user_id);
create index if not exists hackathon_ctf_challenges_event_id_idx on public.hackathon_ctf_challenges (event_id);
create index if not exists hackathon_ctf_challenges_track_id_idx on public.hackathon_ctf_challenges (track_id);
create index if not exists hackathon_flag_submissions_challenge_id_idx on public.hackathon_flag_submissions (challenge_id);
create index if not exists hackathon_flag_submissions_hackathon_team_id_idx on public.hackathon_flag_submissions (hackathon_team_id);
create index if not exists hackathon_flag_submissions_user_id_idx on public.hackathon_flag_submissions (user_id);
create index if not exists hackathon_judges_event_id_idx on public.hackathon_judges (event_id);
create index if not exists hackathon_sandboxes_challenge_id_idx on public.hackathon_sandboxes (challenge_id);
create index if not exists hackathon_sandboxes_hackathon_team_id_idx on public.hackathon_sandboxes (hackathon_team_id);
create index if not exists hackathon_schedules_event_id_idx on public.hackathon_schedules (event_id);
create index if not exists hackathon_scores_judge_id_idx on public.hackathon_scores (judge_id);
create index if not exists hackathon_submissions_hackathon_team_id_idx on public.hackathon_submissions (hackathon_team_id);
create index if not exists hackathon_submissions_track_id_idx on public.hackathon_submissions (track_id);
create index if not exists hackathon_team_members_track_id_idx on public.hackathon_team_members (track_id);
create index if not exists legal_documents_current_version_id_idx on public.legal_documents (current_version_id);
create index if not exists marketing_consents_user_id_idx on public.marketing_consents (user_id);
create index if not exists pending_invites_parent_org_id_idx on public.pending_invites (parent_org_id);
create index if not exists platform_alerts_target_user_id_idx on public.platform_alerts (target_user_id);
create index if not exists reviews_reviewer_id_idx on public.reviews (reviewer_id);
create index if not exists sender_preferences_event_id_idx on public.sender_preferences (event_id);
create index if not exists sheet_syncs_linked_file_id_idx on public.sheet_syncs (linked_file_id);
create index if not exists site_partners_logo_media_id_idx on public.site_partners (logo_media_id);
create index if not exists site_partners_organizer_id_idx on public.site_partners (organizer_id);
create index if not exists site_testimonials_avatar_media_id_idx on public.site_testimonials (avatar_media_id);
create index if not exists stored_files_connection_id_idx on public.stored_files (connection_id);
create index if not exists vendor_profiles_org_id_idx on public.vendor_profiles (org_id);
create index if not exists teams_created_by_idx on public.teams (created_by);

-- 2. Duplicate indexes (same columns twice) — keep the unique constraint / one copy.
drop index if exists public.legal_documents_slug_idx;
do $$
begin
  if to_regclass('public.reviews_target_idx') is not null
     and to_regclass('public.reviews_target_type_target_id_idx') is not null then
    drop index public.reviews_target_idx;
  end if;
end $$;

-- 3. Policies that called auth.uid() once per row → once per statement (initplan).
alter policy email_send_batches_owner_select on public.email_send_batches
  using (((owner_type = 'user') and (owner_id = (select auth.uid()))) or public.is_platform_admin());
alter policy tenant_modules_owner_read on public.tenant_modules
  using ((user_id = (select auth.uid())) or public.is_platform_admin());
alter policy event_modules_organizer_read on public.event_modules
  using (public.is_platform_admin() or exists (
    select 1 from public.events e
     where e.id = event_modules.event_id and e.organizer_id = (select auth.uid())));
alter policy drive_backups_owner_read on public.drive_backups
  using ((organizer_id = (select auth.uid())) or public.is_platform_admin());

-- 4. Several permissive SELECT policies for the same role are each evaluated; merge.
--    events: one read policy with the same four conditions.
drop policy if exists public_events on public.events;
drop policy if exists org_scoped_events on public.events;
drop policy if exists organizer_own_events_read on public.events;
drop policy if exists platform_admin_all_events_read on public.events;
drop policy if exists events_read on public.events;
create policy events_read on public.events for select using (
  (status = 'published' and visibility = 'public' and deleted_at is null)
  or organizer_id = (select auth.uid())
  or org_id in (select public.user_org_ids())
  or public.is_platform_admin()
);
--    hackathon_tasks: the converted write policy is a subset of hackathon_tasks_read.
drop policy if exists hackathon_tasks_write_read on public.hackathon_tasks;
--    plan_limits: public read is unconditional; the admin copy adds nothing.
drop policy if exists plan_limits_admin_all_read on public.plan_limits;
--    modules: active for everyone, everything for platform admins — one policy.
drop policy if exists modules_public_read on public.modules;
drop policy if exists modules_admin_all_read on public.modules;
drop policy if exists modules_read on public.modules;
create policy modules_read on public.modules for select to anon, authenticated
  using (is_active or public.is_platform_admin());
