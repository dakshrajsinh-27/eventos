-- =====================================================================
-- INNOVATE HUB · 003 · Workflow functions (backend authorization)
-- Every state-changing action is a SECURITY DEFINER function that
-- checks the caller's role itself. The frontend never writes workflow
-- tables directly.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Internal helpers (not callable by clients)
-- ---------------------------------------------------------------------
create or replace function public._notify(p_user uuid, p_title text, p_message text, p_type text default 'info', p_link text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications (user_id, title, message, type, link)
  values (p_user, p_title, p_message, p_type, p_link);
end;
$$;

create or replace function public._notify_tpos(p_title text, p_message text, p_type text default 'info', p_link text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications (user_id, title, message, type, link)
  select u.id, p_title, p_message, p_type, p_link
    from public.users u
   where u.role_id = 1 and u.is_active;
end;
$$;

create or replace function public._queue_email(p_to text, p_subject text, p_template text, p_payload jsonb, p_team uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_to is null or p_to = '' then return; end if;
  insert into public.email_logs (to_email, subject, template, payload, related_team_id)
  values (lower(p_to), p_subject, p_template, coalesce(p_payload, '{}'::jsonb), p_team);
end;
$$;

create or replace function public._queue_email_tpos(p_subject text, p_template text, p_payload jsonb, p_team uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.email_logs (to_email, subject, template, payload, related_team_id)
  select lower(u.email), p_subject, p_template, coalesce(p_payload, '{}'::jsonb), p_team
    from public.users u
   where u.role_id = 1 and u.is_active;
end;
$$;

-- Team context used by notifications/emails
create or replace function public._team_context(p_team uuid)
returns table (
  team_id uuid, team_name text, registration_id text, project_title text,
  leader_user_id uuid, leader_name text, leader_email text,
  mentor_id uuid, mentor_user_id uuid, mentor_name text, mentor_email text
)
language sql
stable
security definer
set search_path = public
as $$
  select t.id, t.name, t.registration_id, pi.title,
         t.leader_user_id, sp.full_name, sp.email,
         mp.id, mp.user_id, mp.full_name, mp.official_email
    from public.teams t
    join public.project_ideas pi on pi.id = t.project_id
    left join public.team_members tm on tm.team_id = t.id and tm.is_leader
    left join public.student_profiles sp on sp.id = tm.student_id
    left join public.mentor_assignments ma on ma.team_id = t.id and ma.status = 'ACTIVE'
    left join public.mentor_profiles mp on mp.id = ma.mentor_id
   where t.id = p_team;
$$;

-- Validates a student JSON object and returns a friendly error.
create or replace function public._validate_student(p jsonb, p_ignore_student uuid default null)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_name text := btrim(coalesce(p->>'full_name', ''));
  v_email text := lower(btrim(coalesce(p->>'email', '')));
  v_enr text := upper(btrim(coalesce(p->>'enrollment_number', '')));
begin
  if char_length(v_name) < 2 then
    raise exception 'Full name is required for every member';
  end if;
  if v_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then
    raise exception 'Invalid email address for %', v_name;
  end if;
  if v_enr !~ '^[A-Z0-9]{6,20}$' then
    raise exception 'Enrollment number for % must be 6–20 letters or digits', v_name;
  end if;
  if coalesce(p->>'contact_number', '') !~ '^\+?[0-9][0-9 -]{6,16}$' then
    raise exception 'Invalid contact number for %', v_name;
  end if;
  if coalesce((p->>'semester')::int, 0) not between 1 and 10 then
    raise exception 'Semester for % must be between 1 and 10', v_name;
  end if;
  if btrim(coalesce(p->>'class_name', '')) = '' or btrim(coalesce(p->>'branch', '')) = ''
     or btrim(coalesce(p->>'department', '')) = '' then
    raise exception 'Class, branch and department are required for %', v_name;
  end if;
  if exists (select 1 from public.student_profiles
              where upper(enrollment_number) = v_enr
                and id is distinct from p_ignore_student) then
    raise exception 'Enrollment number % is already registered in another team', v_enr;
  end if;
  if exists (select 1 from public.student_profiles
              where lower(email) = v_email
                and id is distinct from p_ignore_student) then
    raise exception 'Email % is already registered in another team', v_email;
  end if;
end;
$$;

create or replace function public._insert_student(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  perform public._validate_student(p);
  insert into public.student_profiles (full_name, email, contact_number, class_name, semester,
                                       enrollment_number, branch, department)
  values (btrim(p->>'full_name'), lower(btrim(p->>'email')), btrim(p->>'contact_number'),
          btrim(p->>'class_name'), (p->>'semester')::smallint, upper(btrim(p->>'enrollment_number')),
          btrim(p->>'branch'), btrim(p->>'department'))
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public._notify(uuid, text, text, text, text), public._notify_tpos(text, text, text, text),
  public._queue_email(text, text, text, jsonb, uuid), public._queue_email_tpos(text, text, jsonb, uuid),
  public._team_context(uuid), public._validate_student(jsonb, uuid), public._insert_student(jsonb)
  from public, anon, authenticated;

-- =====================================================================
-- PUBLIC (anon) functions
-- =====================================================================
create or replace function public.get_public_stats()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'ideas',    (select count(*) from public.project_ideas where status = 'PUBLISHED'),
    'teams',    (select count(*) from public.teams where registration_status <> 'REJECTED'),
    'students', (select count(*) from public.team_members tm join public.teams t on t.id = tm.team_id
                  where t.registration_status <> 'REJECTED'),
    'mentors',  (select count(*) from public.mentor_profiles where is_active),
    'approved', (select count(*) from public.teams where project_status = 'FINAL_APPROVED'),
    'by_category', (select coalesce(jsonb_agg(jsonb_build_object('slug', c.slug, 'count', coalesce(x.n, 0)) order by c.sort_order), '[]'::jsonb)
                      from public.project_categories c
                      left join (select category_id, count(*) n from public.project_ideas
                                  where status = 'PUBLISHED' group by category_id) x on x.category_id = c.id)
  );
$$;

create or replace function public.check_enrollment_available(p_enrollment text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select upper(btrim(p_enrollment)) ~ '^[A-Z0-9]{6,20}$'
     and not exists (select 1 from public.student_profiles
                      where upper(enrollment_number) = upper(btrim(p_enrollment)));
$$;

create or replace function public.check_team_name_available(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (select 1 from public.teams where lower(name) = lower(btrim(p_name)));
$$;

grant execute on function public.get_public_stats(), public.check_enrollment_available(text),
  public.check_team_name_available(text) to anon, authenticated;

-- =====================================================================
-- SERVICE-ROLE functions (called only from Edge Functions)
-- =====================================================================

-- Creates a team with leader + members atomically.
-- p = { team_name, project_id, leader:{...}, members:[{...}] }
create or replace function public.register_team(p jsonb)
returns table (team_id uuid, registration_id text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project   public.project_ideas;
  v_members   jsonb := coalesce(p->'members', '[]'::jsonb);
  v_all       jsonb;
  v_team      public.teams;
  v_student   uuid;
  v_member    jsonb;
  v_total     int;
  v_name      text := btrim(coalesce(p->>'team_name', ''));
begin
  if char_length(v_name) < 3 or char_length(v_name) > 80 then
    raise exception 'Team name must be 3–80 characters';
  end if;
  if not public.check_team_name_available(v_name) then
    raise exception 'Team name "%" is already taken', v_name;
  end if;

  select * into v_project from public.project_ideas where id = (p->>'project_id')::uuid;
  if v_project.id is null or v_project.status <> 'PUBLISHED' then
    raise exception 'The selected project idea is not available for registration';
  end if;

  if jsonb_typeof(v_members) <> 'array' then
    raise exception 'Members must be a list';
  end if;
  v_total := 1 + jsonb_array_length(v_members);
  if v_total > 5 then
    raise exception 'A team can have at most 5 members including the leader (got %)', v_total;
  end if;

  v_all := jsonb_build_array(p->'leader') || v_members;

  if (select count(distinct upper(btrim(x->>'enrollment_number'))) from jsonb_array_elements(v_all) x) <> v_total then
    raise exception 'Duplicate enrollment numbers inside the team';
  end if;
  if (select count(distinct lower(btrim(x->>'email'))) from jsonb_array_elements(v_all) x) <> v_total then
    raise exception 'Duplicate email addresses inside the team';
  end if;
  if exists (select 1 from public.users where lower(email) = lower(btrim(p->'leader'->>'email'))) then
    raise exception 'The team leader email already has an Innovate Hub account';
  end if;

  insert into public.teams (name, project_id) values (v_name, v_project.id) returning * into v_team;

  v_student := public._insert_student(p->'leader');
  insert into public.team_members (team_id, student_id, is_leader) values (v_team.id, v_student, true);

  for v_member in select * from jsonb_array_elements(v_members) loop
    v_student := public._insert_student(v_member);
    insert into public.team_members (team_id, student_id, is_leader) values (v_team.id, v_student, false);
  end loop;

  perform public._notify_tpos(
    'New team registration',
    format('Team "%s" (%s) registered for "%s".', v_team.name, v_team.registration_id, v_project.title),
    'registration', '/tpo/teams/' || v_team.id);

  perform public._queue_email(
    p->'leader'->>'email', 'Your team registration was received – ' || v_team.registration_id,
    'registration_received',
    jsonb_build_object('leader_name', p->'leader'->>'full_name', 'team_name', v_team.name,
                       'registration_id', v_team.registration_id, 'project_title', v_project.title),
    v_team.id);

  return query select v_team.id, v_team.registration_id;
end;
$$;

-- Links a freshly invited auth account to the team leader.
create or replace function public.link_team_leader(p_team uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_leader public.student_profiles;
begin
  select sp.* into v_leader
    from public.team_members tm join public.student_profiles sp on sp.id = tm.student_id
   where tm.team_id = p_team and tm.is_leader;
  if v_leader.id is null then raise exception 'Team leader not found'; end if;

  insert into public.users (id, email, full_name, role_id, phone)
  values (p_user, v_leader.email, v_leader.full_name, 2, v_leader.contact_number)
  on conflict (id) do nothing;

  update public.student_profiles set user_id = p_user where id = v_leader.id;
  update public.teams set leader_user_id = p_user where id = p_team;
end;
$$;

-- Links an invited auth account to a mentor profile.
create or replace function public.link_mentor_account(p_mentor uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_m public.mentor_profiles;
begin
  select * into v_m from public.mentor_profiles where id = p_mentor;
  if v_m.id is null then raise exception 'Mentor not found'; end if;

  insert into public.users (id, email, full_name, role_id, phone)
  values (p_user, v_m.official_email, v_m.full_name, 3, v_m.contact_number)
  on conflict (id) do nothing;

  update public.mentor_profiles
     set user_id = p_user, account_status = 'INVITED', invited_at = now()
   where id = p_mentor;
end;
$$;

create or replace function public.set_mentor_active(p_mentor uuid, p_active boolean)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
begin
  update public.mentor_profiles set is_active = p_active where id = p_mentor returning user_id into v_user;
  if not found then raise exception 'Mentor not found'; end if;
  if v_user is not null then
    update public.users set is_active = p_active where id = v_user;
  end if;
  return v_user;
end;
$$;

-- Atomically claims a batch of queued emails for the sender.
create or replace function public.claim_email_batch(p_limit int default 25)
returns setof public.email_logs
language sql
security definer
set search_path = public
as $$
  update public.email_logs e
     set status = 'SENDING', attempts = e.attempts + 1
   where e.id in (
     select id from public.email_logs
      where status = 'QUEUED' or (status = 'FAILED' and attempts < 3)
      order by created_at
      limit p_limit
      for update skip locked)
  returning e.*;
$$;

revoke all on function public.register_team(jsonb), public.link_team_leader(uuid, uuid),
  public.link_mentor_account(uuid, uuid), public.set_mentor_active(uuid, boolean),
  public.claim_email_batch(int) from public, anon, authenticated;
grant execute on function public.register_team(jsonb), public.link_team_leader(uuid, uuid),
  public.link_mentor_account(uuid, uuid), public.set_mentor_active(uuid, boolean),
  public.claim_email_batch(int) to service_role;

-- =====================================================================
-- AUTHENTICATED – any role
-- =====================================================================
create or replace function public.mark_account_activated()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.users set activated_at = coalesce(activated_at, now()) where id = auth.uid();
  update public.mentor_profiles set account_status = 'ACTIVE'
   where user_id = auth.uid() and account_status <> 'ACTIVE';
end;
$$;

create or replace function public.update_my_profile(p_full_name text, p_phone text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  if char_length(btrim(coalesce(p_full_name, ''))) < 2 then raise exception 'Name is required'; end if;
  if p_phone is not null and p_phone <> '' and p_phone !~ '^\+?[0-9][0-9 -]{6,16}$' then
    raise exception 'Invalid phone number';
  end if;
  update public.users set full_name = btrim(p_full_name), phone = nullif(btrim(p_phone), '')
   where id = auth.uid();
end;
$$;

create or replace function public.mark_all_notifications_read()
returns void
language sql
security definer
set search_path = public
as $$
  update public.notifications set is_read = true where user_id = auth.uid() and not is_read;
$$;

grant execute on function public.mark_account_activated(), public.update_my_profile(text, text),
  public.mark_all_notifications_read() to authenticated;

-- =====================================================================
-- TPO functions
-- =====================================================================
create or replace function public._require_tpo()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_tpo() then
    raise exception 'Only the TPO can perform this action' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public._require_tpo() from public, anon, authenticated;

create or replace function public.tpo_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public._require_tpo();
  return jsonb_build_object(
    'total_ideas',             (select count(*) from public.project_ideas),
    'published_ideas',         (select count(*) from public.project_ideas where status = 'PUBLISHED'),
    'total_teams',             (select count(*) from public.teams),
    'total_students',          (select count(*) from public.team_members),
    'assigned_mentors',        (select count(distinct mentor_id) from public.mentor_assignments where status = 'ACTIVE'),
    'total_mentors',           (select count(*) from public.mentor_profiles where is_active),
    'pending_registrations',   (select count(*) from public.teams where registration_status = 'PENDING'),
    'pending_member_requests', (select count(*) from public.additional_member_requests where status = 'PENDING'),
    'pending_mentor_reviews',  (select count(*) from public.teams
                                 where registration_status = 'APPROVED'
                                   and project_status in ('UNDER_REVIEW', 'MODIFICATIONS_REQUESTED')),
    'awaiting_final',          (select count(*) from public.teams where project_status = 'MENTOR_APPROVED'),
    'approved_projects',       (select count(*) from public.teams where project_status = 'FINAL_APPROVED'),
    'unassigned_teams',        (select count(*) from public.teams t where t.registration_status = 'APPROVED'
                                   and not exists (select 1 from public.mentor_assignments ma
                                                    where ma.team_id = t.id and ma.status = 'ACTIVE')),
    'by_category', (select coalesce(jsonb_agg(jsonb_build_object(
                        'name', c.name, 'slug', c.slug,
                        'ideas', (select count(*) from public.project_ideas i where i.category_id = c.id),
                        'teams', (select count(*) from public.teams t join public.project_ideas i on i.id = t.project_id
                                   where i.category_id = c.id)) order by c.sort_order), '[]'::jsonb)
                      from public.project_categories c),
    'registration_stats', (select coalesce(jsonb_agg(jsonb_build_object('status', s, 'count',
                              (select count(*) from public.teams where registration_status = s))), '[]'::jsonb)
                             from unnest(array['PENDING', 'APPROVED', 'REJECTED']) s),
    'approval_stats', (select coalesce(jsonb_agg(jsonb_build_object('status', s, 'count',
                          (select count(*) from public.teams where project_status = s))), '[]'::jsonb)
                         from unnest(array['NOT_STARTED', 'UNDER_REVIEW', 'MODIFICATIONS_REQUESTED',
                                           'MENTOR_APPROVED', 'FINAL_APPROVED', 'REJECTED']) s),
    'monthly_registrations', (select coalesce(jsonb_agg(jsonb_build_object(
                                 'month', to_char(m, 'Mon YY'),
                                 'teams', (select count(*) from public.teams
                                            where date_trunc('month', submitted_at) = m)) order by m), '[]'::jsonb)
                                from generate_series(date_trunc('month', now()) - interval '5 months',
                                                     date_trunc('month', now()), interval '1 month') m)
  );
end;
$$;

create or replace function public.tpo_set_registration_status(p_team uuid, p_status text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ctx record;
begin
  perform public._require_tpo();
  if p_status not in ('APPROVED', 'REJECTED') then raise exception 'Invalid status'; end if;
  if p_status = 'REJECTED' and char_length(btrim(coalesce(p_note, ''))) < 5 then
    raise exception 'Please give a reason for rejecting the registration';
  end if;

  update public.teams
     set registration_status = p_status, registration_note = nullif(btrim(p_note), ''), reviewed_at = now()
   where id = p_team;
  if not found then raise exception 'Team not found'; end if;

  select * into v_ctx from public._team_context(p_team);
  perform public._notify(v_ctx.leader_user_id,
    case when p_status = 'APPROVED' then 'Registration approved' else 'Registration rejected' end,
    case when p_status = 'APPROVED'
         then format('Your team "%s" has been approved. A mentor will be assigned soon.', v_ctx.team_name)
         else format('Your team "%s" registration was rejected. Reason: %s', v_ctx.team_name, p_note) end,
    case when p_status = 'APPROVED' then 'success' else 'error' end, '/team');
  perform public._queue_email(v_ctx.leader_email,
    'Team registration ' || lower(p_status) || ' – ' || v_ctx.registration_id,
    'registration_decision',
    jsonb_build_object('leader_name', v_ctx.leader_name, 'team_name', v_ctx.team_name,
                       'registration_id', v_ctx.registration_id, 'status', p_status, 'note', p_note),
    p_team);
end;
$$;

create or replace function public.tpo_decide_member_request(p_request uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.additional_member_requests;
  v_ctx record;
begin
  perform public._require_tpo();
  select * into v_req from public.additional_member_requests where id = p_request for update;
  if v_req.id is null then raise exception 'Request not found'; end if;
  if v_req.status <> 'PENDING' then raise exception 'This request has already been decided'; end if;
  if not p_approve and char_length(btrim(coalesce(p_note, ''))) < 5 then
    raise exception 'Please give a reason for rejecting the request';
  end if;

  update public.additional_member_requests
     set status = case when p_approve then 'APPROVED' else 'REJECTED' end,
         decision_note = nullif(btrim(p_note), ''), decided_by = auth.uid(), decided_at = now()
   where id = p_request;

  if p_approve then
    update public.teams
       set max_members = least(15, max_members + v_req.requested_count)
     where id = v_req.team_id;
  end if;

  select * into v_ctx from public._team_context(v_req.team_id);
  perform public._notify(v_ctx.leader_user_id,
    case when p_approve then 'Additional members approved' else 'Additional member request rejected' end,
    case when p_approve
         then format('You can now add %s more member(s) to "%s".', v_req.requested_count, v_ctx.team_name)
         else format('Your request to add %s member(s) was rejected. Reason: %s', v_req.requested_count, p_note) end,
    case when p_approve then 'success' else 'error' end, '/team/member-request');
  perform public._queue_email(v_ctx.leader_email, 'Additional member request ' ||
    case when p_approve then 'approved' else 'rejected' end, 'member_request_decision',
    jsonb_build_object('leader_name', v_ctx.leader_name, 'team_name', v_ctx.team_name,
                       'approved', p_approve, 'count', v_req.requested_count, 'note', p_note),
    v_req.team_id);
end;
$$;

-- Returns details the edge function needs to email/invite the mentor.
create or replace function public.tpo_assign_mentor(p_team uuid, p_mentor uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team   public.teams;
  v_mentor public.mentor_profiles;
  v_prev   uuid;
  v_ctx    record;
begin
  perform public._require_tpo();
  select * into v_team from public.teams where id = p_team for update;
  if v_team.id is null then raise exception 'Team not found'; end if;
  if v_team.registration_status <> 'APPROVED' then
    raise exception 'Approve the team registration before assigning a mentor';
  end if;
  if v_team.project_status in ('FINAL_APPROVED', 'REJECTED') then
    raise exception 'This project is already closed';
  end if;

  select * into v_mentor from public.mentor_profiles where id = p_mentor;
  if v_mentor.id is null or not v_mentor.is_active then
    raise exception 'Mentor is not active';
  end if;

  select mentor_id into v_prev from public.mentor_assignments where team_id = p_team and status = 'ACTIVE';
  if v_prev = p_mentor then raise exception 'This mentor is already assigned to the team'; end if;

  update public.mentor_assignments set status = 'REASSIGNED', ended_at = now()
   where team_id = p_team and status = 'ACTIVE';

  insert into public.mentor_assignments (team_id, mentor_id, assigned_by) values (p_team, p_mentor, auth.uid());

  update public.teams set project_status = 'UNDER_REVIEW'
   where id = p_team and project_status = 'NOT_STARTED';

  select * into v_ctx from public._team_context(p_team);

  perform public._notify(v_ctx.leader_user_id, 'Mentor assigned',
    format('%s (%s) is now mentoring your team.', v_mentor.full_name, v_mentor.designation), 'info', '/team/mentor');
  perform public._queue_email(v_ctx.leader_email, 'A mentor has been assigned to ' || v_ctx.team_name,
    'mentor_assigned_team',
    jsonb_build_object('leader_name', v_ctx.leader_name, 'team_name', v_ctx.team_name,
                       'mentor_name', v_mentor.full_name, 'mentor_email', v_mentor.official_email,
                       'mentor_designation', v_mentor.designation),
    p_team);

  -- mentor with an existing account gets a normal notification + email;
  -- a new mentor gets an activation link from the edge function instead.
  if v_mentor.user_id is not null then
    perform public._notify(v_mentor.user_id, 'New team assigned',
      format('You have been assigned to mentor "%s" – %s.', v_ctx.team_name, v_ctx.project_title),
      'info', '/mentor/projects/' || p_team);
    perform public._queue_email(v_mentor.official_email, 'New team assigned: ' || v_ctx.team_name,
      'mentor_assigned_mentor',
      jsonb_build_object('mentor_name', v_mentor.full_name, 'team_name', v_ctx.team_name,
                         'project_title', v_ctx.project_title, 'registration_id', v_ctx.registration_id),
      p_team);
  end if;

  return jsonb_build_object(
    'mentor_id', v_mentor.id, 'mentor_user_id', v_mentor.user_id,
    'official_email', v_mentor.official_email, 'full_name', v_mentor.full_name,
    'team_name', v_ctx.team_name, 'project_title', v_ctx.project_title,
    'needs_invite', v_mentor.user_id is null);
end;
$$;

create or replace function public.tpo_final_decision(p_team uuid, p_decision text, p_comments text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team public.teams;
  v_ctx  record;
  v_label text;
begin
  perform public._require_tpo();
  if p_decision not in ('APPROVED', 'REJECTED', 'MODIFICATIONS_REQUESTED') then
    raise exception 'Invalid decision';
  end if;
  if p_decision <> 'APPROVED' and char_length(btrim(coalesce(p_comments, ''))) < 5 then
    raise exception 'Comments are required when rejecting or requesting modifications';
  end if;

  select * into v_team from public.teams where id = p_team for update;
  if v_team.id is null then raise exception 'Team not found'; end if;
  if v_team.project_status <> 'MENTOR_APPROVED' then
    raise exception 'Only mentor-approved projects can receive a final decision';
  end if;

  insert into public.project_approvals (team_id, stage, decision, comments, decided_by)
  values (p_team, 'TPO', p_decision, nullif(btrim(p_comments), ''), auth.uid());

  update public.teams
     set project_status = case p_decision when 'APPROVED' then 'FINAL_APPROVED'
                                          when 'REJECTED' then 'REJECTED'
                                          else 'MODIFICATIONS_REQUESTED' end,
         final_decided_at = case when p_decision = 'MODIFICATIONS_REQUESTED' then null else now() end
   where id = p_team;

  v_label := case p_decision when 'APPROVED' then 'Final approval granted'
                             when 'REJECTED' then 'Project rejected by TPO'
                             else 'TPO requested modifications' end;

  select * into v_ctx from public._team_context(p_team);
  perform public._notify(v_ctx.leader_user_id, v_label,
    format('"%s": %s', v_ctx.project_title, coalesce(nullif(btrim(p_comments), ''), 'Congratulations! Your project is final approved.')),
    case p_decision when 'APPROVED' then 'success' when 'REJECTED' then 'error' else 'warning' end, '/team/project');
  perform public._notify(v_ctx.mentor_user_id, v_label,
    format('Team "%s" – %s', v_ctx.team_name, coalesce(nullif(btrim(p_comments), ''), 'The TPO approved the project.')),
    case p_decision when 'APPROVED' then 'success' when 'REJECTED' then 'error' else 'warning' end,
    '/mentor/projects/' || p_team);

  perform public._queue_email(v_ctx.leader_email, v_label || ' – ' || v_ctx.team_name, 'final_decision',
    jsonb_build_object('name', v_ctx.leader_name, 'team_name', v_ctx.team_name, 'project_title', v_ctx.project_title,
                       'decision', p_decision, 'comments', p_comments), p_team);
  perform public._queue_email(v_ctx.mentor_email, v_label || ' – ' || v_ctx.team_name, 'final_decision',
    jsonb_build_object('name', v_ctx.mentor_name, 'team_name', v_ctx.team_name, 'project_title', v_ctx.project_title,
                       'decision', p_decision, 'comments', p_comments), p_team);
end;
$$;

grant execute on function public.tpo_dashboard_stats(), public.tpo_set_registration_status(uuid, text, text),
  public.tpo_decide_member_request(uuid, boolean, text), public.tpo_assign_mentor(uuid, uuid),
  public.tpo_final_decision(uuid, text, text) to authenticated;

-- =====================================================================
-- TEAM LEADER functions
-- =====================================================================
create or replace function public._require_leader()
returns public.teams
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_team public.teams;
begin
  select * into v_team from public.teams where id = public.my_team_id();
  if v_team.id is null then
    raise exception 'Only an active team leader can perform this action' using errcode = '42501';
  end if;
  return v_team;
end;
$$;
revoke all on function public._require_leader() from public, anon, authenticated;

create or replace function public.leader_add_member(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team    public.teams := public._require_leader();
  v_student uuid;
begin
  if v_team.registration_status = 'REJECTED' then raise exception 'Registration was rejected'; end if;
  if v_team.project_status in ('FINAL_APPROVED', 'REJECTED') then raise exception 'Project is closed'; end if;
  v_student := public._insert_student(p);
  insert into public.team_members (team_id, student_id) values (v_team.id, v_student); -- size trigger enforces limit
  return v_student;
end;
$$;

create or replace function public.leader_update_member(p_student uuid, p jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team public.teams := public._require_leader();
  v_member public.team_members;
  v_sp public.student_profiles;
begin
  if v_team.registration_status <> 'PENDING' then
    raise exception 'Member details are locked after the TPO reviews the registration';
  end if;
  select * into v_member from public.team_members where student_id = p_student and team_id = v_team.id;
  if v_member.id is null then raise exception 'Member not found in your team'; end if;
  select * into v_sp from public.student_profiles where id = p_student;
  if v_member.is_leader and lower(btrim(p->>'email')) <> lower(v_sp.email) then
    raise exception 'The team leader email is linked to the login account and cannot be changed';
  end if;
  perform public._validate_student(p, p_student);
  update public.student_profiles
     set full_name = btrim(p->>'full_name'), email = lower(btrim(p->>'email')),
         contact_number = btrim(p->>'contact_number'), class_name = btrim(p->>'class_name'),
         semester = (p->>'semester')::smallint, enrollment_number = upper(btrim(p->>'enrollment_number')),
         branch = btrim(p->>'branch'), department = btrim(p->>'department')
   where id = p_student;
end;
$$;

create or replace function public.leader_remove_member(p_student uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team public.teams := public._require_leader();
  v_member public.team_members;
begin
  if v_team.registration_status <> 'PENDING' then
    raise exception 'Members cannot be removed after the TPO reviews the registration';
  end if;
  select * into v_member from public.team_members where student_id = p_student and team_id = v_team.id;
  if v_member.id is null then raise exception 'Member not found in your team'; end if;
  if v_member.is_leader then raise exception 'The team leader cannot be removed'; end if;
  delete from public.team_members where id = v_member.id;
end;
$$;

create or replace function public.leader_submit_member_request(p_count int, p_reason text, p_members jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team  public.teams := public._require_leader();
  v_count int;
  v_id    uuid;
  v_m     jsonb;
begin
  if v_team.registration_status = 'REJECTED' or v_team.project_status in ('FINAL_APPROVED', 'REJECTED') then
    raise exception 'Requests are closed for this team';
  end if;
  select count(*) into v_count from public.team_members where team_id = v_team.id;
  if v_count < v_team.max_members then
    raise exception 'You can still add % member(s) without a request', v_team.max_members - v_count;
  end if;
  if p_count not between 1 and 5 then raise exception 'You can request between 1 and 5 additional members'; end if;
  if v_team.max_members + p_count > 15 then raise exception 'Teams cannot exceed 15 members'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 20 then
    raise exception 'Please explain the reason in at least 20 characters';
  end if;
  if jsonb_typeof(p_members) <> 'array' or jsonb_array_length(p_members) <> p_count then
    raise exception 'Provide details for exactly % proposed member(s)', p_count;
  end if;
  for v_m in select * from jsonb_array_elements(p_members) loop
    perform public._validate_student(v_m);
  end loop;
  if exists (select 1 from public.additional_member_requests where team_id = v_team.id and status = 'PENDING') then
    raise exception 'You already have a pending request';
  end if;

  insert into public.additional_member_requests (team_id, existing_member_count, requested_count, reason, proposed_members)
  values (v_team.id, v_count, p_count, btrim(p_reason), p_members)
  returning id into v_id;

  perform public._notify_tpos('Additional member request',
    format('Team "%s" requested %s additional member(s).', v_team.name, p_count),
    'request', '/tpo/member-requests');
  return v_id;
end;
$$;

create or replace function public.leader_mark_improvement(p_review uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team public.teams := public._require_leader();
  v_ctx record;
begin
  update public.project_reviews set improvement_status = 'ADDRESSED'
   where id = p_review and team_id = v_team.id and improvement_status = 'PENDING';
  if not found then raise exception 'Review not found or nothing to mark'; end if;
  select * into v_ctx from public._team_context(v_team.id);
  perform public._notify(v_ctx.mentor_user_id, 'Improvements addressed',
    format('Team "%s" marked review improvements as addressed.', v_team.name), 'info',
    '/mentor/projects/' || v_team.id);
end;
$$;

grant execute on function public.leader_add_member(jsonb), public.leader_update_member(uuid, jsonb),
  public.leader_remove_member(uuid), public.leader_submit_member_request(int, text, jsonb),
  public.leader_mark_improvement(uuid) to authenticated;

-- =====================================================================
-- MENTOR functions
-- =====================================================================
create or replace function public._require_mentor_of(p_team uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_mentor_of(p_team) then
    raise exception 'You are not the assigned mentor for this team' using errcode = '42501';
  end if;
  return public.my_mentor_id();
end;
$$;
revoke all on function public._require_mentor_of(uuid) from public, anon, authenticated;

create or replace function public.mentor_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_mentor uuid := public.my_mentor_id();
begin
  if v_mentor is null then raise exception 'Only an active mentor can view this' using errcode = '42501'; end if;
  return (
    with mine as (
      select t.* from public.teams t
        join public.mentor_assignments ma on ma.team_id = t.id and ma.status = 'ACTIVE'
       where ma.mentor_id = v_mentor)
    select jsonb_build_object(
      'assigned_teams',   (select count(*) from mine),
      'pending_reviews',  (select count(*) from mine where project_status in ('UNDER_REVIEW', 'MODIFICATIONS_REQUESTED', 'NOT_STARTED')),
      'upcoming_reviews', (select count(*) from public.review_schedules
                            where mentor_id = v_mentor and status = 'SCHEDULED' and review_date >= current_date),
      'under_review',     (select count(*) from mine where project_status = 'UNDER_REVIEW'),
      'modifications',    (select count(*) from mine where project_status = 'MODIFICATIONS_REQUESTED'),
      'accepted',         (select count(*) from mine where project_status in ('MENTOR_APPROVED', 'FINAL_APPROVED')),
      'final_approved',   (select count(*) from mine where project_status = 'FINAL_APPROVED'),
      'suggestions',      (select count(*) from public.project_suggestions where mentor_id = v_mentor)
    ));
end;
$$;

create or replace function public.mentor_add_suggestion(p_team uuid, p_title text, p_details text, p_improvements text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mentor uuid := public._require_mentor_of(p_team);
  v_id uuid;
  v_ctx record;
begin
  insert into public.project_suggestions (team_id, mentor_id, title, details, required_improvements)
  values (p_team, v_mentor, btrim(p_title), btrim(p_details), nullif(btrim(p_improvements), ''))
  returning id into v_id;

  select * into v_ctx from public._team_context(p_team);
  perform public._notify(v_ctx.leader_user_id, 'New mentor suggestion',
    format('%s shared: "%s"', v_ctx.mentor_name, btrim(p_title)), 'info', '/team/updates');
  perform public._queue_email(v_ctx.leader_email, 'New suggestion from your mentor', 'suggestion_added',
    jsonb_build_object('leader_name', v_ctx.leader_name, 'team_name', v_ctx.team_name,
                       'mentor_name', v_ctx.mentor_name, 'title', btrim(p_title)), p_team);
  return v_id;
end;
$$;

create or replace function public.mentor_schedule_review(p_team uuid, p_date date, p_time time, p_type text, p_description text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mentor uuid := public._require_mentor_of(p_team);
  v_id uuid;
  v_ctx record;
begin
  if p_date < current_date then raise exception 'Review date cannot be in the past'; end if;
  insert into public.review_schedules (team_id, mentor_id, review_date, review_time, review_type, description)
  values (p_team, v_mentor, p_date, p_time, p_type, nullif(btrim(p_description), ''))
  returning id into v_id;

  select * into v_ctx from public._team_context(p_team);
  perform public._notify(v_ctx.leader_user_id, 'Review scheduled',
    format('%s review on %s at %s.', initcap(replace(p_type, '_', ' ')), to_char(p_date, 'DD Mon YYYY'), to_char(p_time, 'HH12:MI AM')),
    'review', '/team/schedule');
  perform public._queue_email(v_ctx.leader_email, 'Project review scheduled – ' || to_char(p_date, 'DD Mon YYYY'),
    'review_scheduled',
    jsonb_build_object('leader_name', v_ctx.leader_name, 'team_name', v_ctx.team_name, 'mentor_name', v_ctx.mentor_name,
                       'date', to_char(p_date, 'DD Mon YYYY'), 'time', to_char(p_time, 'HH12:MI AM'),
                       'type', initcap(replace(p_type, '_', ' ')), 'description', p_description), p_team);
  return v_id;
end;
$$;

create or replace function public.mentor_update_schedule(p_schedule uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_s public.review_schedules;
  v_ctx record;
begin
  select * into v_s from public.review_schedules where id = p_schedule for update;
  if v_s.id is null then raise exception 'Schedule not found'; end if;
  perform public._require_mentor_of(v_s.team_id);
  if p_status not in ('COMPLETED', 'CANCELLED') then raise exception 'Invalid status'; end if;
  if v_s.status <> 'SCHEDULED' then raise exception 'This review is already %', lower(v_s.status); end if;
  update public.review_schedules set status = p_status where id = p_schedule;
  if p_status = 'CANCELLED' then
    select * into v_ctx from public._team_context(v_s.team_id);
    perform public._notify(v_ctx.leader_user_id, 'Review cancelled',
      format('The review on %s was cancelled by your mentor.', to_char(v_s.review_date, 'DD Mon YYYY')),
      'warning', '/team/schedule');
  end if;
end;
$$;

create or replace function public.mentor_submit_review(
  p_team uuid, p_decision text, p_comments text, p_improvements text default null, p_schedule uuid default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mentor uuid := public._require_mentor_of(p_team);
  v_team public.teams;
  v_id uuid;
  v_ctx record;
  v_improvements text := nullif(btrim(coalesce(p_improvements, '')), '');
begin
  if p_decision not in ('CONTINUE', 'MODIFICATIONS_REQUESTED', 'ACCEPTED') then
    raise exception 'Invalid decision';
  end if;
  if char_length(btrim(coalesce(p_comments, ''))) < 5 then raise exception 'Review comments are required'; end if;
  if p_decision = 'MODIFICATIONS_REQUESTED' and v_improvements is null then
    raise exception 'List the required improvements when requesting modifications';
  end if;

  select * into v_team from public.teams where id = p_team for update;
  if v_team.registration_status <> 'APPROVED' then raise exception 'Team registration is not approved'; end if;
  if v_team.project_status not in ('NOT_STARTED', 'UNDER_REVIEW', 'MODIFICATIONS_REQUESTED') then
    raise exception 'This project is not open for mentor review (status: %)', v_team.project_status;
  end if;

  insert into public.project_reviews (team_id, mentor_id, schedule_id, decision, comments, required_improvements, improvement_status)
  values (p_team, v_mentor,
          (select id from public.review_schedules where id = p_schedule and team_id = p_team),
          p_decision, btrim(p_comments), v_improvements,
          case when v_improvements is null then 'NOT_REQUIRED' else 'PENDING' end)
  returning id into v_id;

  if p_schedule is not null then
    update public.review_schedules set status = 'COMPLETED'
     where id = p_schedule and team_id = p_team and status = 'SCHEDULED';
  end if;

  select * into v_ctx from public._team_context(p_team);

  if p_decision = 'ACCEPTED' then
    update public.teams set project_status = 'MENTOR_APPROVED' where id = p_team;
    insert into public.project_approvals (team_id, stage, decision, comments, decided_by)
    values (p_team, 'MENTOR', 'APPROVED', btrim(p_comments), auth.uid());

    perform public._notify_tpos('Project awaiting final approval',
      format('%s accepted "%s" by team "%s".', v_ctx.mentor_name, v_ctx.project_title, v_ctx.team_name),
      'approval', '/tpo/final-approvals');
    perform public._queue_email_tpos('Project awaiting final approval – ' || v_ctx.team_name, 'awaiting_final',
      jsonb_build_object('team_name', v_ctx.team_name, 'project_title', v_ctx.project_title,
                         'mentor_name', v_ctx.mentor_name), p_team);
    perform public._notify(v_ctx.leader_user_id, 'Mentor accepted your project',
      'Your mentor accepted the project. It is now pending final approval from the TPO.', 'success', '/team/project');
    perform public._queue_email(v_ctx.leader_email, 'Your mentor accepted the project', 'mentor_accepted',
      jsonb_build_object('leader_name', v_ctx.leader_name, 'team_name', v_ctx.team_name,
                         'project_title', v_ctx.project_title, 'mentor_name', v_ctx.mentor_name), p_team);
  elsif p_decision = 'MODIFICATIONS_REQUESTED' then
    update public.teams set project_status = 'MODIFICATIONS_REQUESTED' where id = p_team;
    insert into public.project_approvals (team_id, stage, decision, comments, decided_by)
    values (p_team, 'MENTOR', 'MODIFICATIONS_REQUESTED', btrim(p_comments), auth.uid());
    perform public._notify(v_ctx.leader_user_id, 'Modifications requested',
      'Your mentor requested modifications. Check Project Updates for details.', 'warning', '/team/updates');
    perform public._queue_email(v_ctx.leader_email, 'Your mentor requested modifications', 'review_feedback',
      jsonb_build_object('leader_name', v_ctx.leader_name, 'team_name', v_ctx.team_name,
                         'mentor_name', v_ctx.mentor_name, 'comments', btrim(p_comments),
                         'improvements', v_improvements), p_team);
  else
    update public.teams set project_status = 'UNDER_REVIEW' where id = p_team;
    perform public._notify(v_ctx.leader_user_id, 'New review feedback',
      'Your mentor added review feedback. Check Project Updates.', 'review', '/team/updates');
  end if;

  return v_id;
end;
$$;

grant execute on function public.mentor_dashboard_stats(), public.mentor_add_suggestion(uuid, text, text, text),
  public.mentor_schedule_review(uuid, date, time, text, text), public.mentor_update_schedule(uuid, text),
  public.mentor_submit_review(uuid, text, text, text, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Realtime for in-app notifications (ignored if publication is absent)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Supabase grants EXECUTE on new functions to anon by default.
-- Remove it from everything except the explicitly public functions.
-- ---------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.prokind = 'f'
       and p.proname not in ('get_public_stats', 'check_enrollment_available', 'check_team_name_available',
                             'is_tpo', 'app_role')
  loop
    execute format('revoke execute on function %s from anon, public', r.sig);
  end loop;
end;
$$;
