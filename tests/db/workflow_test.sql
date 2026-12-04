-- =====================================================================
-- INNOVATE HUB – database workflow + RLS test suite
-- Run with:  npm run test:db   (needs local PostgreSQL 15+ binaries)
-- =====================================================================
\set QUIET on
\set ON_ERROR_STOP on

-- helper: assert
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'ASSERTION FAILED: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
-- helper: expect an error containing text
create or replace function pg_temp.fails(sql text, expect text, msg text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    if position(lower(expect) in lower(sqlerrm)) > 0 then
      raise notice 'ok - % (blocked: %)', msg, sqlerrm; return;
    end if;
    raise exception 'ASSERTION FAILED: % – unexpected error: %', msg, sqlerrm;
  end;
  raise exception 'ASSERTION FAILED: % – statement succeeded but should fail', msg;
end $$;
grant execute on all functions in schema pg_temp to anon, authenticated, service_role;

-- fixed ids
\set tpo     '''11111111-1111-1111-1111-111111111111'''
\set leader  '''22222222-2222-2222-2222-222222222222'''
\set leader2 '''33333333-3333-3333-3333-333333333333'''
\set mentor1 '''44444444-4444-4444-4444-444444444444'''
\set mentor2 '''55555555-5555-5555-5555-555555555555'''

insert into auth.users (id, email) values
  (:tpo, 'tpo@college.edu'), (:leader, 'aarav@student.edu'), (:leader2, 'zoya@student.edu'),
  (:mentor1, 'mehta@college.edu'), (:mentor2, 'iyer@college.edu');
insert into public.users (id, email, full_name, role_id) values (:tpo, 'tpo@college.edu', 'TPO Office', 1);

create temp table ctx (k text primary key, v text);
grant all on ctx to anon, authenticated, service_role;

-- ---------------------------------------------------------------- TPO
set role authenticated;
select set_config('request.jwt.claim.sub', :tpo, false);

insert into public.project_ideas (title, category_id, abstract, uniqueness, status, created_by)
values ('Smart Campus Energy Monitor', 3, 'IoT sensors and ML forecasting to cut campus electricity usage by detecting waste.',
        'Combines low-cost sensors with per-building forecasting.', 'PUBLISHED', :tpo);
insert into public.project_ideas (title, category_id, abstract, uniqueness, status, created_by)
values ('Unpublished Draft Idea', 1, 'A draft idea that should never be visible to the public portal visitors.',
        'Hidden draft for testing.', 'DRAFT', :tpo);
insert into ctx select 'idea', id from public.project_ideas where status = 'PUBLISHED';
select pg_temp.ok((select published_at is not null from public.project_ideas where status='PUBLISHED'), 'publish stamps published_at');

insert into public.mentor_profiles (full_name, official_email, employee_id, department, designation, contact_number, specialization, created_by)
values ('Dr. Kavita Mehta', 'mehta@college.edu', 'EMP1001', 'Computer Engineering', 'Associate Professor', '9876543210', 'Machine Learning', :tpo),
       ('Prof. Rahul Iyer', 'iyer@college.edu', 'EMP1002', 'Information Technology', 'Assistant Professor', '9876543211', 'IoT', :tpo);
insert into ctx select 'm1', id from public.mentor_profiles where employee_id = 'EMP1001';
insert into ctx select 'm2', id from public.mentor_profiles where employee_id = 'EMP1002';
select pg_temp.fails($$update public.mentor_profiles set is_active = false$$, 'permission denied', 'TPO cannot flip is_active directly (edge function only)');
select pg_temp.ok((public.tpo_dashboard_stats()->>'total_ideas')::int = 2, 'TPO dashboard stats');
reset role;

-- ---------------------------------------------------------------- ANON
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select pg_temp.ok((select count(*) from public.project_ideas) = 1, 'anon sees only published ideas');
select pg_temp.fails($$insert into public.project_ideas (title, category_id, abstract, uniqueness) values ('xxxxxx',1,repeat('a',40),'bbbbbbbbbbbb')$$,
  'permission denied', 'anon cannot create ideas');
select pg_temp.fails($$select * from public.teams$$, 'permission denied', 'anon cannot read teams');
select pg_temp.fails($$select * from public.student_profiles$$, 'permission denied', 'anon cannot read students');
select pg_temp.fails($$select public.tpo_dashboard_stats()$$, 'permission denied', 'anon cannot call TPO functions');
select pg_temp.fails($$select * from public.register_team('{}'::jsonb)$$, 'permission denied', 'anon cannot call register_team directly');
select pg_temp.ok(public.check_enrollment_available('ENR2024001'), 'enrollment availability check');
select pg_temp.ok((public.get_public_stats()->>'ideas')::int = 1, 'public stats');
reset role;

-- ---------------------------------------------------------------- REGISTRATION (service role via edge function)
set role service_role;
create temp table m (j jsonb);
select pg_temp.fails(format($$select * from public.register_team(%L::jsonb)$$, jsonb_build_object(
  'team_name', 'Too Many', 'project_id', (select v from ctx where k='idea'),
  'leader', jsonb_build_object('full_name','A','email','a@x.edu','contact_number','9000000000','class_name','A','semester',5,'enrollment_number','ENR000001','branch','CE','department','CE'),
  'members', (select jsonb_agg(jsonb_build_object('full_name','Member '||g,'email','m'||g||'@x.edu','contact_number','900000000'||g,
              'class_name','A','semester',5,'enrollment_number','ENR10000'||g,'branch','CE','department','CE')) from generate_series(1,5) g))),
  'at most 5', 'registration rejects 6 members');

select pg_temp.fails(format($$select * from public.register_team(%L::jsonb)$$, jsonb_build_object(
  'team_name', 'Dup Team', 'project_id', (select v from ctx where k='idea'),
  'leader', jsonb_build_object('full_name','Aa','email','a@x.edu','contact_number','9000000000','class_name','A','semester',5,'enrollment_number','ENR000001','branch','CE','department','CE'),
  'members', jsonb_build_array(jsonb_build_object('full_name','Bb','email','b@x.edu','contact_number','9000000001','class_name','A','semester',5,'enrollment_number','enr000001','branch','CE','department','CE')))),
  'duplicate enrollment', 'registration rejects duplicate enrollment numbers');

select pg_temp.fails(format($$select * from public.register_team(%L::jsonb)$$, jsonb_build_object(
  'team_name', 'Draft Team', 'project_id', (select id from public.project_ideas where status='DRAFT'),
  'leader', jsonb_build_object('full_name','Aa','email','a@x.edu','contact_number','9000000000','class_name','A','semester',5,'enrollment_number','ENR000001','branch','CE','department','CE'),
  'members', '[]'::jsonb)), 'not available', 'cannot register for unpublished idea');

insert into ctx select 'team1', team_id from public.register_team(jsonb_build_object(
  'team_name', 'Code Crusaders', 'project_id', (select v from ctx where k='idea'),
  'leader', jsonb_build_object('full_name','Aarav Shah','email','aarav@student.edu','contact_number','+91 98250 11111','class_name','TY-A','semester',5,'enrollment_number','ENR2024001','branch','Computer Engineering','department','Engineering'),
  'members', (select jsonb_agg(jsonb_build_object('full_name','Member '||g,'email','member'||g||'@student.edu','contact_number','98250 2222'||g,
              'class_name','TY-A','semester',5,'enrollment_number','ENR202410'||g,'branch','Computer Engineering','department','Engineering')) from generate_series(1,4) g)));
select pg_temp.ok((select count(*) from public.team_members where team_id = (select v from ctx where k='team1')::uuid) = 5, 'team registered with 5 members');
select pg_temp.ok((select registration_status from public.teams where id = (select v from ctx where k='team1')::uuid) = 'PENDING', 'status is PENDING');
select pg_temp.ok((select registration_id like 'IH-%' from public.teams where id = (select v from ctx where k='team1')::uuid), 'registration ID generated');
select pg_temp.ok((select count(*) from public.notifications where user_id = :tpo and type='registration') = 1, 'TPO notified of registration');
select pg_temp.ok((select count(*) from public.email_logs where template='registration_received') = 1, 'confirmation email queued');
select public.link_team_leader((select v from ctx where k='team1')::uuid, :leader);

insert into ctx select 'team2', team_id from public.register_team(jsonb_build_object(
  'team_name', 'Green Minds', 'project_id', (select v from ctx where k='idea'),
  'leader', jsonb_build_object('full_name','Zoya Khan','email','zoya@student.edu','contact_number','9825033333','class_name','SY-B','semester',3,'enrollment_number','ENR2024200','branch','IT','department','Engineering'),
  'members', '[]'::jsonb));
select public.link_team_leader((select v from ctx where k='team2')::uuid, :leader2);
select pg_temp.fails(format($$select * from public.register_team(%L::jsonb)$$, jsonb_build_object(
  'team_name', 'Other Team', 'project_id', (select v from ctx where k='idea'),
  'leader', jsonb_build_object('full_name','Xx','email','new@student.edu','contact_number','9000000000','class_name','A','semester',5,'enrollment_number','ENR2024001','branch','CE','department','CE'),
  'members', '[]'::jsonb)), 'already registered', 'enrollment number cannot join a second team');
reset role;

-- ---------------------------------------------------------------- LEADER
set role authenticated;
select set_config('request.jwt.claim.sub', :leader, false);
select pg_temp.ok((select count(*) from public.teams) = 1, 'leader sees only own team');
select pg_temp.ok((select count(*) from public.student_profiles) = 5, 'leader sees only own members');
select pg_temp.ok((select count(*) from public.users) = 1, 'leader sees only own user row');
select pg_temp.fails($$update public.users set role_id = 1$$, 'permission denied', 'leader cannot change own role');
select pg_temp.fails($$select public.leader_add_member('{"full_name":"Extra One","email":"extra1@student.edu","contact_number":"9825044444","class_name":"TY-A","semester":5,"enrollment_number":"ENR2024900","branch":"CE","department":"Engineering"}'::jsonb)$$,
  'limit reached', 'leader cannot exceed 5 members');
select pg_temp.fails($$insert into public.team_members (team_id, student_id) values (gen_random_uuid(), gen_random_uuid())$$,
  'permission denied', 'leader cannot insert team_members directly');
select pg_temp.fails($$select public.tpo_set_registration_status((select id from public.teams limit 1), 'APPROVED')$$,
  'only the tpo', 'leader cannot approve own registration');
select pg_temp.fails($$select public.mentor_add_suggestion((select id from public.teams limit 1), 'Hello', 'Some detailed text')$$,
  'not the assigned mentor', 'leader cannot post mentor suggestions');
insert into ctx select 'req', public.leader_submit_member_request(1, 'We need a hardware specialist for the sensor network.',
  '[{"full_name":"Extra One","email":"extra1@student.edu","contact_number":"9825044444","class_name":"TY-A","semester":5,"enrollment_number":"ENR2024900","branch":"CE","department":"Engineering"}]'::jsonb);
select pg_temp.fails($$select public.leader_submit_member_request(1, 'Another request while one is pending already.', '[{"full_name":"Extra Two","email":"extra2@student.edu","contact_number":"9825044445","class_name":"TY-A","semester":5,"enrollment_number":"ENR2024901","branch":"CE","department":"Engineering"}]'::jsonb)$$,
  'pending request', 'only one pending request at a time');
reset role;

-- ---------------------------------------------------------------- TPO decisions
set role authenticated;
select set_config('request.jwt.claim.sub', :tpo, false);
select pg_temp.ok((select count(*) from public.teams) = 2, 'TPO sees all teams');
select pg_temp.fails(format($$select public.tpo_assign_mentor(%L, %L)$$, (select v from ctx where k='team1'), (select v from ctx where k='m1')),
  'approve the team', 'cannot assign mentor before approval');
select public.tpo_decide_member_request((select v from ctx where k='req')::uuid, true, 'Approved for hardware work');
select public.tpo_set_registration_status((select v from ctx where k='team1')::uuid, 'APPROVED');
select pg_temp.fails(format($$select public.tpo_set_registration_status(%L, 'REJECTED', '')$$, (select v from ctx where k='team2')),
  'reason', 'rejection needs a reason');
insert into ctx select 'assign', public.tpo_assign_mentor((select v from ctx where k='team1')::uuid, (select v from ctx where k='m1')::uuid)::text;
select pg_temp.ok(((select v from ctx where k='assign')::jsonb->>'needs_invite')::boolean, 'new mentor flagged for invite');
select pg_temp.ok((select project_status from public.teams where id=(select v from ctx where k='team1')::uuid) = 'UNDER_REVIEW', 'assignment starts review');
reset role;

set role service_role;
select public.link_mentor_account((select v from ctx where k='m1')::uuid, :mentor1);
select public.link_mentor_account((select v from ctx where k='m2')::uuid, :mentor2);
reset role;

-- ---------------------------------------------------------------- LEADER adds approved member
set role authenticated;
select set_config('request.jwt.claim.sub', :leader, false);
select public.leader_add_member('{"full_name":"Extra One","email":"extra1@student.edu","contact_number":"9825044444","class_name":"TY-A","semester":5,"enrollment_number":"ENR2024900","branch":"CE","department":"Engineering"}'::jsonb);
select pg_temp.ok((select count(*) from public.team_members) = 6, 'approved extra member added (6)');
select pg_temp.fails($$select public.leader_add_member('{"full_name":"Extra Two","email":"extra2@student.edu","contact_number":"9825044445","class_name":"TY-A","semester":5,"enrollment_number":"ENR2024901","branch":"CE","department":"Engineering"}'::jsonb)$$,
  'limit reached', 'cannot exceed approved limit');
select pg_temp.fails($$select public.leader_remove_member((select student_id from public.team_members where not is_leader limit 1))$$,
  'cannot be removed', 'members locked after TPO review');
select pg_temp.ok((select count(*) from public.mentor_profiles) = 1, 'leader sees only assigned mentor');
reset role;

-- ---------------------------------------------------------------- MENTOR 2 (not assigned)
set role authenticated;
select set_config('request.jwt.claim.sub', :mentor2, false);
select pg_temp.ok((select count(*) from public.teams) = 0, 'unassigned mentor sees no teams');
select pg_temp.fails(format($$select public.mentor_add_suggestion(%L, 'Title here', 'Details text here')$$, (select v from ctx where k='team1')),
  'not the assigned mentor', 'unassigned mentor cannot give suggestions');
reset role;

-- ---------------------------------------------------------------- MENTOR 1
set role authenticated;
select set_config('request.jwt.claim.sub', :mentor1, false);
select public.mark_account_activated();
select pg_temp.ok((select count(*) from public.teams) = 1, 'mentor sees only assigned team');
select pg_temp.ok((select count(*) from public.student_profiles) = 6, 'mentor sees assigned team members');
select pg_temp.ok((select count(*) from public.project_ideas) = 1, 'mentor sees project idea');
select pg_temp.fails($$select public.tpo_final_decision((select id from public.teams limit 1), 'APPROVED')$$, 'only the tpo', 'mentor cannot give final approval');
select public.mentor_add_suggestion((select v from ctx where k='team1')::uuid, 'Add a data pipeline diagram', 'Please document how sensor data flows to the forecasting model.', 'Architecture diagram');
insert into ctx select 'sched', public.mentor_schedule_review((select v from ctx where k='team1')::uuid, current_date + 7, '10:30', 'PROGRESS', 'First progress review');
select pg_temp.fails(format($$select public.mentor_schedule_review(%L, current_date - 1, '10:30', 'PROGRESS')$$, (select v from ctx where k='team1')),
  'past', 'cannot schedule in the past');
select pg_temp.fails(format($$select public.mentor_submit_review(%L, 'MODIFICATIONS_REQUESTED', 'Needs work')$$, (select v from ctx where k='team1')),
  'required improvements', 'modification request needs improvements');
insert into ctx select 'rev1', public.mentor_submit_review((select v from ctx where k='team1')::uuid, 'MODIFICATIONS_REQUESTED',
  'Good start, but the forecasting evaluation is missing.', 'Add MAE/RMSE evaluation', (select v from ctx where k='sched')::uuid);
select pg_temp.ok((select status from public.review_schedules where id = (select v from ctx where k='sched')::uuid) = 'COMPLETED', 'linked schedule completed');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :leader, false);
select pg_temp.ok((select count(*) from public.project_suggestions) = 1, 'team sees mentor suggestion');
select pg_temp.ok((select project_status from public.teams) = 'MODIFICATIONS_REQUESTED', 'team sees modification status');
select public.leader_mark_improvement((select v from ctx where k='rev1')::uuid);
select pg_temp.ok((select improvement_status from public.project_reviews) = 'ADDRESSED', 'leader marked improvement addressed');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :mentor1, false);
select public.mentor_submit_review((select v from ctx where k='team1')::uuid, 'ACCEPTED', 'Evaluation added. Project accepted.');
select pg_temp.ok((select project_status from public.teams) = 'MENTOR_APPROVED', 'mentor acceptance -> MENTOR_APPROVED');
select pg_temp.fails(format($$select public.mentor_submit_review(%L, 'CONTINUE', 'More comments')$$, (select v from ctx where k='team1')),
  'not open for mentor review', 'mentor cannot review after acceptance');
reset role;

-- ---------------------------------------------------------------- TPO FINAL
set role authenticated;
select set_config('request.jwt.claim.sub', :tpo, false);
select pg_temp.ok((public.tpo_dashboard_stats()->>'awaiting_final')::int = 1, 'project appears in final approval queue');
select pg_temp.ok((select count(*) from public.notifications where type='approval') = 1, 'TPO notified of mentor acceptance');
select pg_temp.fails(format($$select public.tpo_final_decision(%L, 'APPROVED')$$, (select v from ctx where k='team2')),
  'mentor-approved', 'final decision only for mentor-approved projects');
select public.tpo_final_decision((select v from ctx where k='team1')::uuid, 'APPROVED', 'Excellent work');
select pg_temp.ok((select project_status from public.teams where id=(select v from ctx where k='team1')::uuid) = 'FINAL_APPROVED', 'TPO approval -> FINAL_APPROVED');
select pg_temp.ok((select count(*) from public.project_approvals) = 3, 'approval trail recorded (mentor x2 + TPO)');
select pg_temp.ok((select count(*) from public.email_logs where template='final_decision') = 2, 'final emails queued to leader and mentor');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :leader, false);
select pg_temp.ok((select count(*) from public.notifications where title = 'Final approval granted') = 1, 'leader notified of final approval');
select pg_temp.ok((select count(*) from public.email_logs) = 0, 'leader cannot read email logs (RLS)');
select public.mark_all_notifications_read();
select pg_temp.ok((select bool_and(is_read) from public.notifications), 'leader marks notifications read');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :mentor1, false);
select pg_temp.ok((select count(*) from public.notifications where title = 'Final approval granted') = 1, 'mentor notified of final approval');
select pg_temp.ok((public.mentor_dashboard_stats()->>'final_approved')::int = 1, 'mentor dashboard stats');
reset role;

-- ---------------------------------------------------------------- deactivation
set role service_role;
select public.set_mentor_active((select v from ctx where k='m1')::uuid, false);
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', :mentor1, false);
select pg_temp.ok((select count(*) from public.teams) = 0, 'deactivated mentor loses access');
reset role;

-- ---------------------------------------------------------------- email outbox claim
set role service_role;
select pg_temp.ok((select count(*) from public.claim_email_batch(100)) > 0, 'email batch can be claimed');
select pg_temp.ok((select count(*) from public.claim_email_batch(100)) = 0, 'claimed emails are not re-claimed');
reset role;
