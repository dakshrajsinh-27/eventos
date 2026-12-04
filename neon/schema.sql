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
  name        text NOT NULL UNIQUE CHECK (name IN ('tpo', 'team_leader', 'mentor')),
  description text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.roles (id, name, description) VALUES
  (1, 'tpo',         'Training & Placement Officer – platform administrator'),
  (2, 'team_leader', 'Student team leader – manages a registered team'),
  (3, 'mentor',      'Faculty mentor – reviews assigned projects')
ON CONFLICT (id) DO NOTHING;

-- 2. users
CREATE TABLE IF NOT EXISTS public.users (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email            text NOT NULL,
  password_hash    text NOT NULL,
  full_name        text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 120),
  role_id          smallint NOT NULL REFERENCES public.roles (id),
  phone            text,
  is_active        boolean NOT NULL DEFAULT true,
  activated_at     timestamptz,
  reset_token      text,
  reset_expires_at timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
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
