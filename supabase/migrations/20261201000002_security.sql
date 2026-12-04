-- =====================================================================
-- INNOVATE HUB · 002 · Role helpers and Row Level Security
-- =====================================================================

-- ---------------------------------------------------------------------
-- Role helper functions (SECURITY DEFINER so policies don't recurse)
-- ---------------------------------------------------------------------
create or replace function public.app_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select r.name
    from public.users u
    join public.roles r on r.id = u.role_id
   where u.id = auth.uid()
     and u.is_active;
$$;

create or replace function public.is_tpo()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.app_role() = 'tpo', false);
$$;

-- mentor_profiles.id of the signed-in, active mentor
create or replace function public.my_mentor_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select mp.id
    from public.mentor_profiles mp
    join public.users u on u.id = mp.user_id
   where mp.user_id = auth.uid()
     and mp.is_active
     and u.is_active;
$$;

-- team id led by the signed-in team leader
create or replace function public.my_team_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select t.id
    from public.teams t
    join public.users u on u.id = t.leader_user_id
   where t.leader_user_id = auth.uid()
     and u.is_active;
$$;

create or replace function public.is_team_leader_of(p_team uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.my_team_id() = p_team, false);
$$;

create or replace function public.is_mentor_of(p_team uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.mentor_assignments ma
     where ma.team_id = p_team
       and ma.status = 'ACTIVE'
       and ma.mentor_id = public.my_mentor_id()
  );
$$;

-- student belongs to a team the caller may see
create or replace function public.can_view_student(p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.team_members tm
     where tm.student_id = p_student
       and (public.is_team_leader_of(tm.team_id) or public.is_mentor_of(tm.team_id))
  );
$$;

revoke all on function public.app_role(), public.is_tpo(), public.my_mentor_id(), public.my_team_id(),
  public.is_team_leader_of(uuid), public.is_mentor_of(uuid), public.can_view_student(uuid) from public, anon;
grant execute on function public.app_role(), public.is_tpo(), public.my_mentor_id(), public.my_team_id(),
  public.is_team_leader_of(uuid), public.is_mentor_of(uuid), public.can_view_student(uuid) to authenticated, service_role;
-- anon evaluates the public idea policy, which references is_tpo() (always false for anon)
grant execute on function public.app_role(), public.is_tpo() to anon;

-- trigger functions are never called directly
revoke all on function public.enforce_team_size(), public.cleanup_student_profile() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------
alter table public.roles                      enable row level security;
alter table public.users                      enable row level security;
alter table public.student_profiles           enable row level security;
alter table public.mentor_profiles            enable row level security;
alter table public.project_ideas              enable row level security;
alter table public.project_categories         enable row level security;
alter table public.teams                      enable row level security;
alter table public.team_members               enable row level security;
alter table public.additional_member_requests enable row level security;
alter table public.mentor_assignments         enable row level security;
alter table public.project_suggestions        enable row level security;
alter table public.project_reviews            enable row level security;
alter table public.review_schedules           enable row level security;
alter table public.project_approvals          enable row level security;
alter table public.notifications              enable row level security;
alter table public.email_logs                 enable row level security;

-- Table privileges: anon only reads public catalogue tables; every
-- workflow write goes through the SECURITY DEFINER functions in 003.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.project_categories, public.project_ideas to anon;
grant select on all tables in schema public to authenticated;
grant insert, update, delete on public.project_ideas to authenticated;
grant insert (full_name, official_email, employee_id, department, designation, contact_number, specialization, created_by)
  on public.mentor_profiles to authenticated;
grant update (full_name, employee_id, department, designation, contact_number, specialization)
  on public.mentor_profiles to authenticated;
grant update (is_read) on public.notifications to authenticated;
grant usage on sequence public.team_registration_seq to service_role;

-- ---------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------

-- roles / categories: readable reference data
create policy roles_read on public.roles for select to authenticated using (true);
create policy categories_read on public.project_categories for select to anon, authenticated using (true);

-- users
create policy users_read_self on public.users for select to authenticated
  using (id = auth.uid() or public.is_tpo());

-- project ideas: anyone sees published; TPO manages everything
create policy ideas_public_read on public.project_ideas for select to anon, authenticated
  using (status = 'PUBLISHED' or public.is_tpo());
create policy ideas_team_read on public.project_ideas for select to authenticated
  using (exists (select 1 from public.teams t
                  where t.project_id = project_ideas.id
                    and (public.is_team_leader_of(t.id) or public.is_mentor_of(t.id))));
create policy ideas_tpo_insert on public.project_ideas for insert to authenticated
  with check (public.is_tpo() and created_by = auth.uid());
create policy ideas_tpo_update on public.project_ideas for update to authenticated
  using (public.is_tpo()) with check (public.is_tpo());
create policy ideas_tpo_delete on public.project_ideas for delete to authenticated
  using (public.is_tpo());

-- student profiles
create policy students_read on public.student_profiles for select to authenticated
  using (public.is_tpo() or public.can_view_student(id));

-- mentor profiles
create policy mentors_read on public.mentor_profiles for select to authenticated
  using (
    public.is_tpo()
    or user_id = auth.uid()
    or exists (select 1 from public.mentor_assignments ma
                where ma.mentor_id = mentor_profiles.id
                  and ma.status = 'ACTIVE'
                  and public.is_team_leader_of(ma.team_id))
  );
create policy mentors_tpo_insert on public.mentor_profiles for insert to authenticated
  with check (public.is_tpo() and created_by = auth.uid());
create policy mentors_tpo_update on public.mentor_profiles for update to authenticated
  using (public.is_tpo()) with check (public.is_tpo());

-- teams
create policy teams_read on public.teams for select to authenticated
  using (public.is_tpo() or public.is_team_leader_of(id) or public.is_mentor_of(id));

-- team members
create policy team_members_read on public.team_members for select to authenticated
  using (public.is_tpo() or public.is_team_leader_of(team_id) or public.is_mentor_of(team_id));

-- additional member requests
create policy amr_read on public.additional_member_requests for select to authenticated
  using (public.is_tpo() or public.is_team_leader_of(team_id));

-- mentor assignments
create policy assignments_read on public.mentor_assignments for select to authenticated
  using (public.is_tpo() or public.is_team_leader_of(team_id) or mentor_id = public.my_mentor_id());

-- suggestions / reviews / schedules / approvals share the same visibility
create policy suggestions_read on public.project_suggestions for select to authenticated
  using (public.is_tpo() or public.is_team_leader_of(team_id) or public.is_mentor_of(team_id));
create policy reviews_read on public.project_reviews for select to authenticated
  using (public.is_tpo() or public.is_team_leader_of(team_id) or public.is_mentor_of(team_id));
create policy schedules_read on public.review_schedules for select to authenticated
  using (public.is_tpo() or public.is_team_leader_of(team_id) or public.is_mentor_of(team_id));
create policy approvals_read on public.project_approvals for select to authenticated
  using (public.is_tpo() or public.is_team_leader_of(team_id) or public.is_mentor_of(team_id));

-- notifications: own only
create policy notifications_read on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_mark_read on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- email logs: TPO audit only
create policy email_logs_read on public.email_logs for select to authenticated
  using (public.is_tpo());
