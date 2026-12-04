-- =====================================================================
-- INNOVATE HUB · 001 · Core schema
-- Tables, constraints, indexes, timestamps and integrity triggers.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Generic updated_at trigger
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. roles
-- ---------------------------------------------------------------------
create table public.roles (
  id          smallint primary key,
  name        text not null unique check (name in ('tpo', 'team_leader', 'mentor')),
  description text not null,
  created_at  timestamptz not null default now()
);

insert into public.roles (id, name, description) values
  (1, 'tpo',         'Training & Placement Officer – platform administrator'),
  (2, 'team_leader', 'Student team leader – manages a registered team'),
  (3, 'mentor',      'Faculty mentor – reviews assigned projects');

-- ---------------------------------------------------------------------
-- 2. users  (application profile for every auth account)
-- ---------------------------------------------------------------------
create table public.users (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  full_name   text not null check (char_length(full_name) between 2 and 120),
  role_id     smallint not null references public.roles (id),
  phone       text,
  is_active   boolean not null default true,
  activated_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index users_email_key on public.users (lower(email));
create index users_role_idx on public.users (role_id);
create trigger users_updated_at before update on public.users
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 3. project_categories  (exactly four, locked by CHECK)
-- ---------------------------------------------------------------------
create table public.project_categories (
  id          smallint primary key,
  slug        text not null unique check (slug in ('startup', 'research', 'ai', 'social-impact')),
  name        text not null unique,
  description text not null,
  icon        text not null,
  sort_order  smallint not null,
  created_at  timestamptz not null default now()
);

insert into public.project_categories (id, slug, name, description, icon, sort_order) values
  (1, 'startup',       'Startup',                 'Business ideas and entrepreneurial solutions.',               'rocket',  1),
  (2, 'research',      'Research',                'Scientific research and technical exploration.',              'flask',   2),
  (3, 'ai',            'Artificial Intelligence', 'AI, machine learning, automation and intelligent systems.',   'brain',   3),
  (4, 'social-impact', 'Social Impact',           'Projects addressing social and community challenges.',       'heart',   4);

-- ---------------------------------------------------------------------
-- 4. project_ideas
-- ---------------------------------------------------------------------
create table public.project_ideas (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (char_length(title) between 5 and 160),
  category_id  smallint not null references public.project_categories (id),
  abstract     text not null check (char_length(abstract) between 30 and 5000),
  uniqueness   text not null check (char_length(uniqueness) between 10 and 3000),
  status       text not null default 'DRAFT' check (status in ('DRAFT', 'PUBLISHED')),
  is_featured  boolean not null default false,
  published_at timestamptz,
  created_by   uuid references public.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index project_ideas_status_category_idx on public.project_ideas (status, category_id);
create index project_ideas_created_at_idx on public.project_ideas (created_at desc);
create trigger project_ideas_updated_at before update on public.project_ideas
  for each row execute function public.set_updated_at();

-- keep published_at in sync with status
create or replace function public.project_ideas_publish_stamp()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'PUBLISHED' and (tg_op = 'INSERT' or old.status is distinct from 'PUBLISHED') then
    new.published_at := now();
  elsif new.status = 'DRAFT' then
    new.published_at := null;
  end if;
  return new;
end;
$$;
create trigger project_ideas_publish_stamp before insert or update of status on public.project_ideas
  for each row execute function public.project_ideas_publish_stamp();

-- ---------------------------------------------------------------------
-- 5. student_profiles  (team leader + members)
-- ---------------------------------------------------------------------
create table public.student_profiles (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid unique references public.users (id) on delete set null,
  full_name         text not null check (char_length(full_name) between 2 and 120),
  email             text not null check (email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'),
  contact_number    text not null check (contact_number ~ '^\+?[0-9][0-9 -]{6,16}$'),
  class_name        text not null check (char_length(class_name) between 1 and 40),
  semester          smallint not null check (semester between 1 and 10),
  enrollment_number text not null check (enrollment_number ~ '^[A-Za-z0-9]{6,20}$'),
  branch            text not null check (char_length(branch) between 2 and 80),
  department        text not null check (char_length(department) between 2 and 80),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create unique index student_profiles_enrollment_key on public.student_profiles (upper(enrollment_number));
create unique index student_profiles_email_key on public.student_profiles (lower(email));
create trigger student_profiles_updated_at before update on public.student_profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 6. mentor_profiles
-- ---------------------------------------------------------------------
create table public.mentor_profiles (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid unique references public.users (id) on delete set null,
  full_name      text not null check (char_length(full_name) between 2 and 120),
  official_email text not null check (official_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'),
  employee_id    text not null check (employee_id ~ '^[A-Za-z0-9/-]{3,30}$'),
  department     text not null,
  designation    text not null,
  contact_number text not null check (contact_number ~ '^\+?[0-9][0-9 -]{6,16}$'),
  specialization text not null,
  is_active      boolean not null default true,
  account_status text not null default 'NOT_INVITED'
                 check (account_status in ('NOT_INVITED', 'INVITED', 'ACTIVE')),
  invited_at     timestamptz,
  created_by     uuid references public.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index mentor_profiles_email_key on public.mentor_profiles (lower(official_email));
create unique index mentor_profiles_employee_key on public.mentor_profiles (upper(employee_id));
create trigger mentor_profiles_updated_at before update on public.mentor_profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 7. teams
-- ---------------------------------------------------------------------
create sequence public.team_registration_seq start 1001;

create table public.teams (
  id                  uuid primary key default gen_random_uuid(),
  registration_id     text not null unique
                      default ('IH-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.team_registration_seq')::text, 5, '0')),
  name                text not null check (char_length(name) between 3 and 80),
  project_id          uuid not null references public.project_ideas (id) on delete restrict,
  leader_user_id      uuid unique references public.users (id) on delete set null,
  max_members         smallint not null default 5 check (max_members between 1 and 15),
  registration_status text not null default 'PENDING'
                      check (registration_status in ('PENDING', 'APPROVED', 'REJECTED')),
  registration_note   text,
  project_status      text not null default 'NOT_STARTED'
                      check (project_status in ('NOT_STARTED', 'UNDER_REVIEW', 'MODIFICATIONS_REQUESTED',
                                                'MENTOR_APPROVED', 'FINAL_APPROVED', 'REJECTED')),
  submitted_at        timestamptz not null default now(),
  reviewed_at         timestamptz,
  final_decided_at    timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create unique index teams_name_key on public.teams (lower(name));
create index teams_project_idx on public.teams (project_id);
create index teams_registration_status_idx on public.teams (registration_status);
create index teams_project_status_idx on public.teams (project_status);
create trigger teams_updated_at before update on public.teams
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 8. team_members
-- ---------------------------------------------------------------------
create table public.team_members (
  id         uuid primary key default gen_random_uuid(),
  team_id    uuid not null references public.teams (id) on delete cascade,
  student_id uuid not null unique references public.student_profiles (id) on delete cascade,
  is_leader  boolean not null default false,
  joined_at  timestamptz not null default now()
);
create index team_members_team_idx on public.team_members (team_id);
create unique index team_members_one_leader on public.team_members (team_id) where is_leader;

-- Hard server-side team-size limit. Locks the team row so concurrent
-- inserts cannot exceed max_members.
create or replace function public.enforce_team_size()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_max   smallint;
  v_count integer;
begin
  select max_members into v_max from public.teams where id = new.team_id for update;
  if v_max is null then
    raise exception 'Team not found' using errcode = 'P0002';
  end if;
  select count(*) into v_count from public.team_members where team_id = new.team_id;
  if v_count >= v_max then
    raise exception 'Team size limit reached (% of % members). Submit an additional member request.', v_count, v_max
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger team_members_size_limit before insert on public.team_members
  for each row execute function public.enforce_team_size();

-- remove orphaned student profiles when a member row is deleted
create or replace function public.cleanup_student_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.student_profiles sp
   where sp.id = old.student_id
     and sp.user_id is null;
  return old;
end;
$$;
create trigger team_members_cleanup after delete on public.team_members
  for each row execute function public.cleanup_student_profile();

-- ---------------------------------------------------------------------
-- 9. additional_member_requests
-- ---------------------------------------------------------------------
create table public.additional_member_requests (
  id                    uuid primary key default gen_random_uuid(),
  team_id               uuid not null references public.teams (id) on delete cascade,
  existing_member_count smallint not null,
  requested_count       smallint not null check (requested_count between 1 and 5),
  reason                text not null check (char_length(reason) between 20 and 2000),
  proposed_members      jsonb not null default '[]'::jsonb check (jsonb_typeof(proposed_members) = 'array'),
  status                text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED')),
  decision_note         text,
  decided_by            uuid references public.users (id) on delete set null,
  decided_at            timestamptz,
  created_at            timestamptz not null default now()
);
create index amr_team_idx on public.additional_member_requests (team_id);
create index amr_status_idx on public.additional_member_requests (status);
create unique index amr_one_pending_per_team on public.additional_member_requests (team_id) where status = 'PENDING';

-- ---------------------------------------------------------------------
-- 10. mentor_assignments
-- ---------------------------------------------------------------------
create table public.mentor_assignments (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.teams (id) on delete cascade,
  mentor_id   uuid not null references public.mentor_profiles (id) on delete restrict,
  assigned_by uuid references public.users (id) on delete set null,
  status      text not null default 'ACTIVE' check (status in ('ACTIVE', 'REASSIGNED')),
  assigned_at timestamptz not null default now(),
  ended_at    timestamptz
);
create unique index mentor_assignments_one_active on public.mentor_assignments (team_id) where status = 'ACTIVE';
create index mentor_assignments_mentor_idx on public.mentor_assignments (mentor_id, status);

-- ---------------------------------------------------------------------
-- 11. project_suggestions
-- ---------------------------------------------------------------------
create table public.project_suggestions (
  id                    uuid primary key default gen_random_uuid(),
  team_id               uuid not null references public.teams (id) on delete cascade,
  mentor_id             uuid not null references public.mentor_profiles (id) on delete cascade,
  title                 text not null check (char_length(title) between 3 and 160),
  details               text not null check (char_length(details) between 10 and 5000),
  required_improvements text,
  created_at            timestamptz not null default now()
);
create index project_suggestions_team_idx on public.project_suggestions (team_id, created_at desc);

-- ---------------------------------------------------------------------
-- 13. review_schedules  (declared before reviews for FK)
-- ---------------------------------------------------------------------
create table public.review_schedules (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.teams (id) on delete cascade,
  mentor_id   uuid not null references public.mentor_profiles (id) on delete cascade,
  review_date date not null,
  review_time time not null,
  review_type text not null check (review_type in ('PROPOSAL', 'PROGRESS', 'MID_TERM', 'FINAL', 'OTHER')),
  description text,
  status      text not null default 'SCHEDULED' check (status in ('SCHEDULED', 'COMPLETED', 'CANCELLED')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index review_schedules_team_idx on public.review_schedules (team_id, review_date);
create index review_schedules_mentor_idx on public.review_schedules (mentor_id, review_date);
create trigger review_schedules_updated_at before update on public.review_schedules
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 12. project_reviews
-- ---------------------------------------------------------------------
create table public.project_reviews (
  id                    uuid primary key default gen_random_uuid(),
  team_id               uuid not null references public.teams (id) on delete cascade,
  mentor_id             uuid not null references public.mentor_profiles (id) on delete cascade,
  schedule_id           uuid references public.review_schedules (id) on delete set null,
  decision              text not null check (decision in ('CONTINUE', 'MODIFICATIONS_REQUESTED', 'ACCEPTED')),
  comments              text not null check (char_length(comments) between 5 and 5000),
  required_improvements text,
  improvement_status    text not null default 'NOT_REQUIRED'
                        check (improvement_status in ('NOT_REQUIRED', 'PENDING', 'ADDRESSED')),
  review_date           date not null default current_date,
  created_at            timestamptz not null default now()
);
create index project_reviews_team_idx on public.project_reviews (team_id, created_at desc);
create index project_reviews_mentor_idx on public.project_reviews (mentor_id);

-- ---------------------------------------------------------------------
-- 14. project_approvals  (mentor + TPO decision trail)
-- ---------------------------------------------------------------------
create table public.project_approvals (
  id         uuid primary key default gen_random_uuid(),
  team_id    uuid not null references public.teams (id) on delete cascade,
  stage      text not null check (stage in ('MENTOR', 'TPO')),
  decision   text not null check (decision in ('APPROVED', 'REJECTED', 'MODIFICATIONS_REQUESTED')),
  comments   text,
  decided_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index project_approvals_team_idx on public.project_approvals (team_id, created_at desc);

-- ---------------------------------------------------------------------
-- 15. notifications
-- ---------------------------------------------------------------------
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users (id) on delete cascade,
  title      text not null,
  message    text not null,
  type       text not null default 'info',
  link       text,
  is_read    boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, is_read, created_at desc);

-- ---------------------------------------------------------------------
-- 16. email_logs  (outbox + audit log for transactional email)
-- ---------------------------------------------------------------------
create table public.email_logs (
  id              uuid primary key default gen_random_uuid(),
  to_email        text not null,
  subject         text not null,
  template        text not null,
  payload         jsonb not null default '{}'::jsonb,
  status          text not null default 'QUEUED' check (status in ('QUEUED', 'SENDING', 'SENT', 'FAILED', 'SKIPPED')),
  attempts        smallint not null default 0,
  error           text,
  provider_id     text,
  related_team_id uuid references public.teams (id) on delete set null,
  created_at      timestamptz not null default now(),
  sent_at         timestamptz
);
create index email_logs_status_idx on public.email_logs (status, created_at);
