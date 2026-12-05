-- =====================================================================
-- INNOVATE HUB · Neon PostgreSQL Schema (Idempotent)
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- 1. roles
CREATE TABLE IF NOT EXISTS public.roles (
  id          smallint PRIMARY KEY,
  name        text NOT NULL UNIQUE CHECK (name IN ('tpo', 'team_leader', 'mentor', 'judge')),
  description text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Ensure existing constraint allows 'judge' when upgrading from Phase 1
ALTER TABLE public.roles DROP CONSTRAINT IF EXISTS roles_name_check;
ALTER TABLE public.roles ADD CONSTRAINT roles_name_check CHECK (name IN ('tpo', 'team_leader', 'mentor', 'judge'));

INSERT INTO public.roles (id, name, description) VALUES
  (1, 'tpo',         'Training & Placement Officer – platform administrator'),
  (2, 'team_leader', 'Student team leader – manages a registered team'),
  (3, 'mentor',      'Faculty mentor – reviews assigned projects'),
  (4, 'judge',       'Event judge – evaluates and scores assigned projects')
ON CONFLICT (id) DO NOTHING;

-- 2. users
CREATE TABLE IF NOT EXISTS public.users (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email                text NOT NULL,
  password_hash        text NOT NULL,
  full_name            text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 120),
  role_id              smallint NOT NULL REFERENCES public.roles (id),
  phone                text,
  is_active            boolean NOT NULL DEFAULT true,
  must_change_password boolean NOT NULL DEFAULT false,
  activated_at         timestamptz,
  reset_token          text,
  reset_expires_at     timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON public.users (lower(email));
CREATE INDEX IF NOT EXISTS users_role_idx ON public.users (role_id);
DROP TRIGGER IF EXISTS users_updated_at ON public.users;
CREATE TRIGGER users_updated_at BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. project_categories
CREATE TABLE IF NOT EXISTS public.project_categories (
  id          smallint PRIMARY KEY,
  slug        text NOT NULL UNIQUE CHECK (slug IN ('startup', 'research', 'ai', 'social-impact')),
  name        text NOT NULL UNIQUE,
  description text NOT NULL,
  icon        text NOT NULL,
  sort_order  smallint NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.project_categories (id, slug, name, description, icon, sort_order) VALUES
  (1, 'startup',       'Startup',                 'Business ideas and entrepreneurial solutions.',             'rocket', 1),
  (2, 'research',      'Research',                'Scientific research and technical exploration.',            'flask',  2),
  (3, 'ai',            'Artificial Intelligence', 'AI, machine learning, automation and intelligent systems.', 'brain',  3),
  (4, 'social-impact', 'Social Impact',           'Projects addressing social and community challenges.',     'heart',  4)
ON CONFLICT (id) DO NOTHING;

-- 4. project_ideas
CREATE TABLE IF NOT EXISTS public.project_ideas (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title        text NOT NULL CHECK (char_length(title) BETWEEN 5 AND 160),
  category_id  smallint NOT NULL REFERENCES public.project_categories (id),
  abstract     text NOT NULL CHECK (char_length(abstract) BETWEEN 30 AND 5000),
  uniqueness   text NOT NULL CHECK (char_length(uniqueness) BETWEEN 10 AND 3000),
  status       text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED')),
  is_featured  boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  created_by   uuid REFERENCES public.users (id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS project_ideas_status_category_idx ON public.project_ideas (status, category_id);
CREATE INDEX IF NOT EXISTS project_ideas_created_at_idx ON public.project_ideas (created_at DESC);
DROP TRIGGER IF EXISTS project_ideas_updated_at ON public.project_ideas;
CREATE TRIGGER project_ideas_updated_at BEFORE UPDATE ON public.project_ideas
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.project_ideas_publish_stamp()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'PUBLISHED' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'PUBLISHED') THEN
    NEW.published_at := COALESCE(NEW.published_at, now());
  ELSIF NEW.status = 'DRAFT' THEN
    NEW.published_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS project_ideas_publish_stamp ON public.project_ideas;
CREATE TRIGGER project_ideas_publish_stamp BEFORE INSERT OR UPDATE OF status ON public.project_ideas
  FOR EACH ROW EXECUTE FUNCTION public.project_ideas_publish_stamp();

-- 5. student_profiles
CREATE TABLE IF NOT EXISTS public.student_profiles (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid UNIQUE REFERENCES public.users (id) ON DELETE SET NULL,
  full_name         text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 120),
  email             text NOT NULL CHECK (email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'),
  contact_number    text NOT NULL CHECK (contact_number ~ '^\+?[0-9][0-9 -]{6,16}$'),
  class_name        text NOT NULL CHECK (char_length(class_name) BETWEEN 1 AND 40),
  semester          smallint NOT NULL CHECK (semester BETWEEN 1 AND 10),
  enrollment_number text NOT NULL CHECK (enrollment_number ~ '^[A-Za-z0-9]{6,20}$'),
  branch            text NOT NULL CHECK (char_length(branch) BETWEEN 2 AND 80),
  department        text NOT NULL CHECK (char_length(department) BETWEEN 2 AND 80),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS student_profiles_enrollment_key ON public.student_profiles (upper(enrollment_number));
CREATE UNIQUE INDEX IF NOT EXISTS student_profiles_email_key ON public.student_profiles (lower(email));
DROP TRIGGER IF EXISTS student_profiles_updated_at ON public.student_profiles;
CREATE TRIGGER student_profiles_updated_at BEFORE UPDATE ON public.student_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. mentor_profiles
CREATE TABLE IF NOT EXISTS public.mentor_profiles (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid UNIQUE REFERENCES public.users (id) ON DELETE SET NULL,
  full_name      text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 120),
  official_email text NOT NULL CHECK (official_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'),
  employee_id    text NOT NULL CHECK (employee_id ~ '^[A-Za-z0-9/-]{3,30}$'),
  department     text NOT NULL,
  designation    text NOT NULL,
  contact_number text NOT NULL CHECK (contact_number ~ '^\+?[0-9][0-9 -]{6,16}$'),
  specialization text NOT NULL,
  is_active      boolean NOT NULL DEFAULT true,
  account_status text NOT NULL DEFAULT 'NOT_INVITED'
                 CHECK (account_status IN ('NOT_INVITED', 'INVITED', 'ACTIVE')),
  invited_at     timestamptz,
  created_by     uuid REFERENCES public.users (id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS mentor_profiles_email_key ON public.mentor_profiles (lower(official_email));
CREATE UNIQUE INDEX IF NOT EXISTS mentor_profiles_employee_key ON public.mentor_profiles (upper(employee_id));
DROP TRIGGER IF EXISTS mentor_profiles_updated_at ON public.mentor_profiles;
CREATE TRIGGER mentor_profiles_updated_at BEFORE UPDATE ON public.mentor_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. teams
CREATE SEQUENCE IF NOT EXISTS public.team_registration_seq START 1001;

CREATE TABLE IF NOT EXISTS public.teams (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id     text NOT NULL UNIQUE
                      DEFAULT ('IH-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.team_registration_seq')::text, 5, '0')),
  name                text NOT NULL CHECK (char_length(name) BETWEEN 3 AND 80),
  project_id          uuid NOT NULL REFERENCES public.project_ideas (id) ON DELETE RESTRICT,
  leader_user_id      uuid UNIQUE REFERENCES public.users (id) ON DELETE SET NULL,
  max_members         smallint NOT NULL DEFAULT 5 CHECK (max_members BETWEEN 1 AND 15),
  registration_status text NOT NULL DEFAULT 'PENDING'
                      CHECK (registration_status IN ('PENDING', 'APPROVED', 'REJECTED')),
  registration_note   text,
  project_status      text NOT NULL DEFAULT 'NOT_STARTED'
                      CHECK (project_status IN ('NOT_STARTED', 'UNDER_REVIEW', 'MODIFICATIONS_REQUESTED',
                                                'MENTOR_APPROVED', 'FINAL_APPROVED', 'REJECTED')),
  submitted_at        timestamptz NOT NULL DEFAULT now(),
  reviewed_at         timestamptz,
  final_decided_at    timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS teams_name_key ON public.teams (lower(name));
CREATE INDEX IF NOT EXISTS teams_project_idx ON public.teams (project_id);
CREATE INDEX IF NOT EXISTS teams_registration_status_idx ON public.teams (registration_status);
CREATE INDEX IF NOT EXISTS teams_project_status_idx ON public.teams (project_status);
DROP TRIGGER IF EXISTS teams_updated_at ON public.teams;
CREATE TRIGGER teams_updated_at BEFORE UPDATE ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. team_members
CREATE TABLE IF NOT EXISTS public.team_members (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id    uuid NOT NULL REFERENCES public.teams (id) ON DELETE CASCADE,
  student_id uuid NOT NULL UNIQUE REFERENCES public.student_profiles (id) ON DELETE CASCADE,
  is_leader  boolean NOT NULL DEFAULT false,
  joined_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS team_members_team_idx ON public.team_members (team_id);
CREATE UNIQUE INDEX IF NOT EXISTS team_members_one_leader ON public.team_members (team_id) WHERE is_leader;

CREATE OR REPLACE FUNCTION public.enforce_team_size()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_max   smallint;
  v_count integer;
BEGIN
  SELECT max_members INTO v_max FROM public.teams WHERE id = NEW.team_id FOR UPDATE;
  IF v_max IS NULL THEN
    RAISE EXCEPTION 'Team not found';
  END IF;
  SELECT count(*) INTO v_count FROM public.team_members WHERE team_id = NEW.team_id;
  IF v_count >= v_max THEN
    RAISE EXCEPTION 'Team size limit reached (% of % members). Submit an additional member request.', v_count, v_max;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS team_members_size_limit ON public.team_members;
CREATE TRIGGER team_members_size_limit BEFORE INSERT ON public.team_members
  FOR EACH ROW EXECUTE FUNCTION public.enforce_team_size();

CREATE OR REPLACE FUNCTION public.cleanup_student_profile()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM public.student_profiles sp
   WHERE sp.id = OLD.student_id
     AND sp.user_id IS NULL;
  RETURN OLD;
END;
$$;
DROP TRIGGER IF EXISTS team_members_cleanup ON public.team_members;
CREATE TRIGGER team_members_cleanup AFTER DELETE ON public.team_members
  FOR EACH ROW EXECUTE FUNCTION public.cleanup_student_profile();

-- 9. additional_member_requests
CREATE TABLE IF NOT EXISTS public.additional_member_requests (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id               uuid NOT NULL REFERENCES public.teams (id) ON DELETE CASCADE,
  existing_member_count smallint NOT NULL,
  requested_count       smallint NOT NULL CHECK (requested_count BETWEEN 1 AND 5),
  reason                text NOT NULL CHECK (char_length(reason) BETWEEN 20 AND 2000),
  proposed_members      jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(proposed_members) = 'array'),
  status                text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  decision_note         text,
  decided_by            uuid REFERENCES public.users (id) ON DELETE SET NULL,
  decided_at            timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS amr_team_idx ON public.additional_member_requests (team_id);
CREATE INDEX IF NOT EXISTS amr_status_idx ON public.additional_member_requests (status);
CREATE UNIQUE INDEX IF NOT EXISTS amr_one_pending_per_team ON public.additional_member_requests (team_id) WHERE status = 'PENDING';

-- 10. mentor_assignments
CREATE TABLE IF NOT EXISTS public.mentor_assignments (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id     uuid NOT NULL REFERENCES public.teams (id) ON DELETE CASCADE,
  mentor_id   uuid NOT NULL REFERENCES public.mentor_profiles (id) ON DELETE RESTRICT,
  assigned_by uuid REFERENCES public.users (id) ON DELETE SET NULL,
  status      text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REASSIGNED')),
  assigned_at timestamptz NOT NULL DEFAULT now(),
  ended_at    timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS mentor_assignments_one_active ON public.mentor_assignments (team_id) WHERE status = 'ACTIVE';
CREATE INDEX IF NOT EXISTS mentor_assignments_mentor_idx ON public.mentor_assignments (mentor_id, status);

-- 11. project_suggestions
CREATE TABLE IF NOT EXISTS public.project_suggestions (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id               uuid NOT NULL REFERENCES public.teams (id) ON DELETE CASCADE,
  mentor_id             uuid NOT NULL REFERENCES public.mentor_profiles (id) ON DELETE CASCADE,
  title                 text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 160),
  details               text NOT NULL CHECK (char_length(details) BETWEEN 10 AND 5000),
  required_improvements text,
  created_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS project_suggestions_team_idx ON public.project_suggestions (team_id, created_at DESC);

-- 12. review_schedules
CREATE TABLE IF NOT EXISTS public.review_schedules (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id     uuid NOT NULL REFERENCES public.teams (id) ON DELETE CASCADE,
  mentor_id   uuid NOT NULL REFERENCES public.mentor_profiles (id) ON DELETE CASCADE,
  review_date date NOT NULL,
  review_time time NOT NULL,
  review_type text NOT NULL CHECK (review_type IN ('PROPOSAL', 'PROGRESS', 'MID_TERM', 'FINAL', 'OTHER')),
  description text,
  status      text NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'COMPLETED', 'CANCELLED')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS review_schedules_team_idx ON public.review_schedules (team_id, review_date);
CREATE INDEX IF NOT EXISTS review_schedules_mentor_idx ON public.review_schedules (mentor_id, review_date);
DROP TRIGGER IF EXISTS review_schedules_updated_at ON public.review_schedules;
CREATE TRIGGER review_schedules_updated_at BEFORE UPDATE ON public.review_schedules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 13. project_reviews
CREATE TABLE IF NOT EXISTS public.project_reviews (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id               uuid NOT NULL REFERENCES public.teams (id) ON DELETE CASCADE,
  mentor_id             uuid NOT NULL REFERENCES public.mentor_profiles (id) ON DELETE CASCADE,
  schedule_id           uuid REFERENCES public.review_schedules (id) ON DELETE SET NULL,
  decision              text NOT NULL CHECK (decision IN ('CONTINUE', 'MODIFICATIONS_REQUESTED', 'ACCEPTED')),
  comments              text NOT NULL CHECK (char_length(comments) BETWEEN 5 AND 5000),
  required_improvements text,
  improvement_status    text NOT NULL DEFAULT 'NOT_REQUIRED'
                        CHECK (improvement_status IN ('NOT_REQUIRED', 'PENDING', 'ADDRESSED')),
  review_date           date NOT NULL DEFAULT current_date,
  created_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS project_reviews_team_idx ON public.project_reviews (team_id, created_at DESC);
CREATE INDEX IF NOT EXISTS project_reviews_mentor_idx ON public.project_reviews (mentor_id);

-- 14. project_approvals
CREATE TABLE IF NOT EXISTS public.project_approvals (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id    uuid NOT NULL REFERENCES public.teams (id) ON DELETE CASCADE,
  stage      text NOT NULL CHECK (stage IN ('MENTOR', 'TPO')),
  decision   text NOT NULL CHECK (decision IN ('APPROVED', 'REJECTED', 'MODIFICATIONS_REQUESTED')),
  comments   text,
  decided_by uuid REFERENCES public.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS project_approvals_team_idx ON public.project_approvals (team_id, created_at DESC);

-- 15. notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  title      text NOT NULL,
  message    text NOT NULL,
  type       text NOT NULL DEFAULT 'info',
  link       text,
  is_read    boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON public.notifications (user_id, is_read, created_at DESC);

-- 16. email_logs
CREATE TABLE IF NOT EXISTS public.email_logs (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  to_email        text NOT NULL,
  subject         text NOT NULL,
  template        text NOT NULL,
  payload         jsonb NOT NULL DEFAULT '{}'::jsonb,
  status          text NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'SENDING', 'SENT', 'FAILED', 'SKIPPED')),
  attempts        smallint NOT NULL DEFAULT 0,
  error           text,
  provider_id     text,
  related_team_id uuid REFERENCES public.teams (id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  sent_at         timestamptz
);
CREATE INDEX IF NOT EXISTS email_logs_status_idx ON public.email_logs (status, created_at);

-- =====================================================================
-- TECHMANJARI PHASE 2 · Editions, Venue Allocation, Daily Uploads, Visitors, Judges & Scoring
-- =====================================================================

-- 17. editions
CREATE TABLE IF NOT EXISTS public.editions (
  year       smallint PRIMARY KEY CHECK (year IN (2026, 2027, 2028)),
  name       text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.editions (year, name, is_default) VALUES
  (2026, 'TechManjari 2026', false),
  (2027, 'TechManjari 2027', true),
  (2028, 'TechManjari 2028', false)
ON CONFLICT (year) DO NOTHING;

-- Attach edition_year to teams (default 2027)
ALTER TABLE public.teams ADD COLUMN IF NOT EXISTS edition_year smallint NOT NULL DEFAULT 2027 REFERENCES public.editions (year);
CREATE INDEX IF NOT EXISTS teams_edition_idx ON public.teams (edition_year);

-- 18. slots (8 slots per edition: 2 per category, capacity = 10 each)
CREATE TABLE IF NOT EXISTS public.slots (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_year smallint NOT NULL REFERENCES public.editions (year) ON DELETE CASCADE,
  category_id  smallint NOT NULL REFERENCES public.project_categories (id),
  slot_number  smallint NOT NULL CHECK (slot_number BETWEEN 1 AND 2),
  code         text NOT NULL,
  capacity     smallint NOT NULL DEFAULT 10 CHECK (capacity = 10),
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (edition_year, code),
  UNIQUE (edition_year, category_id, slot_number)
);
CREATE INDEX IF NOT EXISTS slots_edition_cat_idx ON public.slots (edition_year, category_id, slot_number);

-- Pre-populate 2 blocks per category (AI-1..2, ST-1..2, SI-1..2, RS-1..2) for 2026, 2027, 2028
INSERT INTO public.slots (edition_year, category_id, slot_number, code, capacity)
SELECT e.year, c.cat_id, s.num, c.prefix || '-' || s.num::text, 10
FROM public.editions e
CROSS JOIN (VALUES (3, 'AI'), (1, 'ST'), (4, 'SI'), (2, 'RS')) AS c(cat_id, prefix)
CROSS JOIN generate_series(1, 2) AS s(num)
ON CONFLICT (edition_year, code) DO NOTHING;

-- Clean up empty blocks > 2 if migrating from an earlier 8-slot schema
DELETE FROM public.slots s
WHERE s.slot_number > 2
  AND NOT EXISTS (SELECT 1 FROM public.slot_positions sp WHERE sp.slot_id = s.id)
  AND NOT EXISTS (SELECT 1 FROM public.judge_allocations ja WHERE ja.slot_id = s.id);

-- 19. slot_positions (positions 1..10 inside each slot)
CREATE TABLE IF NOT EXISTS public.slot_positions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_year    smallint NOT NULL REFERENCES public.editions (year) ON DELETE CASCADE,
  slot_id         uuid NOT NULL REFERENCES public.slots (id) ON DELETE CASCADE,
  position_number smallint NOT NULL CHECK (position_number BETWEEN 1 AND 10),
  team_id         uuid NOT NULL REFERENCES public.teams (id) ON DELETE CASCADE,
  assigned_by     uuid REFERENCES public.users (id) ON DELETE SET NULL,
  assigned_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (slot_id, position_number),
  UNIQUE (edition_year, team_id)
);
CREATE INDEX IF NOT EXISTS slot_positions_slot_idx ON public.slot_positions (slot_id);
CREATE INDEX IF NOT EXISTS slot_positions_team_idx ON public.slot_positions (team_id);

CREATE OR REPLACE FUNCTION public.enforce_slot_position_rules()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_slot_cat smallint;
  v_slot_ed  smallint;
  v_slot_cap smallint;
  v_team_cat smallint;
  v_team_ed  smallint;
  v_cnt      integer;
BEGIN
  SELECT category_id, edition_year, capacity INTO v_slot_cat, v_slot_ed, v_slot_cap
    FROM public.slots WHERE id = NEW.slot_id FOR UPDATE;
  IF v_slot_cat IS NULL THEN
    RAISE EXCEPTION 'Slot not found';
  END IF;

  SELECT pi.category_id, t.edition_year INTO v_team_cat, v_team_ed
    FROM public.teams t
    JOIN public.project_ideas pi ON pi.id = t.project_id
    WHERE t.id = NEW.team_id;
  IF v_team_cat IS NULL THEN
    RAISE EXCEPTION 'Team not found';
  END IF;

  IF v_team_ed <> v_slot_ed OR NEW.edition_year <> v_slot_ed THEN
    RAISE EXCEPTION 'Team and slot must belong to the same TechManjari edition';
  END IF;

  IF v_team_cat <> v_slot_cat THEN
    RAISE EXCEPTION 'Category mismatch: a team can only be placed in a slot of its own category';
  END IF;

  SELECT count(*) INTO v_cnt FROM public.slot_positions WHERE slot_id = NEW.slot_id AND id <> NEW.id;
  IF v_cnt >= v_slot_cap THEN
    RAISE EXCEPTION 'Slot is already full (10/10)';
  END IF;

  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS slot_positions_rules ON public.slot_positions;
CREATE TRIGGER slot_positions_rules BEFORE INSERT OR UPDATE ON public.slot_positions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_slot_position_rules();

-- 20. daily_uploads (Day 1 to Day 4)
CREATE TABLE IF NOT EXISTS public.daily_uploads (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_year smallint NOT NULL DEFAULT 2027 REFERENCES public.editions (year) ON DELETE CASCADE,
  team_id      uuid NOT NULL REFERENCES public.teams (id) ON DELETE CASCADE,
  mentor_id    uuid REFERENCES public.mentor_profiles (id) ON DELETE SET NULL,
  day_number   smallint NOT NULL CHECK (day_number BETWEEN 1 AND 4),
  image_data   text NOT NULL,
  caption      text,
  uploaded_by  uuid REFERENCES public.users (id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS daily_uploads_edition_day_idx ON public.daily_uploads (edition_year, day_number, created_at DESC);
CREATE INDEX IF NOT EXISTS daily_uploads_team_day_idx ON public.daily_uploads (team_id, day_number);

-- 21. visitors
CREATE SEQUENCE IF NOT EXISTS public.visitor_code_seq START 1001;

CREATE TABLE IF NOT EXISTS public.visitors (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_year   smallint NOT NULL DEFAULT 2027 REFERENCES public.editions (year) ON DELETE CASCADE,
  visitor_code   text NOT NULL UNIQUE,
  visitor_type   text NOT NULL CHECK (visitor_type IN ('EXPERT', 'GENERAL')),
  expert_subtype text CHECK (expert_subtype IN ('TECHNICAL', 'SCHOOL') OR expert_subtype IS NULL),
  full_name      text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 120),
  organization   text,
  student_count  integer CHECK (student_count IS NULL OR student_count >= 1),
  email          text,
  mobile         text NOT NULL CHECK (mobile ~ '^\+?[0-9][0-9 -]{6,16}$'),
  checked_in_at  timestamptz,
  check_in_count integer NOT NULL DEFAULT 0,
  created_at     timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.visitors ADD COLUMN IF NOT EXISTS checked_in_at timestamptz;
ALTER TABLE public.visitors ADD COLUMN IF NOT EXISTS check_in_count integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS visitors_edition_type_idx ON public.visitors (edition_year, visitor_type, created_at DESC);
CREATE INDEX IF NOT EXISTS visitors_edition_created_idx ON public.visitors (edition_year, created_at DESC);

-- 22. judges
CREATE TABLE IF NOT EXISTS public.judges (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL UNIQUE REFERENCES public.users (id) ON DELETE CASCADE,
  edition_year smallint NOT NULL DEFAULT 2027 REFERENCES public.editions (year) ON DELETE CASCADE,
  full_name    text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 120),
  email        text NOT NULL,
  phone        text,
  organization text,
  designation  text,
  category_id  smallint NOT NULL REFERENCES public.project_categories (id),
  is_active    boolean NOT NULL DEFAULT true,
  created_by   uuid REFERENCES public.users (id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS judges_edition_cat_idx ON public.judges (edition_year, category_id);
DROP TRIGGER IF EXISTS judges_updated_at ON public.judges;
CREATE TRIGGER judges_updated_at BEFORE UPDATE ON public.judges
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 23. judge_allocations (whole slots or specific teams)
CREATE TABLE IF NOT EXISTS public.judge_allocations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_year    smallint NOT NULL REFERENCES public.editions (year) ON DELETE CASCADE,
  judge_id        uuid NOT NULL REFERENCES public.judges (id) ON DELETE CASCADE,
  allocation_type text NOT NULL CHECK (allocation_type IN ('SLOT', 'TEAM')),
  slot_id         uuid REFERENCES public.slots (id) ON DELETE CASCADE,
  team_id         uuid REFERENCES public.teams (id) ON DELETE CASCADE,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (allocation_type = 'SLOT' AND slot_id IS NOT NULL AND team_id IS NULL) OR
    (allocation_type = 'TEAM' AND team_id IS NOT NULL AND slot_id IS NULL)
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS judge_alloc_slot_key ON public.judge_allocations (judge_id, slot_id) WHERE slot_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS judge_alloc_team_key ON public.judge_allocations (judge_id, team_id) WHERE team_id IS NOT NULL;

-- 24. scores (5 criteria out of 10 each = 50 total)
CREATE TABLE IF NOT EXISTS public.scores (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_year        smallint NOT NULL REFERENCES public.editions (year) ON DELETE CASCADE,
  judge_id            uuid NOT NULL REFERENCES public.judges (id) ON DELETE CASCADE,
  team_id             uuid NOT NULL REFERENCES public.teams (id) ON DELETE CASCADE,
  looks_score         numeric(4,2) NOT NULL DEFAULT 0 CHECK (looks_score BETWEEN 0 AND 10),
  technical_score     numeric(4,2) NOT NULL DEFAULT 0 CHECK (technical_score BETWEEN 0 AND 10),
  communication_score numeric(4,2) NOT NULL DEFAULT 0 CHECK (communication_score BETWEEN 0 AND 10),
  innovation_score    numeric(4,2) NOT NULL DEFAULT 0 CHECK (innovation_score BETWEEN 0 AND 10),
  impact_score        numeric(4,2) NOT NULL DEFAULT 0 CHECK (impact_score BETWEEN 0 AND 10),
  total_score         numeric(5,2) GENERATED ALWAYS AS (looks_score + technical_score + communication_score + innovation_score + impact_score) STORED,
  remarks             text,
  status              text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'SUBMITTED')),
  is_locked           boolean NOT NULL DEFAULT false,
  submitted_at        timestamptz,
  unlocked_at         timestamptz,
  unlocked_by         uuid REFERENCES public.users (id) ON DELETE SET NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (judge_id, team_id)
);
CREATE INDEX IF NOT EXISTS scores_edition_team_idx ON public.scores (edition_year, team_id, status);
DROP TRIGGER IF EXISTS scores_updated_at ON public.scores;
CREATE TRIGGER scores_updated_at BEFORE UPDATE ON public.scores
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
