# INNOVATE HUB

**College Project Idea, Team Registration & Mentorship Management System**

Innovate Hub is a full-stack web platform for managing student project ideas, team registrations, mentor assignment, project reviews and final approvals in a college. It has four separate interfaces:

| Portal | Who | URL |
|---|---|---|
| Public Idea Discovery | Anyone, no login | `/`, `/ideas`, `/register` |
| TPO Admin Portal | Training & Placement Officer | `/tpo` (login `/tpo/login`) |
| Student Team Portal | Team leaders | `/team` (login `/team/login`) |
| Mentor Portal | Faculty mentors | `/mentor` (login `/mentor/login`) |

---

## 1. Features (Phase 1)

**TPO Admin**
- Dashboard with 8 analytics cards and 4 charts (projects by category, registration statistics, approval statistics, monthly registrations)
- Create, edit, publish, unpublish, feature and delete project ideas in exactly four categories: Startup, Research, Artificial Intelligence, Social Impact
- Review registered teams (search, filter, sort, paginate), view full team details, approve or reject with a reason
- Approve or reject additional-member requests (default limit: 5 members including the leader)
- Add, edit, deactivate and reactivate mentors; send or resend activation links
- Assign one mentor per approved team (or reassign). New mentors get a secure activation email.
- **Final Project Approval** queue: mentor-accepted projects appear automatically as *Pending TPO Approval*. The TPO can accept, reject or request modifications after viewing project details, mentor comments and the full review history.
- Email log (audit trail) and in-app notification centre

**Public portal**
- Landing page with the hero section, About, the four category cards, featured ideas, live statistics and a footer
- Idea listing with category filter, search, sorting and pagination; category pages; idea details page
- **Independent 5-step team registration**: select project → team details → leader → members (add, remove, validate enrollment number, duplicate checks, max 5) → review & submit
- Registration success page with a unique registration ID (`IH-2026-01001`)

**Team Portal** (team leaders)
- Dashboard: team, project, registration ID, registration status, mentor, approval status, next review, recent notifications, workflow tracker
- My Team (add/edit/remove members within the rules), My Project, Mentor Details, Project Updates, Review Schedule (list + calendar), Suggestions & Feedback, Additional Member Request, Notifications, Profile

**Mentor Portal**
- Dashboard: assigned teams, pending reviews, upcoming reviews, projects under review, accepted projects
- Assigned Projects and Assigned Teams (only their own teams), project details
- Give suggestions, schedule reviews (team gets a portal notification and an email), review history
- Review decisions: **Continue Review / Request Modifications / Accept Project**. Accepting sets *MENTOR APPROVED* and sends the project to the TPO. Mentor approval is never final approval.

**Cross-cutting:** secure login and logout, account activation by email link (no passwords are ever emailed), password reset, protected routes, toasts, loading skeletons, empty states, confirmation modals, responsive layouts and realtime notifications.

---

## 2. Technology

| Layer | Stack |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, shadcn-style UI (Radix primitives), Lucide icons, React Router, React Hook Form, Zod, Recharts, Sonner |
| Backend | Supabase: PostgreSQL 15, Auth, Row Level Security, Edge Functions (Deno), Realtime |
| Email | Resend (transactional emails + activation links), with Supabase Auth's mailer as a fallback |

---

## 3. Architecture and security model

```
Browser (anon key only)
  │  supabase-js
  ├── PostgREST  ── RLS-protected SELECTs
  │             └─ SECURITY DEFINER workflow functions (every function checks the caller's role)
  ├── Auth       ── sign-in, password reset, activation links
  └── Edge Functions (service role, server only)
        register-team        public: validates, creates team atomically, invites leader
        mentor-admin         TPO-only: assign mentor (+ invite), resend invite, (de)activate
        process-email-queue  delivers emails queued by database functions via Resend
```

- **Authorization lives in the database.** The frontend route guards are only for convenience. Every table has RLS. Clients have **no INSERT/UPDATE/DELETE** on workflow tables; state changes go through functions such as `tpo_final_decision()` or `mentor_submit_review()`, which verify the caller's role and the current workflow state.
- **Team-size limit** is enforced by a trigger that locks the team row, so it cannot be bypassed even by concurrent requests. The limit only grows when the TPO approves an additional-member request.
- **Duplicate prevention:** unique indexes on enrollment number and email (case-insensitive), so a student can belong to only one team. Team names are unique too.
- **Accounts:** public sign-up is disabled. Team leader accounts are created by `register-team`; mentor accounts are created when the TPO assigns them. Both receive a single-use link to set their own password. Deactivating a mentor also bans the auth user.
- **Secrets:** only `VITE_SUPABASE_URL` and the anon key reach the browser. The service-role key and Resend key live only in Edge Function secrets and local script env.
- **Email outbox:** database functions write emails to `email_logs` inside the same transaction as the action. `process-email-queue` claims them with `FOR UPDATE SKIP LOCKED` and sends them via Resend. Activation links are never stored.

### Database (16 tables)

`users`, `roles`, `student_profiles`, `mentor_profiles`, `project_ideas`, `project_categories`, `teams`, `team_members`, `additional_member_requests`, `mentor_assignments`, `project_suggestions`, `project_reviews`, `review_schedules`, `project_approvals`, `notifications`, `email_logs`, all with primary and foreign keys, unique constraints, indexes, timestamps and CHECK validation.

Migrations: `supabase/migrations/`
- `…001_schema.sql`: tables, constraints, triggers
- `…002_security.sql`: role helpers, grants, RLS policies
- `…003_workflows.sql`: workflow functions, notifications, email queue

### Status reference

| Field | Values |
|---|---|
| Idea | `DRAFT` → `PUBLISHED` |
| Registration | `PENDING` → `APPROVED` / `REJECTED` |
| Project | `NOT_STARTED` → `UNDER_REVIEW` ⇄ `MODIFICATIONS_REQUESTED` → `MENTOR_APPROVED` (*Pending TPO Approval*) → `FINAL_APPROVED` / `REJECTED` (TPO "request modifications" sends it back to `MODIFICATIONS_REQUESTED`) |

---

## 4. Project structure

```
innovate-hub/
├── public/                     logo.svg, favicon, SPA redirects
├── src/
│   ├── components/
│   │   ├── ui/                 button, input, dialog, tabs, table… (shadcn style)
│   │   ├── common/             StatCard, StatusBadge, IdeaCard, StudentFields, TeamWidgets, NotificationBell…
│   │   └── layout/             PublicLayout, PortalLayout (sidebar), RequireRole
│   ├── contexts/AuthContext.tsx
│   ├── hooks/                  useQuery, useTable (search/sort/paginate), useMyTeam
│   ├── lib/                    supabase client, constants, zod validation, queries
│   ├── pages/
│   │   ├── public/             Home, Explore, Idea details, Registration, Success
│   │   ├── auth/               Portal logins, activation / reset password
│   │   ├── tpo/                Dashboard, Ideas, Teams, Requests, Mentors, Assign, Final Approval, Email log
│   │   ├── team/               Dashboard, My Team, Project, Mentor, Updates, Schedule, Request
│   │   ├── mentor/             Dashboard, Projects, Teams, Suggestions, Schedule, History
│   │   └── shared/             Notifications, Profile, 404
│   ├── types/database.ts
│   └── App.tsx                 all routes
├── supabase/
│   ├── migrations/             schema + RLS + workflow functions
│   ├── functions/              register-team, mentor-admin, process-email-queue, _shared
│   ├── config.toml
│   ├── cron_email_queue.sql    optional scheduled email delivery
│   └── .env.example            edge function secrets
├── scripts/                    seed-demo.mjs, create-tpo.mjs
├── tests/db/                   migration + RLS + workflow test suite (plain PostgreSQL)
├── .env.example
└── vercel.json
```

---

## 5. Setup

### Prerequisites
- Node.js 18+ (20+ recommended)
- A Supabase project (free tier is fine): https://supabase.com
- Supabase CLI: `npm i -g supabase`
- A Resend account with a verified sending domain: https://resend.com (optional for local testing)

### Step 1: Install
```bash
npm install
cp .env.example .env
cp supabase/.env.example supabase/.env
```

### Step 2: Create the database
```bash
supabase login
supabase link --project-ref YOUR-PROJECT-REF
supabase db push            # applies the three migrations
```
If you don't use the CLI, paste the three files from `supabase/migrations/` into the **SQL Editor**, in order.

### Step 3: Configure Supabase Auth (Dashboard → Authentication)
1. **Sign In / Providers → Email:** keep Email enabled and **turn off “Allow new users to sign up”**. Accounts are created only by the app.
2. **URL Configuration:**
   - Site URL: `http://localhost:5173` (your production URL later)
   - Redirect URLs: `http://localhost:5173/activate`, `http://localhost:5173/reset-password` (plus the production equivalents)
3. **Emails → SMTP Settings (recommended):** use Resend SMTP so password-reset emails come from your domain: host `smtp.resend.com`, port `465`, user `resend`, password = your Resend API key.

### Step 4: Configure email (Resend)
1. In Resend, add and verify your domain, then create an API key.
2. Edit `supabase/.env`:
   ```
   RESEND_API_KEY=re_...
   EMAIL_FROM=Innovate Hub <noreply@your-domain.edu>
   SITE_URL=http://localhost:5173
   ```
Without `RESEND_API_KEY`, activation links are sent by Supabase Auth's built-in mailer (rate-limited, development only). Notification emails are then marked `SKIPPED` in the Email Log, but in-app notifications still work.

### Step 5: Deploy Edge Functions
```bash
supabase secrets set --env-file supabase/.env
supabase functions deploy register-team --no-verify-jwt
supabase functions deploy mentor-admin --no-verify-jwt
supabase functions deploy process-email-queue --no-verify-jwt
```
`--no-verify-jwt` is intentional. `register-team` is public by design, and `mentor-admin` verifies the caller's session and TPO role itself.

### Step 6: Frontend environment
Edit `.env` (Dashboard → Project Settings → API):
```
VITE_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
VITE_SUPABASE_ANON_KEY=<anon / publishable key>
VITE_COLLEGE_NAME=Your College Name
VITE_COLLEGE_ADDRESS=City, State
SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co   # scripts only
SUPABASE_SERVICE_ROLE_KEY=<service role key>          # scripts only – never VITE_
```

### Step 7: Create the first TPO account
```bash
# emails an invite link (the TPO sets their own password)
npm run create:tpo -- tpo@your-college.edu "Training & Placement Office"
# or, with a password you choose:
TPO_PASSWORD='Str0ngPass!' npm run create:tpo -- tpo@your-college.edu "TPO Office"
```

### Step 8: (Optional) Load demonstration data
```bash
npm run seed:demo
```
This creates 12 published ideas, 3 mentors and 4 teams at different workflow stages (pending, modifications requested, awaiting TPO approval, final approved). It prints the demo logins; all use `DEMO_PASSWORD` (default `ChangeMe@2026`). **Run it only on a demo or staging project.**

### Step 9: Run locally
```bash
npm run dev        # http://localhost:5173
```

### Optional: scheduled email delivery
Emails are delivered right after each action. To also retry failures every minute, enable `pg_cron` and `pg_net` and run `supabase/cron_email_queue.sql`.

---

## 6. Deployment

**Frontend (Vercel / Netlify / any static host)**
```bash
npm run build      # outputs dist/
```
- Vercel: import the repo, framework *Vite*, add the `VITE_*` env vars. `vercel.json` already rewrites all routes to `index.html`.
- Netlify: build `npm run build`, publish `dist`. `public/_redirects` handles SPA routing.

**After deploying:** update the Supabase Auth Site URL and Redirect URLs, set `SITE_URL` (and optionally `ALLOWED_ORIGIN`) in the function secrets, then run `supabase secrets set --env-file supabase/.env` again.

---

## 7. Testing

```bash
npm run typecheck   # TypeScript
npm run build       # production build
npm run test:db     # migrations + RLS + full workflow on a throwaway PostgreSQL 15+
```
`test:db` needs local PostgreSQL binaries (`initdb`, `pg_ctl`, `psql`). It loads a small Supabase stub (roles + `auth.uid()`), applies the migrations, and runs 66 assertions covering:
- anon access limits (only published ideas, no team or student data, no admin functions)
- registration rules (max 5, duplicate enrollment and email, unpublished ideas, one team per student)
- leader, mentor and TPO isolation (each role sees only its own data; cross-role actions are rejected)
- additional-member approval raising the limit and the limit still being enforced
- the full workflow: assignment → suggestion → schedule → modifications → acceptance → final queue → TPO approval
- notifications and email queueing, mentor deactivation removing access, and the email outbox claim

### Manual end-to-end checklist
1. As TPO, create and publish an idea and confirm it appears on `/ideas`.
2. Register a team from the idea page and check the leader's inbox for the activation link.
3. Activate the account and sign in at `/team/login`.
4. As TPO, approve the registration, add a mentor and assign them (mentor receives an activation email).
5. As mentor, add a suggestion, schedule a review, request modifications, then accept.
6. As TPO, open **Final Approval** and accept. Leader and mentor are notified.

---

## 8. Troubleshooting

| Symptom | Fix |
|---|---|
| “Supabase is not configured” on login | Set `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` and restart `npm run dev` |
| Activation link says invalid or expired | Links are single-use. Use *Forgot password*, or *Resend activation link* in Mentor Management. Check the Redirect URLs. |
| “Account is not registered on Innovate Hub” | The auth user has no `public.users` row. Use `npm run create:tpo` for admins. |
| Emails show `SKIPPED` in Email Log | `RESEND_API_KEY` is not set in function secrets |
| Emails `FAILED` | The `EMAIL_FROM` domain is not verified in Resend |
| Cannot delete an idea | Teams are registered for it. Unpublish it instead. |

---

## 9. Future phases
The schema and functions are designed to extend to file attachments (Supabase Storage with RLS), multiple TPO admins per department, evaluation rubrics and marks, and certificates.
