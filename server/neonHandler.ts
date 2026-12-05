/* eslint-disable @typescript-eslint/no-explicit-any */
import crypto from "node:crypto";
import pg from "pg";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import {
  createCloudinarySignedParams,
  createR2PresignedPut,
  getCloudinaryConfig,
  getR2Config,
  uploadDataUrlToCloudinary,
  uploadDataUrlToR2,
} from "./r2Storage.js";

type RoleName = "tpo" | "team_leader" | "mentor" | "judge";
const ROLE_BY_ID: Record<number, RoleName> = { 1: "tpo", 2: "team_leader", 3: "mentor", 4: "judge" };

const CATEGORIES = [
  { id: 1, slug: "startup", name: "Startup", prefix: "ST" },
  { id: 2, slug: "research", name: "Research", prefix: "RS" },
  { id: 3, slug: "ai", name: "Artificial Intelligence", prefix: "AI" },
  { id: 4, slug: "social-impact", name: "Social Impact", prefix: "SI" },
];

const DEFAULT_EDITION = 2027;
function parseEdition(v: unknown): 2026 | 2027 | 2028 {
  const n = Number(v);
  return n === 2026 || n === 2027 || n === 2028 ? n : DEFAULT_EDITION;
}

function generateTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let code = "";
  const bytes = crypto.randomBytes(8);
  for (let i = 0; i < 8; i++) code += chars[bytes[i] % chars.length];
  return `TM-${code}!9`;
}

let pool: pg.Pool | null = null;
let poolUrl = "";

function getPool(): pg.Pool {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL is not configured");
  if (!pool || poolUrl !== url) {
    poolUrl = url;
    pool = new pg.Pool({
      connectionString: url,
      max: 10,
      ssl: url.includes("localhost") || url.includes("127.0.0.1") ? undefined : { rejectUnauthorized: false },
    });
  }
  return pool;
}

function jwtSecret(): string {
  return process.env.JWT_SECRET?.trim() || "innovate-hub-dev-jwt-secret-change-in-prod";
}

function getSmtpConfig() {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || 465);
  const replyTo = process.env.EMAIL_REPLY_TO?.trim() || user;
  const from = process.env.EMAIL_FROM?.trim() || (user ? `TechManjari 2027 <${user}>` : "TechManjari 2027 <noreply@innovatehub.edu>");
  return { configured: Boolean(user && pass), user, pass, host, port, from, replyTo };
}

function signToken(user: { id: string; email: string; role: RoleName }): string {
  return jwt.sign({ sub: user.id, email: user.email, role: user.role }, jwtSecret(), { expiresIn: "7d" });
}

interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role_id: 1 | 2 | 3 | 4;
  role: RoleName;
  is_active: boolean;
  must_change_password: boolean;
  activated_at: string | null;
  created_at: string;
}

async function resolveCaller(headers: Record<string, string | string[] | undefined>): Promise<AuthUser | null> {
  const raw = headers.authorization ?? headers.Authorization;
  const header = Array.isArray(raw) ? raw[0] : raw;
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, jwtSecret()) as { sub?: string };
    if (!decoded.sub) return null;
    const res = await getPool().query(
      `SELECT u.id, u.email, u.full_name, u.phone, u.role_id, u.is_active, u.must_change_password, u.activated_at, u.created_at, r.name AS role
       FROM public.users u
       JOIN public.roles r ON r.id = u.role_id
       WHERE u.id = $1`,
      [decoded.sub],
    );
    return (res.rows[0] as AuthUser | undefined) ?? null;
  } catch {
    return null;
  }
}

const EMAIL_TEMPLATE_BADGE: Record<string, string> = {
  account_invite: "ACCOUNT SETUP",
  judge_credentials: "JUDGE INVITE",
  mentor_assigned_mentor: "MENTOR PORTAL",
  registration_decision: "REGISTRATION",
  member_request_decision: "TEAM UPDATE",
  final_decision: "FINAL APPROVAL",
  suggestion_added: "MENTOR NOTE",
  review_scheduled: "REVIEW SCHEDULE",
  mentor_review: "PROJECT REVIEW",
  visitor_pass: "VISITOR e-ID",
  password_reset: "PASSWORD RESET",
};

function renderEmailHtml(subject: string, lines: string[], cta?: { label: string; url: string }, template = "") {
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
  const college = process.env.VITE_COLLEGE_NAME?.trim() || "Gyanmanjari Innovative University";
  const tagLabel = EMAIL_TEMPLATE_BADGE[template] ?? "EVENT PORTAL";

  const detailRows: string[] = [];
  const bodyParas: string[] = [];
  for (const line of lines) {
    const kv = line.match(/^([A-Za-z0-9 /()-]{2,28}):\s+(.+)$/);
    if (kv && !/^https?:\/\//i.test(kv[1])) {
      detailRows.push(
        `<tr><td style="padding:8px 12px;font-size:12px;font-weight:700;color:#64748B;text-transform:uppercase;letter-spacing:0.4px;border-bottom:1px solid #E9E8EF;width:38%">${esc(kv[1])}</td><td style="padding:8px 12px;font-size:14px;font-weight:700;color:#172B65;border-bottom:1px solid #E9E8EF;word-break:break-word">${esc(kv[2])}</td></tr>`,
      );
    } else {
      bodyParas.push(`<p style="margin:0 0 12px;font-size:15px;line-height:1.65;color:#172B65">${esc(line)}</p>`);
    }
  }

  const detailTable = detailRows.length
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:14px 0 18px;background:#F8F7F5;border:1px solid #E9E8EF;border-radius:10px;border-collapse:separate;overflow:hidden">${detailRows.join("")}</table>`
    : "";

  const button = cta
    ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:22px 0 14px"><tr><td style="border-radius:10px;background:#F47735"><a href="${esc(cta.url)}" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px">${esc(cta.label)} &rarr;</a></td></tr></table><p style="margin:0;font-size:12px;color:#64748B;word-break:break-all">Direct link: <a href="${esc(cta.url)}" style="color:#172B65;text-decoration:underline">${esc(cta.url)}</a></p>`
    : "";

  const html = `<!doctype html>
<html>
<body style="margin:0;padding:0;background:#F8F7F5;font-family:'Plus Jakarta Sans',Segoe UI,Arial,sans-serif;color:#172B65">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F8F7F5;padding:28px 12px">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background:#FFFFFF;border:1px solid #E9E8EF;border-radius:18px;overflow:hidden">
          <tr>
            <td style="height:5px;background:#F47735;font-size:0;line-height:0">&nbsp;</td>
          </tr>
          <tr>
            <td style="background:#101D46;padding:22px 26px">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td valign="middle">
                    <span style="font-size:22px;font-weight:800;letter-spacing:-0.4px;color:#FFFFFF;vertical-align:middle">TECHMANJARI</span>
                    <span style="display:inline-block;margin-left:8px;padding:3px 11px;background:#F47735;color:#FFFFFF;border-radius:999px;font-family:monospace;font-size:13px;font-weight:800;vertical-align:middle">2027</span>
                    <div style="margin-top:6px;font-size:12px;font-weight:500;color:#F5D9CC">${esc(college)} &middot; Annual Science &amp; Tech Fest</div>
                  </td>
                  <td align="right" valign="top">
                    <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:#172B65;border:1px solid rgba(255,179,107,0.45);color:#FFB36B;font-size:10px;font-weight:700;letter-spacing:0.6px">${esc(tagLabel)}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background:#F5D9CC;padding:14px 26px;border-bottom:1px solid #E9E8EF">
              <h2 style="margin:0;font-size:18px;font-weight:800;line-height:1.35;color:#172B65">${esc(subject)}</h2>
            </td>
          </tr>
          <tr>
            <td style="padding:26px">
              ${bodyParas.join("")}
              ${detailTable}
              ${button}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 26px;background:#E9E8EF;font-size:12px;line-height:1.5;color:#172B65">
              <strong>TechManjari 2027</strong> &middot; ${esc(college)}<br />
              <span style="color:#64748B">Need help? Simply reply directly to this email.</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = `TECHMANJARI 2027 (${college})\n${subject}\n\n${lines.join("\n")}${cta ? `\n\n${cta.label}: ${cta.url}` : ""}\n\n-- TechManjari 2027 · ${college}`;
  return { html, text };
}

async function sendSmtpMail(
  smtp: ReturnType<typeof getSmtpConfig>,
  to: string,
  subject: string,
  html: string,
  text: string,
) {
  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    auth: { user: smtp.user, pass: smtp.pass },
  });
  return transporter.sendMail({
    from: smtp.from,
    ...(smtp.replyTo ? { replyTo: smtp.replyTo } : {}),
    to,
    subject,
    html,
    text,
  });
}

async function deliverEmail(
  to: string,
  subject: string,
  template: string,
  lines: string[],
  cta?: { label: string; url: string },
  relatedTeamId?: string | null,
): Promise<{ sent: boolean; skipped?: boolean; error?: string }> {
  const db = getPool();
  const smtp = getSmtpConfig();
  const { html, text } = renderEmailHtml(subject, lines, cta, template);

  const logRes = await db.query(
    `INSERT INTO public.email_logs (to_email, subject, template, payload, status, attempts, related_team_id)
     VALUES ($1, $2, $3, $4, 'QUEUED', 1, $5) RETURNING id`,
    [to.toLowerCase(), subject, template, JSON.stringify({ lines, cta }), relatedTeamId ?? null],
  );
  const logId = logRes.rows[0].id as string;

  if (!smtp.configured) {
    const reason = "SMTP_USER / SMTP_PASS not configured in .env";
    await db.query(`UPDATE public.email_logs SET status = 'SKIPPED', error = $2 WHERE id = $1`, [logId, reason]);
    return { sent: false, skipped: true, error: reason };
  }

  try {
    const info = await sendSmtpMail(smtp, to, subject, html, text);
    await db.query(
      `UPDATE public.email_logs SET status = 'SENT', provider_id = $2, sent_at = now(), error = NULL WHERE id = $1`,
      [logId, info.messageId ?? null],
    );
    return { sent: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await db.query(`UPDATE public.email_logs SET status = 'FAILED', error = $2 WHERE id = $1`, [logId, msg.slice(0, 500)]);
    return { sent: false, error: msg };
  }
}

async function notifyUser(userId: string | null | undefined, title: string, message: string, type = "info", link: string | null = null) {
  if (!userId) return;
  await getPool().query(
    `INSERT INTO public.notifications (user_id, title, message, type, link) VALUES ($1, $2, $3, $4, $5)`,
    [userId, title, message, type, link],
  );
}

async function notifyTpos(title: string, message: string, type = "info", link: string | null = null) {
  await getPool().query(
    `INSERT INTO public.notifications (user_id, title, message, type, link)
     SELECT id, $1, $2, $3, $4 FROM public.users WHERE role_id = 1 AND is_active = true`,
    [title, message, type, link],
  );
}

function siteUrl(origin: string): string {
  const envUrl = process.env.SITE_URL?.trim();
  const cleanOrigin = origin?.trim();
  if (envUrl && (!envUrl.includes("localhost") || !cleanOrigin || cleanOrigin.includes("localhost"))) {
    return envUrl.replace(/\/$/, "");
  }
  return (cleanOrigin || envUrl || "http://localhost:5173").replace(/\/$/, "");
}

async function mentorTeamIds(userId: string): Promise<string[]> {
  const r = await getPool().query(
    `SELECT ma.team_id FROM public.mentor_assignments ma
     JOIN public.mentor_profiles mp ON mp.id = ma.mentor_id
     WHERE mp.user_id = $1 AND mp.is_active = true AND ma.status = 'ACTIVE'`,
    [userId],
  );
  return r.rows.map((x) => x.team_id as string);
}

async function judgeContext(userId: string): Promise<{ judge: any | null; teamIds: string[] }> {
  const db = getPool();
  const jr = await db.query(`SELECT * FROM public.judges WHERE user_id = $1 AND is_active = true`, [userId]);
  const judge = jr.rows[0] ?? null;
  if (!judge) return { judge: null, teamIds: [] };
  const tr = await db.query(
    `SELECT DISTINCT t_id FROM (
       SELECT ja.team_id AS t_id
       FROM public.judge_allocations ja
       WHERE ja.judge_id = $1 AND ja.allocation_type = 'TEAM' AND ja.team_id IS NOT NULL
       UNION
       SELECT sp.team_id AS t_id
       FROM public.judge_allocations ja
       JOIN public.slot_positions sp ON sp.slot_id = ja.slot_id
       WHERE ja.judge_id = $1 AND ja.allocation_type = 'SLOT' AND ja.slot_id IS NOT NULL
     ) sub`,
    [judge.id],
  );
  return { judge, teamIds: tr.rows.map((x) => x.t_id as string) };
}

function fmtLoc(code: string, pos: number) {
  return `${code}/${String(pos).padStart(2, "0")}`;
}

async function hydrateTeams(rows: any[]): Promise<any[]> {
  if (rows.length === 0) return [];
  const db = getPool();
  const teamIds = rows.map((t) => t.id);
  const projectIds = [...new Set(rows.map((t) => t.project_id))];

  const [projRes, memRes, assignRes, posRes] = await Promise.all([
    db.query(`SELECT * FROM public.project_ideas WHERE id = ANY($1::uuid[])`, [projectIds]),
    db.query(
      `SELECT tm.*, row_to_json(sp.*) AS student
       FROM public.team_members tm
       JOIN public.student_profiles sp ON sp.id = tm.student_id
       WHERE tm.team_id = ANY($1::uuid[])
       ORDER BY tm.is_leader DESC, tm.joined_at ASC`,
      [teamIds],
    ),
    db.query(
      `SELECT ma.*, row_to_json(mp.*) AS mentor
       FROM public.mentor_assignments ma
       JOIN public.mentor_profiles mp ON mp.id = ma.mentor_id
       WHERE ma.team_id = ANY($1::uuid[])`,
      [teamIds],
    ),
    db.query(
      `SELECT sp.*, s.code AS slot_code, s.category_id AS slot_category_id
       FROM public.slot_positions sp
       JOIN public.slots s ON s.id = sp.slot_id
       WHERE sp.team_id = ANY($1::uuid[])`,
      [teamIds],
    ),
  ]);

  const projMap = new Map(projRes.rows.map((p) => [p.id, p]));
  const memMap = new Map<string, any[]>();
  memRes.rows.forEach((m) => {
    const arr = memMap.get(m.team_id) ?? [];
    arr.push(m);
    memMap.set(m.team_id, arr);
  });
  const assignMap = new Map<string, any[]>();
  assignRes.rows.forEach((a) => {
    const arr = assignMap.get(a.team_id) ?? [];
    arr.push(a);
    assignMap.set(a.team_id, arr);
  });
  const posMap = new Map<string, any>();
  posRes.rows.forEach((p) => {
    posMap.set(p.team_id, {
      ...p,
      location_code: fmtLoc(p.slot_code, p.position_number),
    });
  });

  return rows.map((t) => ({
    ...t,
    project: projMap.get(t.project_id),
    members: memMap.get(t.id) ?? [],
    assignments: assignMap.get(t.id) ?? [],
    slot_position: posMap.get(t.id) ?? null,
  }));
}

const ALLOWED_TABLES = new Set([
  "users",
  "project_ideas",
  "teams",
  "mentor_profiles",
  "mentor_assignments",
  "additional_member_requests",
  "project_suggestions",
  "project_reviews",
  "review_schedules",
  "project_approvals",
  "notifications",
  "email_logs",
  "editions",
  "slots",
  "slot_positions",
  "daily_uploads",
  "visitors",
  "judges",
  "judge_allocations",
  "scores",
]);

const SAFE_COL = /^[a-z_][a-z0-9_]*$/;

async function handleQuery(caller: AuthUser | null, body: any) {
  const db = getPool();
  const table = String(body.table ?? "");
  const op = String(body.op ?? "select");
  if (!ALLOWED_TABLES.has(table)) return { status: 400, body: { data: null, error: { message: `Invalid table ${table}` } } };

  const filters: { col: string; type: "eq" | "neq" | "gte"; val: any }[] = Array.isArray(body.filters) ? body.filters : [];
  const orders: { col: string; ascending: boolean }[] = Array.isArray(body.orders) ? body.orders : [];
  const selectSpec = String(body.select ?? "*");
  const selectOpts = (body.selectOpts ?? {}) as { count?: string; head?: boolean };
  const singleMode = String(body.singleMode ?? "none");
  const limitVal = typeof body.limit === "number" ? Math.min(Math.max(body.limit, 1), 1000) : null;
  const role = caller?.role ?? null;

  const whereParts: string[] = [];
  const params: any[] = [];
  const pushParam = (v: any) => {
    params.push(v);
    return `$${params.length}`;
  };

  for (const f of filters) {
    if (!SAFE_COL.test(f.col)) return { status: 400, body: { data: null, error: { message: `Invalid column ${f.col}` } } };
    const p = pushParam(f.val);
    if (f.type === "eq") whereParts.push(`t.${f.col} = ${p}`);
    else if (f.type === "neq") whereParts.push(`t.${f.col} <> ${p}`);
    else if (f.type === "gte") whereParts.push(`t.${f.col} >= ${p}`);
  }

  // Enforce role-scoped access
  if (op === "select") {
    if (table === "users") {
      if (!caller) return { status: 200, body: { data: singleMode === "maybeSingle" ? null : [], error: null } };
      if (role !== "tpo") whereParts.push(`t.id = ${pushParam(caller.id)}`);
    } else if (table === "project_ideas") {
      if (role !== "tpo") whereParts.push(`t.status = 'PUBLISHED'`);
    } else if (table === "teams") {
      if (!caller) return { status: 200, body: { data: singleMode === "maybeSingle" ? null : [], error: null } };
      if (role === "team_leader") whereParts.push(`t.leader_user_id = ${pushParam(caller.id)}`);
      else if (role === "mentor") {
        const ids = await mentorTeamIds(caller.id);
        whereParts.push(`t.id = ANY(${pushParam(ids)}::uuid[])`);
      } else if (role === "judge") {
        const j = await judgeContext(caller.id);
        whereParts.push(`t.id = ANY(${pushParam(j.teamIds)}::uuid[])`);
      }
    } else if (table === "mentor_profiles" || table === "mentor_assignments" || table === "email_logs" || table === "visitors") {
      if (role !== "tpo") return { status: 200, body: { data: singleMode === "maybeSingle" ? null : [], error: null } };
    } else if (table === "judges" || table === "judge_allocations" || table === "scores") {
      if (!caller) return { status: 200, body: { data: [], error: null } };
      if (role === "judge") {
        const j = await judgeContext(caller.id);
        if (!j.judge) return { status: 200, body: { data: [], error: null } };
        if (table === "judges") whereParts.push(`t.id = ${pushParam(j.judge.id)}`);
        else whereParts.push(`t.judge_id = ${pushParam(j.judge.id)}`);
      } else if (role !== "tpo") {
        return { status: 200, body: { data: [], error: null } };
      }
    } else if (table === "daily_uploads") {
      if (!caller) return { status: 200, body: { data: [], error: null } };
      if (role === "team_leader") {
        whereParts.push(`t.team_id IN (SELECT id FROM public.teams WHERE leader_user_id = ${pushParam(caller.id)})`);
      } else if (role === "mentor") {
        const ids = await mentorTeamIds(caller.id);
        whereParts.push(`t.team_id = ANY(${pushParam(ids)}::uuid[])`);
      } else if (role === "judge") {
        const j = await judgeContext(caller.id);
        whereParts.push(`t.team_id = ANY(${pushParam(j.teamIds)}::uuid[])`);
      }
    } else if (table === "notifications") {
      if (!caller) return { status: 200, body: { data: [], count: 0, error: null } };
      whereParts.push(`t.user_id = ${pushParam(caller.id)}`);
    } else if (table === "additional_member_requests") {
      if (!caller) return { status: 200, body: { data: [], error: null } };
      if (role === "team_leader") {
        whereParts.push(`t.team_id IN (SELECT id FROM public.teams WHERE leader_user_id = ${pushParam(caller.id)})`);
      } else if (role !== "tpo") {
        return { status: 200, body: { data: [], error: null } };
      }
    } else if (["project_suggestions", "project_reviews", "review_schedules", "project_approvals"].includes(table)) {
      if (!caller) return { status: 200, body: { data: [], error: null } };
      if (role === "team_leader") {
        whereParts.push(`t.team_id IN (SELECT id FROM public.teams WHERE leader_user_id = ${pushParam(caller.id)})`);
      } else if (role === "mentor") {
        const ids = await mentorTeamIds(caller.id);
        whereParts.push(`t.team_id = ANY(${pushParam(ids)}::uuid[])`);
      }
    }

    const whereSql = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";
    if (selectOpts.head) {
      const cnt = await db.query(`SELECT count(*)::int AS c FROM public.${table} t ${whereSql}`, params);
      return { status: 200, body: { data: null, count: cnt.rows[0].c, error: null } };
    }

    const orderParts = orders
      .filter((o) => SAFE_COL.test(o.col))
      .map((o) => `t.${o.col} ${o.ascending ? "ASC" : "DESC"}`);
    const orderSql = orderParts.length ? `ORDER BY ${orderParts.join(", ")}` : "";
    const limitSql = limitVal ? `LIMIT ${limitVal}` : "";

    let selectExpr = "t.*";
    let joinSql = "";
    if (table === "users" && selectSpec.includes("roles(")) {
      selectExpr = "t.id, t.email, t.full_name, t.phone, t.is_active, t.must_change_password, t.activated_at, t.created_at, json_build_object('name', r.name) AS roles";
      joinSql = "JOIN public.roles r ON r.id = t.role_id";
    } else if (table === "project_ideas" && selectSpec.includes("creator:")) {
      selectExpr = "t.*, CASE WHEN u.id IS NOT NULL THEN json_build_object('full_name', u.full_name) ELSE NULL END AS creator";
      joinSql = "LEFT JOIN public.users u ON u.id = t.created_by";
    } else if (table === "project_suggestions") {
      selectExpr = "t.*, json_build_object('full_name', mp.full_name) AS mentor, json_build_object('name', tm.name) AS team";
      joinSql = "LEFT JOIN public.mentor_profiles mp ON mp.id = t.mentor_id LEFT JOIN public.teams tm ON tm.id = t.team_id";
    } else if (table === "project_reviews") {
      selectExpr = "t.*, json_build_object('full_name', mp.full_name) AS mentor, json_build_object('name', tm.name, 'project', json_build_object('title', pi.title)) AS team";
      joinSql = "LEFT JOIN public.mentor_profiles mp ON mp.id = t.mentor_id LEFT JOIN public.teams tm ON tm.id = t.team_id LEFT JOIN public.project_ideas pi ON pi.id = tm.project_id";
    } else if (table === "review_schedules") {
      selectExpr = "t.*, json_build_object('name', tm.name, 'registration_id', tm.registration_id) AS team";
      joinSql = "LEFT JOIN public.teams tm ON tm.id = t.team_id";
    } else if (table === "additional_member_requests") {
      selectExpr = "t.*, json_build_object('id', tm.id, 'name', tm.name, 'registration_id', tm.registration_id, 'max_members', tm.max_members) AS team";
      joinSql = "LEFT JOIN public.teams tm ON tm.id = t.team_id";
    }

    const res = await db.query(`SELECT ${selectExpr} FROM public.${table} t ${joinSql} ${whereSql} ${orderSql} ${limitSql}`, params);
    let rows = res.rows;
    if (table === "teams") rows = await hydrateTeams(rows);
    if (singleMode === "maybeSingle") {
      return { status: 200, body: { data: rows[0] ?? null, error: null } };
    }
    return { status: 200, body: { data: rows, count: selectOpts.count === "exact" ? rows.length : undefined, error: null } };
  }

  if (op === "insert") {
    if (table === "project_ideas") {
      if (role !== "tpo") return { status: 403, body: { data: null, error: { message: "Only the TPO can create ideas" } } };
      const p = body.payload;
      const r = await db.query(
        `INSERT INTO public.project_ideas (title, category_id, abstract, uniqueness, status, is_featured, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [String(p.title ?? "").trim(), Number(p.category_id), String(p.abstract ?? "").trim(), String(p.uniqueness ?? "").trim(), p.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT", Boolean(p.is_featured), caller!.id],
      );
      return { status: 200, body: { data: r.rows[0], error: null } };
    }
    if (table === "mentor_profiles") {
      if (role !== "tpo") return { status: 403, body: { data: null, error: { message: "Only the TPO can add mentors" } } };
      const p = body.payload;
      try {
        const r = await db.query(
          `INSERT INTO public.mentor_profiles (full_name, official_email, employee_id, department, designation, contact_number, specialization, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
          [String(p.full_name).trim(), String(p.official_email).trim().toLowerCase(), String(p.employee_id).trim(), String(p.department).trim(), String(p.designation).trim(), String(p.contact_number).trim(), String(p.specialization).trim(), caller!.id],
        );
        return { status: 200, body: { data: r.rows[0], error: null } };
      } catch (e: any) {
        return { status: 200, body: { data: null, error: { code: e.code, message: e.message } } };
      }
    }
  }

  if (op === "update") {
    const p = body.payload ?? {};
    const whereSql = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";
    if (table === "notifications") {
      if (!caller) return { status: 401, body: { data: null, error: { message: "Not authenticated" } } };
      const userParam = pushParam(caller.id);
      const isReadParam = pushParam(Boolean(p.is_read));
      const fullWhere = whereSql ? `${whereSql} AND t.user_id = ${userParam}` : `WHERE t.user_id = ${userParam}`;
      const r = await db.query(`UPDATE public.notifications t SET is_read = ${isReadParam} ${fullWhere} RETURNING *`, params);
      return { status: 200, body: { data: r.rows, error: null } };
    }
    if (table === "project_ideas") {
      if (role !== "tpo") return { status: 403, body: { data: null, error: { message: "Only the TPO can update ideas" } } };
      const allowed = ["title", "category_id", "abstract", "uniqueness", "status", "is_featured"];
      const sets: string[] = [];
      for (const k of allowed) {
        if (k in p) sets.push(`${k} = ${pushParam(p[k])}`);
      }
      if (!sets.length) return { status: 200, body: { data: [], error: null } };
      const r = await db.query(`UPDATE public.project_ideas t SET ${sets.join(", ")} ${whereSql} RETURNING *`, params);
      return { status: 200, body: { data: r.rows, error: null } };
    }
    if (table === "mentor_profiles") {
      if (role !== "tpo") return { status: 403, body: { data: null, error: { message: "Only the TPO can update mentors" } } };
      const allowed = ["full_name", "employee_id", "department", "designation", "contact_number", "specialization"];
      const sets: string[] = [];
      for (const k of allowed) {
        if (k in p) sets.push(`${k} = ${pushParam(p[k])}`);
      }
      try {
        const r = await db.query(`UPDATE public.mentor_profiles t SET ${sets.join(", ")} ${whereSql} RETURNING *`, params);
        return { status: 200, body: { data: r.rows, error: null } };
      } catch (e: any) {
        return { status: 200, body: { data: null, error: { code: e.code, message: e.message } } };
      }
    }
  }

  if (op === "delete" && table === "project_ideas") {
    if (role !== "tpo") return { status: 403, body: { data: null, error: { message: "Only the TPO can delete ideas" } } };
    const whereSql = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";
    try {
      const r = await db.query(`DELETE FROM public.project_ideas t ${whereSql} RETURNING *`, params);
      return { status: 200, body: { data: r.rows, error: null } };
    } catch (e: any) {
      return { status: 200, body: { data: null, error: { code: e.code, message: e.message } } };
    }
  }

  return { status: 400, body: { data: null, error: { message: `Unsupported ${op} on ${table}` } } };
}

async function handleRpc(caller: AuthUser | null, fn: string, args: Record<string, any>, origin: string) {
  const db = getPool();
  const role = caller?.role ?? null;
  const appUrl = siteUrl(origin);

  switch (fn) {
    case "get_public_stats": {
      const ed = parseEdition(args.p_edition);
      const [ideas, teams, students, mentors, approved, byCat, regIdeas] = await Promise.all([
        db.query(`SELECT count(*)::int AS c FROM public.project_ideas WHERE status = 'PUBLISHED'`),
        db.query(`SELECT count(*)::int AS c FROM public.teams`),
        db.query(`SELECT count(*)::int AS c FROM public.student_profiles`),
        db.query(`SELECT count(*)::int AS c FROM public.mentor_profiles WHERE is_active = true`),
        db.query(`SELECT count(*)::int AS c FROM public.teams WHERE project_status = 'FINAL_APPROVED'`),
        db.query(`SELECT pc.slug, count(pi.id)::int AS count FROM public.project_categories pc LEFT JOIN public.project_ideas pi ON pi.category_id = pc.id AND pi.status = 'PUBLISHED' GROUP BY pc.id, pc.slug ORDER BY pc.sort_order`),
        db.query(`SELECT DISTINCT project_id FROM public.teams WHERE edition_year = $1 AND registration_status <> 'REJECTED'`, [ed]),
      ]);
      return {
        ideas: ideas.rows[0].c,
        teams: teams.rows[0].c,
        students: students.rows[0].c,
        mentors: mentors.rows[0].c,
        approved: approved.rows[0].c,
        by_category: byCat.rows,
        registered_idea_ids: regIdeas.rows.map((r: { project_id: string }) => r.project_id),
      };
    }

    case "get_registered_idea_ids": {
      const ed = parseEdition(args.p_edition);
      const r = await db.query(
        `SELECT DISTINCT project_id FROM public.teams WHERE edition_year = $1 AND registration_status <> 'REJECTED'`,
        [ed],
      );
      return r.rows.map((row: { project_id: string }) => row.project_id);
    }

    case "check_enrollment_available": {
      const r = await db.query(`SELECT 1 FROM public.student_profiles WHERE upper(enrollment_number) = upper($1)`, [String(args.p_enrollment ?? "").trim()]);
      return r.rowCount === 0;
    }

    case "check_team_name_available": {
      const r = await db.query(`SELECT 1 FROM public.teams WHERE lower(name) = lower($1)`, [String(args.p_name ?? "").trim()]);
      return r.rowCount === 0;
    }

    case "mark_account_activated": {
      if (!caller) throw new Error("Not authenticated");
      await db.query(`UPDATE public.users SET activated_at = COALESCE(activated_at, now()), must_change_password = false WHERE id = $1`, [caller.id]);
      if (caller.role === "mentor") {
        await db.query(`UPDATE public.mentor_profiles SET account_status = 'ACTIVE' WHERE user_id = $1`, [caller.id]);
      }
      return null;
    }

    case "update_my_profile": {
      if (!caller) throw new Error("Not authenticated");
      await db.query(`UPDATE public.users SET full_name = $2, phone = $3 WHERE id = $1`, [caller.id, String(args.p_full_name ?? caller.full_name).trim(), args.p_phone ? String(args.p_phone).trim() : null]);
      return null;
    }

    case "mark_all_notifications_read": {
      if (!caller) throw new Error("Not authenticated");
      await db.query(`UPDATE public.notifications SET is_read = true WHERE user_id = $1 AND is_read = false`, [caller.id]);
      return null;
    }

    case "tpo_dashboard_stats": {
      if (role !== "tpo") throw new Error("Only the TPO can view dashboard stats");
      const ed = parseEdition(args.p_edition);
      const [counts, byCat, regStats, appStats, monthly] = await Promise.all([
        db.query(
          `SELECT
          (SELECT count(*)::int FROM public.project_ideas) AS total_ideas,
          (SELECT count(*)::int FROM public.project_ideas WHERE status = 'PUBLISHED') AS published_ideas,
          (SELECT count(*)::int FROM public.teams WHERE edition_year = $1) AS total_teams,
          (SELECT count(DISTINCT tm.student_id)::int FROM public.team_members tm JOIN public.teams t ON t.id = tm.team_id WHERE t.edition_year = $1) AS total_students,
          (SELECT count(DISTINCT ma.mentor_id)::int FROM public.mentor_assignments ma JOIN public.teams t ON t.id = ma.team_id WHERE ma.status = 'ACTIVE' AND t.edition_year = $1) AS assigned_mentors,
          (SELECT count(*)::int FROM public.mentor_profiles WHERE is_active = true) AS total_mentors,
          (SELECT count(*)::int FROM public.teams WHERE edition_year = $1 AND registration_status = 'PENDING') AS pending_registrations,
          (SELECT count(*)::int FROM public.additional_member_requests amr JOIN public.teams t ON t.id = amr.team_id WHERE amr.status = 'PENDING' AND t.edition_year = $1) AS pending_member_requests,
          (SELECT count(*)::int FROM public.teams WHERE edition_year = $1 AND registration_status = 'APPROVED' AND project_status IN ('NOT_STARTED','UNDER_REVIEW','MODIFICATIONS_REQUESTED')) AS pending_mentor_reviews,
          (SELECT count(*)::int FROM public.teams WHERE edition_year = $1 AND project_status = 'MENTOR_APPROVED') AS awaiting_final,
          (SELECT count(*)::int FROM public.teams WHERE edition_year = $1 AND project_status = 'FINAL_APPROVED') AS approved_projects,
          (SELECT count(*)::int FROM public.teams t WHERE t.edition_year = $1 AND t.registration_status = 'APPROVED' AND NOT EXISTS (SELECT 1 FROM public.mentor_assignments ma WHERE ma.team_id = t.id AND ma.status = 'ACTIVE')) AS unassigned_teams,
          (SELECT count(*)::int FROM public.slot_positions WHERE edition_year = $1) AS placed_teams,
          (SELECT count(*)::int FROM public.visitors WHERE edition_year = $1) AS total_visitor_passes,
          (SELECT coalesce(sum(CASE WHEN visitor_type = 'EXPERT' AND expert_subtype = 'SCHOOL' THEN coalesce(student_count, 0) ELSE 0 END), 0)::int FROM public.visitors WHERE edition_year = $1) AS school_students,
          (SELECT (count(*) + coalesce(sum(CASE WHEN visitor_type = 'EXPERT' AND expert_subtype = 'SCHOOL' THEN coalesce(student_count, 0) ELSE 0 END), 0))::int FROM public.visitors WHERE edition_year = $1) AS total_visitors,
          (SELECT count(*)::int FROM public.judges WHERE edition_year = $1 AND is_active = true) AS total_judges`,
          [ed],
        ),
        db.query(
          `SELECT pc.name, pc.slug,
          (SELECT count(*)::int FROM public.project_ideas pi WHERE pi.category_id = pc.id) AS ideas,
          (SELECT count(*)::int FROM public.teams t JOIN public.project_ideas pi ON pi.id = t.project_id WHERE pi.category_id = pc.id AND t.edition_year = $1) AS teams
          FROM public.project_categories pc ORDER BY pc.sort_order`,
          [ed],
        ),
        db.query(
          `SELECT s.status, count(t.id)::int AS count
          FROM (VALUES ('PENDING'), ('APPROVED'), ('REJECTED')) AS s(status)
          LEFT JOIN public.teams t ON t.registration_status = s.status AND t.edition_year = $1 GROUP BY s.status`,
          [ed],
        ),
        db.query(
          `SELECT s.status, count(t.id)::int AS count
          FROM (VALUES ('NOT_STARTED'), ('UNDER_REVIEW'), ('MODIFICATIONS_REQUESTED'), ('MENTOR_APPROVED'), ('FINAL_APPROVED'), ('REJECTED')) AS s(status)
          LEFT JOIN public.teams t ON t.project_status = s.status AND t.edition_year = $1 GROUP BY s.status`,
          [ed],
        ),
        db.query(
          `SELECT to_char(m, 'Mon') AS month, count(t.id)::int AS teams
          FROM generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') AS m
          LEFT JOIN public.teams t ON date_trunc('month', t.submitted_at) = m AND t.edition_year = $1
          GROUP BY m ORDER BY m`,
          [ed],
        ),
      ]);
      return {
        ...counts.rows[0],
        by_category: byCat.rows,
        registration_stats: regStats.rows,
        approval_stats: appStats.rows,
        monthly_registrations: monthly.rows,
      };
    }

    case "tpo_set_registration_status": {
      if (role !== "tpo") throw new Error("Only the TPO can review registrations");
      const r = await db.query(`SELECT t.*, u.email AS leader_email, u.full_name AS leader_name FROM public.teams t LEFT JOIN public.users u ON u.id = t.leader_user_id WHERE t.id = $1`, [args.p_team]);
      const team = r.rows[0];
      if (!team) throw new Error("Team not found");
      if (team.registration_status !== "PENDING") throw new Error("Registration was already decided");
      await db.query(
        `UPDATE public.teams SET registration_status = $2, registration_note = $3, reviewed_at = now(),
         project_status = CASE WHEN $2 = 'REJECTED' THEN 'REJECTED' ELSE project_status END WHERE id = $1`,
        [team.id, args.p_status, args.p_note ?? null],
      );
      await notifyUser(
        team.leader_user_id,
        args.p_status === "APPROVED" ? "Team registration approved" : "Team registration rejected",
        args.p_status === "APPROVED"
          ? `Your team "${team.name}" (${team.registration_id}) has been approved.`
          : `Your registration for "${team.name}" was rejected: ${args.p_note || "See TPO note."}`,
        args.p_status === "APPROVED" ? "success" : "error",
        "/team",
      );
      if (team.leader_email) {
        await deliverEmail(
          team.leader_email,
          `TechManjari 2027 – Registration ${args.p_status} (${team.name})`,
          "registration_decision",
          [
            `Hi ${team.leader_name},`,
            `Your team "${team.name}" (${team.registration_id}) registration status is now ${args.p_status}.`,
            ...(args.p_note ? [`Note: ${args.p_note}`] : []),
          ],
          { label: "Open Team Portal", url: `${appUrl}/team` },
          team.id,
        );
      }
      return null;
    }

    case "tpo_decide_member_request": {
      if (role !== "tpo") throw new Error("Only the TPO can decide member requests");
      const reqRes = await db.query(
        `SELECT r.*, t.name AS team_name, t.max_members, t.leader_user_id, u.email AS leader_email, u.full_name AS leader_name
         FROM public.additional_member_requests r
         JOIN public.teams t ON t.id = r.team_id
         LEFT JOIN public.users u ON u.id = t.leader_user_id
         WHERE r.id = $1`,
        [args.p_request],
      );
      const req = reqRes.rows[0];
      if (!req || req.status !== "PENDING") throw new Error("Request not found or already decided");
      const status = args.p_approve ? "APPROVED" : "REJECTED";
      await db.query(
        `UPDATE public.additional_member_requests SET status = $2, decision_note = $3, decided_by = $4, decided_at = now() WHERE id = $1`,
        [req.id, status, args.p_note ?? null, caller!.id],
      );
      if (args.p_approve) {
        await db.query(`UPDATE public.teams SET max_members = max_members + $2 WHERE id = $1`, [req.team_id, req.requested_count]);
      }
      await notifyUser(
        req.leader_user_id,
        args.p_approve ? "Additional member request approved" : "Additional member request rejected",
        args.p_approve ? `You can now add +${req.requested_count} member(s) in My Team.` : `Request rejected${args.p_note ? `: ${args.p_note}` : "."}`,
        args.p_approve ? "success" : "error",
        "/team/members",
      );
      if (req.leader_email) {
        await deliverEmail(
          req.leader_email,
          `TechManjari 2027 – Member Request ${status} (${req.team_name})`,
          "member_request_decision",
          [`Hi ${req.leader_name},`, `Your request for +${req.requested_count} member(s) was ${status.toLowerCase()}.`, ...(args.p_note ? [`Note: ${args.p_note}`] : [])],
          { label: "Open Team Portal", url: `${appUrl}/team/members` },
          req.team_id,
        );
      }
      return null;
    }

    case "tpo_final_decision": {
      if (role !== "tpo") throw new Error("Only the TPO can grant final approval");
      const r = await db.query(
        `SELECT t.*, pi.title AS project_title, u.email AS leader_email, u.full_name AS leader_name,
         mp.user_id AS mentor_user_id, mp.official_email AS mentor_email, mp.full_name AS mentor_name
         FROM public.teams t
         JOIN public.project_ideas pi ON pi.id = t.project_id
         LEFT JOIN public.users u ON u.id = t.leader_user_id
         LEFT JOIN public.mentor_assignments ma ON ma.team_id = t.id AND ma.status = 'ACTIVE'
         LEFT JOIN public.mentor_profiles mp ON mp.id = ma.mentor_id
         WHERE t.id = $1`,
        [args.p_team],
      );
      const team = r.rows[0];
      if (!team) throw new Error("Team not found");
      if (team.project_status !== "MENTOR_APPROVED") throw new Error("Project must be mentor-approved first");
      const dec = args.p_decision as "APPROVED" | "REJECTED" | "MODIFICATIONS_REQUESTED";
      const nextStatus = dec === "APPROVED" ? "FINAL_APPROVED" : dec === "REJECTED" ? "REJECTED" : "MODIFICATIONS_REQUESTED";
      await db.query(
        `UPDATE public.teams SET project_status = $2, final_decided_at = CASE WHEN $3 <> 'MODIFICATIONS_REQUESTED' THEN now() ELSE final_decided_at END WHERE id = $1`,
        [team.id, nextStatus, dec],
      );
      await db.query(
        `INSERT INTO public.project_approvals (team_id, stage, decision, comments, decided_by) VALUES ($1, 'TPO', $2, $3, $4)`,
        [team.id, dec, args.p_comments ?? null, caller!.id],
      );
      const title = dec === "APPROVED" ? "Final approval granted" : dec === "REJECTED" ? "Project rejected by TPO" : "TPO requested modifications";
      const msg = dec === "APPROVED" ? `"${team.project_title}" is now FINAL APPROVED.` : `"${team.project_title}": ${args.p_comments || "Check TPO comments."}`;
      const nType = dec === "APPROVED" ? "success" : dec === "REJECTED" ? "error" : "warning";
      await notifyUser(team.leader_user_id, title, msg, nType, "/team");
      await notifyUser(team.mentor_user_id, title, msg, nType, `/mentor/projects/${team.id}`);
      if (team.leader_email) {
        await deliverEmail(team.leader_email, `TechManjari 2027 – ${title} (${team.name})`, "final_decision", [`Hi ${team.leader_name},`, msg], undefined, team.id);
      }
      if (team.mentor_email) {
        await deliverEmail(team.mentor_email, `TechManjari 2027 – ${title} (${team.name})`, "final_decision", [`Hello ${team.mentor_name},`, msg], undefined, team.id);
      }
      return null;
    }

    case "leader_add_member": {
      if (role !== "team_leader" || !caller) throw new Error("Only team leaders can add members");
      const tr = await db.query(`SELECT id FROM public.teams WHERE leader_user_id = $1`, [caller.id]);
      const team = tr.rows[0];
      if (!team) throw new Error("Team not found");
      const p = args.p;
      const client = await db.connect();
      try {
        await client.query("BEGIN");
        const sr = await client.query(
          `INSERT INTO public.student_profiles (full_name, email, contact_number, class_name, semester, enrollment_number, branch, department)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
          [String(p.full_name).trim(), String(p.email).trim().toLowerCase(), String(p.contact_number).trim(), String(p.class_name).trim(), Number(p.semester), String(p.enrollment_number).trim().toUpperCase(), String(p.branch).trim(), String(p.department).trim()],
        );
        await client.query(`INSERT INTO public.team_members (team_id, student_id, is_leader) VALUES ($1, $2, false)`, [team.id, sr.rows[0].id]);
        await client.query("COMMIT");
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
      return null;
    }

    case "leader_update_member": {
      if (role !== "team_leader" || !caller) throw new Error("Only team leaders can update members");
      const p = args.p;
      const chk = await db.query(
        `SELECT tm.is_leader FROM public.team_members tm JOIN public.teams t ON t.id = tm.team_id
         WHERE t.leader_user_id = $1 AND tm.student_id = $2`,
        [caller.id, args.p_student],
      );
      if (chk.rowCount === 0) throw new Error("Member not found in your team");
      await db.query(
        `UPDATE public.student_profiles SET full_name = $2, email = CASE WHEN $9 THEN email ELSE $3 END,
         contact_number = $4, class_name = $5, semester = $6, enrollment_number = $7, branch = $8, department = $10
         WHERE id = $1`,
        [args.p_student, String(p.full_name).trim(), String(p.email).trim().toLowerCase(), String(p.contact_number).trim(), String(p.class_name).trim(), Number(p.semester), String(p.enrollment_number).trim().toUpperCase(), String(p.branch).trim(), chk.rows[0].is_leader, String(p.department).trim()],
      );
      return null;
    }

    case "leader_remove_member": {
      if (role !== "team_leader" || !caller) throw new Error("Only team leaders can remove members");
      const r = await db.query(
        `SELECT tm.id, tm.is_leader FROM public.team_members tm JOIN public.teams t ON t.id = tm.team_id
         WHERE t.leader_user_id = $1 AND tm.student_id = $2`,
        [caller.id, args.p_student],
      );
      if (r.rowCount === 0) throw new Error("Member not found");
      if (r.rows[0].is_leader) throw new Error("The team leader cannot be removed");
      await db.query(`DELETE FROM public.team_members WHERE id = $1`, [r.rows[0].id]);
      return null;
    }

    case "leader_submit_member_request": {
      if (role !== "team_leader" || !caller) throw new Error("Only team leaders can request additional members");
      const tr = await db.query(
        `SELECT t.id, t.name, (SELECT count(*)::int FROM public.team_members WHERE team_id = t.id) AS cnt
         FROM public.teams t WHERE t.leader_user_id = $1`,
        [caller.id],
      );
      const team = tr.rows[0];
      if (!team) throw new Error("Team not found");
      await db.query(
        `INSERT INTO public.additional_member_requests (team_id, existing_member_count, requested_count, reason, proposed_members)
         VALUES ($1, $2, $3, $4, $5)`,
        [team.id, team.cnt, Number(args.p_count), String(args.p_reason).trim(), JSON.stringify(args.p_members ?? [])],
      );
      await notifyTpos("Additional member request", `Team "${team.name}" requested +${args.p_count} member(s).`, "info", "/tpo/member-requests");
      return null;
    }

    case "leader_mark_improvement": {
      if (role !== "team_leader" || !caller) throw new Error("Only team leaders can mark improvements");
      const r = await db.query(
        `UPDATE public.project_reviews pr SET improvement_status = 'ADDRESSED'
         FROM public.teams t WHERE pr.team_id = t.id AND t.leader_user_id = $1 AND pr.id = $2
         RETURNING t.id AS team_id, t.name AS team_name`,
        [caller.id, args.p_review],
      );
      if (r.rowCount === 0) throw new Error("Review not found");
      const mr = await db.query(
        `SELECT mp.user_id FROM public.mentor_assignments ma JOIN public.mentor_profiles mp ON mp.id = ma.mentor_id
         WHERE ma.team_id = $1 AND ma.status = 'ACTIVE'`,
        [r.rows[0].team_id],
      );
      if (mr.rows[0]?.user_id) {
        await notifyUser(mr.rows[0].user_id, "Improvements addressed", `Team "${r.rows[0].team_name}" marked improvements as addressed.`, "info", `/mentor/projects/${r.rows[0].team_id}`);
      }
      return null;
    }

    case "mentor_dashboard_stats": {
      if (role !== "mentor" || !caller) throw new Error("Only mentors can view mentor stats");
      const mpRes = await db.query(`SELECT id FROM public.mentor_profiles WHERE user_id = $1`, [caller.id]);
      const mpId = mpRes.rows[0]?.id;
      if (!mpId) return { assigned_teams: 0, pending_reviews: 0, upcoming_reviews: 0, under_review: 0, modifications: 0, accepted: 0, final_approved: 0 };
      const r = await db.query(
        `SELECT
          count(*)::int AS assigned_teams,
          count(*) FILTER (WHERE t.project_status IN ('NOT_STARTED','UNDER_REVIEW','MODIFICATIONS_REQUESTED'))::int AS pending_reviews,
          (SELECT count(*)::int FROM public.review_schedules rs WHERE rs.mentor_id = $1 AND rs.status = 'SCHEDULED' AND rs.review_date >= current_date) AS upcoming_reviews,
          count(*) FILTER (WHERE t.project_status = 'UNDER_REVIEW')::int AS under_review,
          count(*) FILTER (WHERE t.project_status = 'MODIFICATIONS_REQUESTED')::int AS modifications,
          count(*) FILTER (WHERE t.project_status IN ('MENTOR_APPROVED','FINAL_APPROVED'))::int AS accepted,
          count(*) FILTER (WHERE t.project_status = 'FINAL_APPROVED')::int AS final_approved
         FROM public.mentor_assignments ma
         JOIN public.teams t ON t.id = ma.team_id
         WHERE ma.mentor_id = $1 AND ma.status = 'ACTIVE'`,
        [mpId],
      );
      return r.rows[0];
    }

    case "mentor_add_suggestion": {
      if (role !== "mentor" || !caller) throw new Error("Only mentors can add suggestions");
      const mRes = await db.query(
        `SELECT mp.id, mp.full_name, t.name AS team_name, t.leader_user_id, u.email AS leader_email, u.full_name AS leader_name
         FROM public.mentor_profiles mp
         JOIN public.mentor_assignments ma ON ma.mentor_id = mp.id AND ma.status = 'ACTIVE' AND ma.team_id = $2
         JOIN public.teams t ON t.id = ma.team_id
         LEFT JOIN public.users u ON u.id = t.leader_user_id
         WHERE mp.user_id = $1 AND mp.is_active = true`,
        [caller.id, args.p_team],
      );
      const ctx = mRes.rows[0];
      if (!ctx) throw new Error("You are not assigned to this team");
      await db.query(
        `INSERT INTO public.project_suggestions (team_id, mentor_id, title, details, required_improvements) VALUES ($1, $2, $3, $4, $5)`,
        [args.p_team, ctx.id, String(args.p_title).trim(), String(args.p_details).trim(), args.p_improvements ? String(args.p_improvements).trim() : null],
      );
      await db.query(`UPDATE public.teams SET project_status = 'UNDER_REVIEW' WHERE id = $1 AND project_status = 'NOT_STARTED'`, [args.p_team]);
      await notifyUser(ctx.leader_user_id, "New mentor suggestion", `${ctx.full_name}: ${args.p_title}`, "info", "/team/updates");
      if (ctx.leader_email) {
        await deliverEmail(ctx.leader_email, `TechManjari 2027 – Mentor Suggestion (${ctx.team_name})`, "suggestion_added", [`Hi ${ctx.leader_name},`, `${ctx.full_name} shared a new suggestion: "${args.p_title}".`], { label: "Read suggestion", url: `${appUrl}/team/updates` }, args.p_team);
      }
      return null;
    }

    case "mentor_schedule_review": {
      if (role !== "mentor" || !caller) throw new Error("Only mentors can schedule reviews");
      const mRes = await db.query(
        `SELECT mp.id, mp.full_name, t.name AS team_name, t.leader_user_id, u.email AS leader_email, u.full_name AS leader_name
         FROM public.mentor_profiles mp
         JOIN public.mentor_assignments ma ON ma.mentor_id = mp.id AND ma.status = 'ACTIVE' AND ma.team_id = $2
         JOIN public.teams t ON t.id = ma.team_id
         LEFT JOIN public.users u ON u.id = t.leader_user_id
         WHERE mp.user_id = $1 AND mp.is_active = true`,
        [caller.id, args.p_team],
      );
      const ctx = mRes.rows[0];
      if (!ctx) throw new Error("You are not assigned to this team");
      await db.query(
        `INSERT INTO public.review_schedules (team_id, mentor_id, review_date, review_time, review_type, description) VALUES ($1, $2, $3, $4, $5, $6)`,
        [args.p_team, ctx.id, args.p_date, args.p_time, args.p_type, args.p_description ? String(args.p_description).trim() : null],
      );
      await db.query(`UPDATE public.teams SET project_status = 'UNDER_REVIEW' WHERE id = $1 AND project_status = 'NOT_STARTED'`, [args.p_team]);
      await notifyUser(ctx.leader_user_id, "Review scheduled", `${args.p_type} review scheduled on ${args.p_date} at ${args.p_time}.`, "info", "/team/schedule");
      if (ctx.leader_email) {
        await deliverEmail(ctx.leader_email, `TechManjari 2027 – Review Scheduled (${ctx.team_name})`, "review_scheduled", [`Hi ${ctx.leader_name},`, `${ctx.full_name} scheduled a ${args.p_type} review on ${args.p_date} at ${args.p_time}.`], { label: "View schedule", url: `${appUrl}/team/schedule` }, args.p_team);
      }
      return null;
    }

    case "mentor_update_schedule": {
      if (role !== "mentor" || !caller) throw new Error("Only mentors can update schedules");
      const r = await db.query(
        `UPDATE public.review_schedules rs SET status = $3
         FROM public.mentor_profiles mp, public.teams t
         WHERE rs.id = $1 AND rs.mentor_id = mp.id AND mp.user_id = $2 AND t.id = rs.team_id
         RETURNING rs.review_date, t.leader_user_id`,
        [args.p_schedule, caller.id, args.p_status],
      );
      if (r.rowCount === 0) throw new Error("Schedule not found");
      if (args.p_status === "CANCELLED") {
        await notifyUser(r.rows[0].leader_user_id, "Review cancelled", `Review on ${r.rows[0].review_date} was cancelled by your mentor.`, "warning", "/team/schedule");
      }
      return null;
    }

    case "mentor_submit_review": {
      if (role !== "mentor" || !caller) throw new Error("Only mentors can submit reviews");
      const mRes = await db.query(
        `SELECT mp.id, mp.full_name, t.name AS team_name, t.leader_user_id, pi.title AS project_title, u.email AS leader_email, u.full_name AS leader_name
         FROM public.mentor_profiles mp
         JOIN public.mentor_assignments ma ON ma.mentor_id = mp.id AND ma.status = 'ACTIVE' AND ma.team_id = $2
         JOIN public.teams t ON t.id = ma.team_id
         JOIN public.project_ideas pi ON pi.id = t.project_id
         LEFT JOIN public.users u ON u.id = t.leader_user_id
         WHERE mp.user_id = $1 AND mp.is_active = true`,
        [caller.id, args.p_team],
      );
      const ctx = mRes.rows[0];
      if (!ctx) throw new Error("You are not assigned to this team");
      const dec = args.p_decision as "CONTINUE" | "MODIFICATIONS_REQUESTED" | "ACCEPTED";
      const impStatus = dec === "MODIFICATIONS_REQUESTED" ? "PENDING" : "NOT_REQUIRED";
      await db.query(
        `INSERT INTO public.project_reviews (team_id, mentor_id, schedule_id, decision, comments, required_improvements, improvement_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [args.p_team, ctx.id, args.p_schedule || null, dec, String(args.p_comments).trim(), args.p_improvements ? String(args.p_improvements).trim() : null, impStatus],
      );
      if (args.p_schedule) {
        await db.query(`UPDATE public.review_schedules SET status = 'COMPLETED' WHERE id = $1`, [args.p_schedule]);
      }
      const nextProj = dec === "CONTINUE" ? "UNDER_REVIEW" : dec === "MODIFICATIONS_REQUESTED" ? "MODIFICATIONS_REQUESTED" : "MENTOR_APPROVED";
      await db.query(`UPDATE public.teams SET project_status = $2 WHERE id = $1`, [args.p_team, nextProj]);

      if (dec === "ACCEPTED") {
        await db.query(`INSERT INTO public.project_approvals (team_id, stage, decision, comments, decided_by) VALUES ($1, 'MENTOR', 'APPROVED', $2, $3)`, [args.p_team, String(args.p_comments).trim(), caller.id]);
        await notifyTpos("Project ready for final approval", `Mentor accepted "${ctx.project_title}" by ${ctx.team_name}.`, "success", "/tpo/final-approvals");
        await notifyUser(ctx.leader_user_id, "Mentor accepted project", `${ctx.full_name} accepted your project and forwarded it to the TPO.`, "success", "/team");
      } else {
        await notifyUser(
          ctx.leader_user_id,
          dec === "MODIFICATIONS_REQUESTED" ? "Modifications requested" : "New review feedback",
          `${ctx.full_name}: ${String(args.p_comments).slice(0, 120)}`,
          dec === "MODIFICATIONS_REQUESTED" ? "warning" : "info",
          "/team/updates",
        );
      }
      if (ctx.leader_email) {
        await deliverEmail(ctx.leader_email, `TechManjari 2027 – Project Review (${dec}) · ${ctx.team_name}`, "mentor_review", [`Hi ${ctx.leader_name},`, `${ctx.full_name} submitted a review (${dec}) for "${ctx.project_title}".`, `Comments: ${args.p_comments}`], { label: "Open Team Portal", url: `${appUrl}/team/updates` }, args.p_team);
      }
      return null;
    }

    // =========================================================================
    // TECHMANJARI PHASE 2 RPCs
    // =========================================================================

    case "tpo_venue_overview": {
      if (role !== "tpo") throw new Error("Only the TPO can manage venue allocations");
      const ed = parseEdition(args.p_edition);
      const [slotsRes, posRes, teamsRes] = await Promise.all([
        db.query(`SELECT * FROM public.slots WHERE edition_year = $1 AND slot_number <= 2 ORDER BY category_id, slot_number`, [ed]),
        db.query(
          `SELECT sp.*, s.code AS slot_code, s.category_id AS slot_category_id
           FROM public.slot_positions sp
           JOIN public.slots s ON s.id = sp.slot_id
           WHERE sp.edition_year = $1
           ORDER BY s.code, sp.position_number`,
          [ed],
        ),
        db.query(`SELECT * FROM public.teams WHERE edition_year = $1 ORDER BY submitted_at ASC`, [ed]),
      ]);
      const teams = await hydrateTeams(teamsRes.rows);
      const placedIds = new Set(posRes.rows.map((p: any) => p.team_id));
      const unassigned_teams = teams.filter((t) => t.registration_status !== "REJECTED" && !placedIds.has(t.id));
      const positions = posRes.rows.map((p: any) => ({
        ...p,
        location_code: fmtLoc(p.slot_code, p.position_number),
        team: teams.find((t) => t.id === p.team_id) ?? null,
      }));
      return { edition_year: ed, slots: slotsRes.rows, positions, unassigned_teams };
    }

    case "tpo_assign_slot_position": {
      if (role !== "tpo" || !caller) throw new Error("Only the TPO can allocate venue positions");
      const ed = parseEdition(args.p_edition);
      const slotId = String(args.p_slot_id ?? "");
      const teamId = String(args.p_team_id ?? "");
      let targetPos = args.p_position != null ? Number(args.p_position) : null;

      const slotRes = await db.query(`SELECT * FROM public.slots WHERE id = $1`, [slotId]);
      const slot = slotRes.rows[0];
      if (!slot) throw new Error("Target slot not found");
      if (Number(slot.edition_year) !== ed) throw new Error("Slot belongs to a different edition");

      const teamRes = await db.query(
        `SELECT t.*, pi.category_id FROM public.teams t JOIN public.project_ideas pi ON pi.id = t.project_id WHERE t.id = $1`,
        [teamId],
      );
      const team = teamRes.rows[0];
      if (!team) throw new Error("Team not found");
      if (Number(team.edition_year) !== ed) throw new Error("Team belongs to a different edition");
      if (team.registration_status === "REJECTED") throw new Error("Rejected teams cannot be allocated a venue position");
      if (Number(team.category_id) !== Number(slot.category_id)) {
        const teamCat = CATEGORIES.find((c) => c.id === Number(team.category_id))?.name ?? "different";
        const slotCat = CATEGORIES.find((c) => c.id === Number(slot.category_id))?.name ?? "other";
        throw new Error(`Category mismatch: ${teamCat} team "${team.name}" cannot be placed in ${slot.code} (${slotCat}).`);
      }

      const existingInSlot = await db.query(`SELECT * FROM public.slot_positions WHERE slot_id = $1 ORDER BY position_number`, [slotId]);
      const teamCurrent = await db.query(`SELECT * FROM public.slot_positions WHERE edition_year = $1 AND team_id = $2`, [ed, teamId]);
      const alreadyInSameSlot = teamCurrent.rows[0]?.slot_id === slotId;

      if (!alreadyInSameSlot && existingInSlot.rows.length >= slot.capacity) {
        throw new Error(`Slot ${slot.code} is full (10/10). Choose another slot or move a team first.`);
      }

      if (targetPos === null) {
        const taken = new Set(existingInSlot.rows.map((r: any) => Number(r.position_number)));
        for (let p = 1; p <= 10; p++) {
          if (!taken.has(p)) {
            targetPos = p;
            break;
          }
        }
        if (targetPos === null) throw new Error(`Slot ${slot.code} is full (10/10).`);
      }

      if (targetPos < 1 || targetPos > 10 || !Number.isInteger(targetPos)) {
        throw new Error("Position must be between 1 and 10");
      }

      const occ = existingInSlot.rows.find((r: any) => Number(r.position_number) === targetPos);
      if (occ) {
        if (occ.team_id === teamId) return { location_code: fmtLoc(slot.code, targetPos) };
        throw new Error(`Position ${fmtLoc(slot.code, targetPos)} is already occupied.`);
      }

      const client = await db.connect();
      try {
        await client.query("BEGIN");
        await client.query(`DELETE FROM public.slot_positions WHERE edition_year = $1 AND team_id = $2`, [ed, teamId]);
        await client.query(
          `INSERT INTO public.slot_positions (edition_year, slot_id, position_number, team_id, assigned_by)
           VALUES ($1, $2, $3, $4, $5)`,
          [ed, slotId, targetPos, teamId, caller.id],
        );
        await client.query("COMMIT");
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
      return { location_code: fmtLoc(slot.code, targetPos) };
    }

    case "tpo_swap_slot_positions": {
      if (role !== "tpo") throw new Error("Only the TPO can swap positions");
      const ed = parseEdition(args.p_edition);
      const posAId = String(args.p_pos_a_id ?? "");
      const posBId = String(args.p_pos_b_id ?? "");
      if (posAId === posBId) throw new Error("Choose two different positions to swap");
      const res = await db.query(
        `SELECT sp.*, s.category_id, s.code AS slot_code
         FROM public.slot_positions sp JOIN public.slots s ON s.id = sp.slot_id
         WHERE sp.id IN ($1, $2) AND sp.edition_year = $3`,
        [posAId, posBId, ed],
      );
      if (res.rows.length !== 2) throw new Error("Both positions must be occupied to swap");
      const [a, b] = res.rows;
      if (Number(a.category_id) !== Number(b.category_id)) {
        throw new Error("Teams can only be swapped within the same category");
      }
      const client = await db.connect();
      try {
        await client.query("BEGIN");
        await client.query(`DELETE FROM public.slot_positions WHERE id IN ($1, $2)`, [a.id, b.id]);
        await client.query(
          `INSERT INTO public.slot_positions (edition_year, slot_id, position_number, team_id, assigned_by)
           VALUES ($1, $2, $3, $4, $5), ($1, $6, $7, $8, $5)`,
          [ed, a.slot_id, a.position_number, b.team_id, caller!.id, b.slot_id, b.position_number, a.team_id],
        );
        await client.query("COMMIT");
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
      return { ok: true };
    }

    case "tpo_clear_slot_position": {
      if (role !== "tpo") throw new Error("Only the TPO can clear positions");
      await db.query(`DELETE FROM public.slot_positions WHERE id = $1`, [args.p_position_id]);
      return { ok: true };
    }

    case "tpo_auto_assign_slots": {
      if (role !== "tpo" || !caller) throw new Error("Only the TPO can auto-assign teams");
      const ed = parseEdition(args.p_edition);
      const [slotsRes, posRes, teamsRes] = await Promise.all([
        db.query(`SELECT * FROM public.slots WHERE edition_year = $1 AND slot_number <= 2 ORDER BY category_id, slot_number`, [ed]),
        db.query(`SELECT slot_id, position_number, team_id FROM public.slot_positions WHERE edition_year = $1`, [ed]),
        db.query(
          `SELECT t.id, t.name, pi.category_id
           FROM public.teams t JOIN public.project_ideas pi ON pi.id = t.project_id
           WHERE t.edition_year = $1 AND t.registration_status <> 'REJECTED'
           ORDER BY t.submitted_at ASC`,
          [ed],
        ),
      ]);

      const placedTeamIds = new Set(posRes.rows.map((p: any) => p.team_id));
      const takenBySlot = new Map<string, Set<number>>();
      for (const s of slotsRes.rows) takenBySlot.set(s.id, new Set());
      for (const p of posRes.rows) takenBySlot.get(p.slot_id)?.add(Number(p.position_number));

      let assigned = 0;
      let skipped = 0;
      const client = await db.connect();
      try {
        await client.query("BEGIN");
        for (const team of teamsRes.rows) {
          if (placedTeamIds.has(team.id)) continue;
          const catSlots = slotsRes.rows.filter((s: any) => Number(s.category_id) === Number(team.category_id));
          let placed = false;
          for (const slot of catSlots) {
            const taken = takenBySlot.get(slot.id)!;
            if (taken.size >= slot.capacity) continue;
            for (let pos = 1; pos <= 10; pos++) {
              if (!taken.has(pos)) {
                await client.query(
                  `INSERT INTO public.slot_positions (edition_year, slot_id, position_number, team_id, assigned_by)
                   VALUES ($1, $2, $3, $4, $5)`,
                  [ed, slot.id, pos, team.id, caller.id],
                );
                taken.add(pos);
                placedTeamIds.add(team.id);
                assigned++;
                placed = true;
                break;
              }
            }
            if (placed) break;
          }
          if (!placed) skipped++;
        }
        await client.query("COMMIT");
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
      return { assigned, skipped };
    }

    case "get_daily_upload_url": {
      if (role !== "team_leader" || !caller) throw new Error("Only team leaders can upload daily images");
      const day = Number(args.p_day);
      if (![1, 2, 3, 4].includes(day)) throw new Error("Day must be between 1 and 4");

      const tr = await db.query(`SELECT id, edition_year FROM public.teams WHERE leader_user_id = $1`, [caller.id]);
      const team = tr.rows[0];
      if (!team) throw new Error("No team linked to your account");

      const cld = getCloudinaryConfig();
      if (cld.configured) {
        const folder = `techmanjari/${team.edition_year}/${team.id}/day-${day}`;
        const signed = createCloudinarySignedParams(folder);
        return { provider: "cloudinary", r2_enabled: false, upload_url: signed.uploadUrl, fields: signed.fields };
      }

      const r2 = getR2Config();
      if (r2.configured) {
        const key = `techmanjari/${team.edition_year}/${team.id}/day-${day}-${crypto.randomUUID()}.jpg`;
        const { uploadUrl, publicUrl } = createR2PresignedPut(key, 300);
        return { provider: "r2", r2_enabled: true, upload_url: uploadUrl, public_url: publicUrl, object_key: key };
      }
      return { provider: "postgres", r2_enabled: false };
    }

    case "team_upload_daily_image": {
      if (role !== "team_leader" || !caller) throw new Error("Only team leaders can upload daily project images");
      const day = Number(args.p_day);
      if (![1, 2, 3, 4].includes(day)) throw new Error("Day must be between 1 and 4");

      const tr = await db.query(
        `SELECT t.id, t.name, t.edition_year, sp.position_number, s.code AS slot_code,
                ma.mentor_id, mp.user_id AS mentor_user_id, mp.full_name AS mentor_name
         FROM public.teams t
         LEFT JOIN public.slot_positions sp ON sp.team_id = t.id
         LEFT JOIN public.slots s ON s.id = sp.slot_id
         LEFT JOIN public.mentor_assignments ma ON ma.team_id = t.id AND ma.status = 'ACTIVE'
         LEFT JOIN public.mentor_profiles mp ON mp.id = ma.mentor_id
         WHERE t.leader_user_id = $1`,
        [caller.id],
      );
      const team = tr.rows[0];
      if (!team) throw new Error("No team linked to your account");

      const directUrl = args.p_image_url ? String(args.p_image_url).trim() : "";
      const rawDataUrl = args.p_image_data ? String(args.p_image_data) : "";
      let storedImageRef = "";

      if (directUrl && /^https?:\/\//i.test(directUrl)) {
        storedImageRef = directUrl;
      } else if (rawDataUrl.startsWith("data:image/")) {
        if (rawDataUrl.length > 2_500_000) throw new Error("Image is too large after compression (max 2MB)");
        const cld = getCloudinaryConfig();
        const r2 = getR2Config();
        if (cld.configured) {
          try {
            storedImageRef = await uploadDataUrlToCloudinary(rawDataUrl, `techmanjari/${team.edition_year}/${team.id}/day-${day}`);
          } catch (err) {
            console.warn("Cloudinary upload failed, falling back to Neon Postgres image_data:", err instanceof Error ? err.message : String(err));
            storedImageRef = rawDataUrl;
          }
        } else if (r2.configured) {
          try {
            const key = `techmanjari/${team.edition_year}/${team.id}/day-${day}-${crypto.randomUUID()}.jpg`;
            storedImageRef = await uploadDataUrlToR2(rawDataUrl, key);
          } catch (err) {
            console.warn("R2 upload failed, falling back to Neon Postgres image_data:", err instanceof Error ? err.message : String(err));
            storedImageRef = rawDataUrl;
          }
        } else {
          storedImageRef = rawDataUrl;
        }
      } else {
        throw new Error("Please select a valid image file");
      }

      const ins = await db.query(
        `INSERT INTO public.daily_uploads (edition_year, team_id, mentor_id, day_number, image_data, caption, uploaded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [team.edition_year, team.id, team.mentor_id ?? null, day, storedImageRef, args.p_caption ? String(args.p_caption).trim() : null, caller.id],
      );
      const loc = team.slot_code && team.position_number ? ` (${fmtLoc(team.slot_code, team.position_number)})` : "";
      const mentorPhrase = team.mentor_name ? ` to Mentor ${team.mentor_name}` : "";
      const msg = `Team ${team.name}${loc} uploaded Day ${day} image${mentorPhrase}.`;
      await notifyTpos(`Day ${day} upload received`, msg, "info", "/tpo/daily-uploads");
      if (team.mentor_user_id) {
        await notifyUser(team.mentor_user_id, `Day ${day} image uploaded`, msg, "info", "/mentor/daily-uploads");
      }
      return ins.rows[0];
    }

    case "team_delete_daily_upload": {
      if (role !== "team_leader" || !caller) throw new Error("Only team leaders can delete their uploads");
      const r = await db.query(
        `DELETE FROM public.daily_uploads du
         USING public.teams t
         WHERE du.id = $1 AND du.team_id = t.id AND t.leader_user_id = $2
         RETURNING du.id`,
        [args.p_upload_id, caller.id],
      );
      if (r.rowCount === 0) throw new Error("Upload not found");
      return { ok: true };
    }

    case "get_daily_uploads_board": {
      if (!caller) throw new Error("Not authenticated");
      const ed = parseEdition(args.p_edition);
      const page = Math.max(1, Number(args.p_page || 1));
      const pageSize = Math.min(100, Math.max(1, Number(args.p_page_size || (role === "team_leader" ? 50 : 24))));
      const dayFilter = args.p_day && args.p_day !== "all" ? Number(args.p_day) : null;
      const catFilter = args.p_category && args.p_category !== "all" ? Number(args.p_category) : null;
      const slotFilter = args.p_slot && args.p_slot !== "all" ? String(args.p_slot) : null;
      const teamFilter = args.p_team && args.p_team !== "all" ? String(args.p_team) : null;
      const searchFilter = args.p_search ? String(args.p_search).trim().toLowerCase() : "";

      let teamFilterSql = `t.edition_year = $1 AND t.registration_status <> 'REJECTED'`;
      const params: any[] = [ed];

      if (role === "team_leader") {
        teamFilterSql = `t.leader_user_id = $1`;
        params[0] = caller.id;
      } else if (role === "mentor") {
        const ids = await mentorTeamIds(caller.id);
        teamFilterSql = `t.edition_year = $1 AND t.id = ANY($2::uuid[])`;
        params.push(ids);
      } else if (role !== "tpo") {
        throw new Error("Unauthorized");
      }

      const teamsRes = await db.query(
        `SELECT t.id, t.name, t.registration_id, t.edition_year, t.registration_status,
                pi.title AS project_title, pi.category_id,
                sp.position_number, s.id AS slot_id, s.code AS slot_code,
                mp.full_name AS mentor_name
         FROM public.teams t
         JOIN public.project_ideas pi ON pi.id = t.project_id
         LEFT JOIN public.slot_positions sp ON sp.team_id = t.id
         LEFT JOIN public.slots s ON s.id = sp.slot_id
         LEFT JOIN public.mentor_assignments ma ON ma.team_id = t.id AND ma.status = 'ACTIVE'
         LEFT JOIN public.mentor_profiles mp ON mp.id = ma.mentor_id
         WHERE ${teamFilterSql}
         ORDER BY s.code NULLS LAST, sp.position_number NULLS LAST, t.name ASC`,
        params,
      );

      const allTeams = teamsRes.rows.map((t: any) => ({
        ...t,
        location_code: t.slot_code && t.position_number ? fmtLoc(t.slot_code, t.position_number) : null,
      }));
      const allTeamIds = allTeams.map((r: any) => r.id);

      // Lightweight Day x Team counts (no image_data transferred!)
      const countsRes = allTeamIds.length
        ? await db.query(
            `SELECT team_id, day_number, count(*)::int AS count
             FROM public.daily_uploads
             WHERE team_id = ANY($1::uuid[])
             GROUP BY team_id, day_number`,
            [allTeamIds],
          )
        : { rows: [] };

      // Filter team IDs for paginated upload feed
      const feedTeamIds = allTeams
        .filter((t: any) => {
          if (catFilter && Number(t.category_id) !== catFilter) return false;
          if (slotFilter) {
            if (slotFilter === "UNASSIGNED" && t.slot_code) return false;
            if (slotFilter !== "UNASSIGNED" && t.slot_code !== slotFilter) return false;
          }
          if (teamFilter && t.id !== teamFilter) return false;
          return true;
        })
        .map((t: any) => t.id);

      let uploads: any[] = [];
      let totalUploads = 0;
      if (feedTeamIds.length > 0) {
        const uWhere: string[] = [`du.team_id = ANY($1::uuid[])`];
        const uParams: any[] = [feedTeamIds];
        if (dayFilter) {
          uParams.push(dayFilter);
          uWhere.push(`du.day_number = $${uParams.length}`);
        }
        if (searchFilter) {
          uParams.push(`%${searchFilter}%`);
          const sp = `$${uParams.length}`;
          uWhere.push(`(lower(t.name) LIKE ${sp} OR lower(coalesce(du.caption, '')) LIKE ${sp} OR lower(coalesce(mp.full_name, '')) LIKE ${sp} OR lower(coalesce(s.code, '')) LIKE ${sp})`);
        }
        const whereSql = uWhere.join(" AND ");
        const cntRes = await db.query(
          `SELECT count(*)::int AS c
           FROM public.daily_uploads du
           JOIN public.teams t ON t.id = du.team_id
           LEFT JOIN public.slot_positions sp ON sp.team_id = t.id
           LEFT JOIN public.slots s ON s.id = sp.slot_id
           LEFT JOIN public.mentor_profiles mp ON mp.id = du.mentor_id
           WHERE ${whereSql}`,
          uParams,
        );
        totalUploads = cntRes.rows[0].c;

        const offset = (page - 1) * pageSize;
        uParams.push(pageSize, offset);
        const feedRes = await db.query(
          `SELECT du.*, mp.full_name AS mentor_name
           FROM public.daily_uploads du
           JOIN public.teams t ON t.id = du.team_id
           LEFT JOIN public.slot_positions sp ON sp.team_id = t.id
           LEFT JOIN public.slots s ON s.id = sp.slot_id
           LEFT JOIN public.mentor_profiles mp ON mp.id = du.mentor_id
           WHERE ${whereSql}
           ORDER BY du.created_at DESC
           LIMIT $${uParams.length - 1} OFFSET $${uParams.length}`,
          uParams,
        );
        const teamMap = new Map(allTeams.map((t: any) => [t.id, t]));
        uploads = feedRes.rows.map((u: any) => {
          const t = teamMap.get(u.team_id);
          return {
            ...u,
            team_name: t?.name ?? "",
            registration_id: t?.registration_id ?? "",
            category_id: t?.category_id,
            slot_code: t?.slot_code ?? null,
            location_code: t?.location_code ?? null,
            mentor_name: u.mentor_name || t?.mentor_name || null,
          };
        });
      }

      return {
        teams: allTeams,
        cell_counts: countsRes.rows,
        uploads,
        total_uploads: totalUploads,
        page,
        pages: Math.max(1, Math.ceil(totalUploads / pageSize)),
      };
    }

    case "register_visitor": {
      const ed = parseEdition(args.edition_year);
      const visitorType = args.visitor_type === "EXPERT" ? "EXPERT" : "GENERAL";
      const subtype = visitorType === "EXPERT" ? (args.expert_subtype === "SCHOOL" ? "SCHOOL" : "TECHNICAL") : null;
      const fullName = String(args.full_name ?? "").trim();
      const mobile = String(args.mobile ?? "").trim();
      const organization = visitorType === "EXPERT" ? String(args.organization ?? "").trim() : null;
      const email = visitorType === "EXPERT" ? String(args.email ?? "").trim().toLowerCase() : null;
      const studentCount = visitorType === "EXPERT" && subtype === "SCHOOL" ? Number(args.student_count ?? 1) : null;

      if (fullName.length < 2) throw new Error("Full name is required");
      if (!/^\+?[0-9][0-9 -]{6,16}$/.test(mobile)) throw new Error("Enter a valid mobile number");
      if (visitorType === "EXPERT" && (!organization || organization.length < 2)) {
        throw new Error(subtype === "SCHOOL" ? "School name is required" : "Office or company name is required");
      }
      if (visitorType === "EXPERT" && (!email || !/^\S+@\S+\.\S+$/.test(email))) {
        throw new Error("Valid email is required for expert visitors");
      }

      const seqRes = await db.query(`SELECT nextval('public.visitor_code_seq')::text AS seq`);
      const prefix = visitorType === "EXPERT" ? "EXP" : "VIS";
      const visitorCode = `TM${String(ed).slice(-2)}-${prefix}-${seqRes.rows[0].seq.padStart(4, "0")}`;

      const ins = await db.query(
        `INSERT INTO public.visitors (edition_year, visitor_code, visitor_type, expert_subtype, full_name, organization, student_count, email, mobile)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
        [ed, visitorCode, visitorType, subtype, fullName, organization, studentCount, email, mobile],
      );
      if (email && process.env.SEND_VISITOR_EMAIL === "true") {
        await deliverEmail(
          email,
          `TechManjari ${ed} Visitor Pass – ${visitorCode}`,
          "visitor_pass",
          [
            `Hello ${fullName},`,
            `Thank you for registering as an Expert Visitor for TechManjari ${ed}.`,
            `Your Visitor ID is ${visitorCode}.`,
          ],
          { label: "Open Visitor Registration", url: `${appUrl}/visitor-register` },
        );
      }
      return ins.rows[0];
    }

    case "tpo_list_visitors": {
      if (role !== "tpo") throw new Error("Only the TPO can view visitors");
      const ed = parseEdition(args.p_edition);
      const res = await db.query(`SELECT * FROM public.visitors WHERE edition_year = $1 ORDER BY created_at DESC LIMIT 500`, [ed]);
      return res.rows;
    }

    case "tpo_visitors_query": {
      if (role !== "tpo") throw new Error("Only the TPO can view visitors");
      const ed = parseEdition(args.p_edition);
      const page = Math.max(1, Number(args.p_page || 1));
      const pageSize = Math.min(200, Math.max(1, Number(args.p_page_size || 25)));
      const typeFilter = String(args.p_type || "all");
      const search = String(args.p_search || "").trim().toLowerCase();

      const statsRes = await db.query(
        `SELECT
           count(*)::int AS total,
           count(*) FILTER (WHERE visitor_type = 'EXPERT' AND expert_subtype = 'TECHNICAL')::int AS tech_count,
           count(*) FILTER (WHERE visitor_type = 'EXPERT' AND expert_subtype = 'SCHOOL')::int AS school_count,
           coalesce(sum(student_count) FILTER (WHERE visitor_type = 'EXPERT' AND expert_subtype = 'SCHOOL'), 0)::int AS school_students,
           count(*) FILTER (WHERE visitor_type = 'GENERAL')::int AS general_count,
           (count(*) + coalesce(sum(student_count) FILTER (WHERE visitor_type = 'EXPERT' AND expert_subtype = 'SCHOOL'), 0))::int AS total_with_students,
           count(*) FILTER (WHERE checked_in_at IS NOT NULL)::int AS checked_in_count
         FROM public.visitors WHERE edition_year = $1`,
        [ed],
      );

      const where: string[] = [`edition_year = $1`];
      const params: any[] = [ed];
      if (typeFilter === "EXPERT_TECH") where.push(`visitor_type = 'EXPERT' AND expert_subtype = 'TECHNICAL'`);
      else if (typeFilter === "EXPERT_SCHOOL") where.push(`visitor_type = 'EXPERT' AND expert_subtype = 'SCHOOL'`);
      else if (typeFilter === "GENERAL") where.push(`visitor_type = 'GENERAL'`);
      if (search) {
        params.push(`%${search}%`);
        const p = `$${params.length}`;
        where.push(`(lower(full_name) LIKE ${p} OR lower(visitor_code) LIKE ${p} OR lower(coalesce(organization, '')) LIKE ${p} OR lower(mobile) LIKE ${p} OR lower(coalesce(email, '')) LIKE ${p})`);
      }

      const whereSql = where.join(" AND ");
      const cntRes = await db.query(`SELECT count(*)::int AS c FROM public.visitors WHERE ${whereSql}`, params);
      const total = cntRes.rows[0].c as number;
      const offset = (page - 1) * pageSize;
      params.push(pageSize, offset);
      const rowsRes = await db.query(
        `SELECT * FROM public.visitors WHERE ${whereSql} ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      );

      return {
        rows: rowsRes.rows,
        total,
        page,
        pages: Math.max(1, Math.ceil(total / pageSize)),
        stats: statsRes.rows[0],
      };
    }

    case "verify_visitor_pass": {
      const raw = String(args.p_code ?? "").trim();
      const match = raw.match(/TM\d{2}-(?:EXP|VIS)-\d+/i);
      const code = (match ? match[0] : raw.split("|")[0].split("/").pop() || "").trim().toUpperCase();
      if (!code) return { valid: false };
      const r = await db.query(`SELECT * FROM public.visitors WHERE upper(visitor_code) = $1 LIMIT 1`, [code]);
      const v = r.rows[0];
      if (!v) return { valid: false };
      return {
        valid: true,
        visitor: {
          id: v.id,
          edition_year: v.edition_year,
          visitor_code: v.visitor_code,
          visitor_type: v.visitor_type,
          expert_subtype: v.expert_subtype,
          full_name: v.full_name,
          organization: v.organization,
          student_count: v.student_count,
          checked_in_at: v.checked_in_at,
          check_in_count: v.check_in_count ?? 0,
          created_at: v.created_at,
          ...(role === "tpo" ? { email: v.email, mobile: v.mobile } : {}),
        },
      };
    }

    case "tpo_checkin_visitor": {
      if (role !== "tpo") throw new Error("Only the TPO / Gate staff can mark gate check-in");
      const raw = String(args.p_code ?? "").trim();
      const match = raw.match(/TM\d{2}-(?:EXP|VIS)-\d+/i);
      const code = (match ? match[0] : raw.split("|")[0].split("/").pop() || "").trim().toUpperCase();
      if (!code) throw new Error("Enter or scan a valid Visitor Pass ID");
      const r = await db.query(
        `UPDATE public.visitors
         SET checked_in_at = coalesce(checked_in_at, now()),
             check_in_count = coalesce(check_in_count, 0) + 1
         WHERE upper(visitor_code) = $1
         RETURNING *`,
        [code],
      );
      if (r.rowCount === 0) throw new Error(`Pass "${code}" not found in registry`);
      return r.rows[0];
    }

    case "tpo_visitors_export_chunk": {
      if (role !== "tpo") throw new Error("Only the TPO can export visitors");
      const ed = parseEdition(args.p_edition);
      const offset = Math.max(0, Number(args.p_offset || 0));
      const limit = Math.min(2000, Math.max(1, Number(args.p_limit || 2000)));
      const typeFilter = String(args.p_type || "all");
      const search = String(args.p_search || "").trim().toLowerCase();

      const where: string[] = [`edition_year = $1`];
      const params: any[] = [ed];
      if (typeFilter === "EXPERT_TECH") where.push(`visitor_type = 'EXPERT' AND expert_subtype = 'TECHNICAL'`);
      else if (typeFilter === "EXPERT_SCHOOL") where.push(`visitor_type = 'EXPERT' AND expert_subtype = 'SCHOOL'`);
      else if (typeFilter === "GENERAL") where.push(`visitor_type = 'GENERAL'`);
      if (search) {
        params.push(`%${search}%`);
        const p = `$${params.length}`;
        where.push(`(lower(full_name) LIKE ${p} OR lower(visitor_code) LIKE ${p} OR lower(coalesce(organization, '')) LIKE ${p} OR lower(mobile) LIKE ${p} OR lower(coalesce(email, '')) LIKE ${p})`);
      }
      params.push(limit, offset);
      const rowsRes = await db.query(
        `SELECT * FROM public.visitors WHERE ${where.join(" AND ")} ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      );
      return rowsRes.rows;
    }

    case "tpo_create_judge": {
      if (role !== "tpo" || !caller) throw new Error("Only the TPO can create judges");
      const ed = parseEdition(args.p_edition);
      const fullName = String(args.p_full_name ?? "").trim();
      const email = String(args.p_email ?? "").trim().toLowerCase();
      const categoryId = Number(args.p_category_id);
      if (fullName.length < 2) throw new Error("Judge name is required");
      if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Enter a valid email");
      if (![1, 2, 3, 4].includes(categoryId)) throw new Error("Select a valid category");

      const dup = await db.query(`SELECT id FROM public.users WHERE lower(email) = $1`, [email]);
      if (dup.rowCount && dup.rowCount > 0) throw new Error(`An account with email ${email} already exists`);

      const tempPassword = generateTempPassword();
      const hash = await bcrypt.hash(tempPassword, 10);
      const catName = CATEGORIES.find((c) => c.id === categoryId)?.name ?? "";

      const client = await db.connect();
      let judge: any;
      try {
        await client.query("BEGIN");
        const uRes = await client.query(
          `INSERT INTO public.users (email, password_hash, full_name, role_id, phone, is_active, must_change_password, activated_at)
           VALUES ($1, $2, $3, 4, $4, true, true, now()) RETURNING id`,
          [email, hash, fullName, args.p_phone ? String(args.p_phone).trim() : null],
        );
        const jRes = await client.query(
          `INSERT INTO public.judges (user_id, edition_year, full_name, email, phone, organization, designation, category_id, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
          [
            uRes.rows[0].id,
            ed,
            fullName,
            email,
            args.p_phone ? String(args.p_phone).trim() : null,
            args.p_organization ? String(args.p_organization).trim() : null,
            args.p_designation ? String(args.p_designation).trim() : null,
            categoryId,
            caller.id,
          ],
        );
        judge = jRes.rows[0];
        await client.query("COMMIT");
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }

      const emailRes = await deliverEmail(
        email,
        `TechManjari ${ed} – Judge Portal Invitation`,
        "judge_credentials",
        [
          `Hello ${fullName},`,
          `You have been invited as a Judge for TechManjari ${ed} (${catName} category).`,
          `Sign-in email: ${email}`,
          `One-time passcode: ${tempPassword}`,
          "You will be prompted to set your personal password on first sign-in.",
        ],
        { label: "Open Judge Portal", url: `${appUrl}/login` },
      );

      return { judge, temp_password: tempPassword, email_sent: emailRes.sent };
    }

    case "tpo_set_judge_allocations": {
      if (role !== "tpo") throw new Error("Only the TPO can allocate judges");
      const judgeId = String(args.p_judge_id ?? "");
      const slotIds: string[] = Array.isArray(args.p_slot_ids) ? args.p_slot_ids : [];
      const teamIds: string[] = Array.isArray(args.p_team_ids) ? args.p_team_ids : [];

      const jRes = await db.query(`SELECT * FROM public.judges WHERE id = $1`, [judgeId]);
      const judge = jRes.rows[0];
      if (!judge) throw new Error("Judge not found");

      if (slotIds.length > 0) {
        const sChk = await db.query(
          `SELECT id, code, category_id, edition_year FROM public.slots WHERE id = ANY($1::uuid[])`,
          [slotIds],
        );
        for (const s of sChk.rows) {
          if (Number(s.edition_year) !== Number(judge.edition_year)) throw new Error(`Slot ${s.code} is not in edition ${judge.edition_year}`);
          if (Number(s.category_id) !== Number(judge.category_id)) throw new Error(`Slot ${s.code} does not match the judge's category`);
        }
      }
      if (teamIds.length > 0) {
        const tChk = await db.query(
          `SELECT t.id, t.name, t.edition_year, pi.category_id FROM public.teams t JOIN public.project_ideas pi ON pi.id = t.project_id WHERE t.id = ANY($1::uuid[])`,
          [teamIds],
        );
        for (const t of tChk.rows) {
          if (Number(t.edition_year) !== Number(judge.edition_year)) throw new Error(`Team ${t.name} is not in edition ${judge.edition_year}`);
          if (Number(t.category_id) !== Number(judge.category_id)) throw new Error(`Team ${t.name} does not match the judge's category`);
        }
      }

      const client = await db.connect();
      try {
        await client.query("BEGIN");
        await client.query(`DELETE FROM public.judge_allocations WHERE judge_id = $1`, [judgeId]);
        for (const sid of [...new Set(slotIds)]) {
          await client.query(
            `INSERT INTO public.judge_allocations (edition_year, judge_id, allocation_type, slot_id) VALUES ($1, $2, 'SLOT', $3)`,
            [judge.edition_year, judgeId, sid],
          );
        }
        for (const tid of [...new Set(teamIds)]) {
          await client.query(
            `INSERT INTO public.judge_allocations (edition_year, judge_id, allocation_type, team_id) VALUES ($1, $2, 'TEAM', $3)`,
            [judge.edition_year, judgeId, tid],
          );
        }
        await client.query("COMMIT");
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
      return { ok: true };
    }

    case "tpo_list_judges": {
      if (role !== "tpo") throw new Error("Only the TPO can manage judges");
      const ed = parseEdition(args.p_edition);
      const [judgesRes, allocRes, posRes, scoresRes] = await Promise.all([
        db.query(
          `SELECT j.*, u.must_change_password FROM public.judges j
           JOIN public.users u ON u.id = j.user_id
           WHERE j.edition_year = $1 ORDER BY j.created_at DESC`,
          [ed],
        ),
        db.query(
          `SELECT ja.*, s.code AS slot_code, t.name AS team_name
           FROM public.judge_allocations ja
           LEFT JOIN public.slots s ON s.id = ja.slot_id
           LEFT JOIN public.teams t ON t.id = ja.team_id
           WHERE ja.edition_year = $1`,
          [ed],
        ),
        db.query(`SELECT slot_id, team_id FROM public.slot_positions WHERE edition_year = $1`, [ed]),
        db.query(`SELECT judge_id, team_id, status FROM public.scores WHERE edition_year = $1`, [ed]),
      ]);

      return judgesRes.rows.map((j: any) => {
        const allocs = allocRes.rows.filter((a: any) => a.judge_id === j.id);
        const assignedTeams = new Set<string>();
        for (const a of allocs) {
          if (a.allocation_type === "TEAM" && a.team_id) assignedTeams.add(a.team_id);
          if (a.allocation_type === "SLOT" && a.slot_id) {
            posRes.rows.filter((p: any) => p.slot_id === a.slot_id).forEach((p: any) => assignedTeams.add(p.team_id));
          }
        }
        const submittedCount = scoresRes.rows.filter((s: any) => s.judge_id === j.id && s.status === "SUBMITTED" && assignedTeams.has(s.team_id)).length;
        return {
          ...j,
          allocations: allocs,
          assigned_team_count: assignedTeams.size,
          scored_team_count: submittedCount,
        };
      });
    }

    case "tpo_toggle_judge_active": {
      if (role !== "tpo") throw new Error("Only the TPO can update judges");
      const active = Boolean(args.p_active);
      const r = await db.query(`UPDATE public.judges SET is_active = $2 WHERE id = $1 RETURNING user_id`, [args.p_judge_id, active]);
      if (r.rows[0]?.user_id) {
        await db.query(`UPDATE public.users SET is_active = $2 WHERE id = $1`, [r.rows[0].user_id, active]);
      }
      return { ok: true };
    }

    case "judge_dashboard_data": {
      if (role !== "judge" || !caller) throw new Error("Only judges can access the Judge Portal");
      const ctx = await judgeContext(caller.id);
      if (!ctx.judge) throw new Error("Judge profile not found or inactive");

      const [allocRes, teamsRes, scoresRes] = await Promise.all([
        db.query(
          `SELECT ja.*, s.code AS slot_code, s.slot_number
           FROM public.judge_allocations ja
           LEFT JOIN public.slots s ON s.id = ja.slot_id
           WHERE ja.judge_id = $1
           ORDER BY s.slot_number NULLS LAST`,
          [ctx.judge.id],
        ),
        ctx.teamIds.length
          ? db.query(`SELECT * FROM public.teams WHERE id = ANY($1::uuid[])`, [ctx.teamIds])
          : Promise.resolve({ rows: [] }),
        db.query(`SELECT * FROM public.scores WHERE judge_id = $1`, [ctx.judge.id]),
      ]);
      const teams = await hydrateTeams(teamsRes.rows);
      return {
        judge: ctx.judge,
        allocations: allocRes.rows,
        teams,
        scores: scoresRes.rows,
      };
    }

    case "judge_save_score": {
      if (role !== "judge" || !caller) throw new Error("Only judges can submit scores");
      const ctx = await judgeContext(caller.id);
      if (!ctx.judge) throw new Error("Judge profile not found or inactive");
      const teamId = String(args.p_team_id ?? "");
      if (!ctx.teamIds.includes(teamId)) throw new Error("This team is not allocated to you");

      const existing = await db.query(`SELECT * FROM public.scores WHERE judge_id = $1 AND team_id = $2`, [ctx.judge.id, teamId]);
      if (existing.rows[0]?.is_locked) {
        throw new Error("Scores are locked after submission. Ask the TPO to unlock them if a revision is needed.");
      }

      const nums = [args.p_looks, args.p_technical, args.p_communication, args.p_innovation, args.p_impact].map(Number);
      if (nums.some((n) => Number.isNaN(n) || n < 0 || n > 10)) {
        throw new Error("Each criterion score must be between 0 and 10");
      }
      const submit = Boolean(args.p_submit);
      const status = submit ? "SUBMITTED" : "DRAFT";
      const remarks = args.p_remarks ? String(args.p_remarks).trim() : null;

      const r = await db.query(
        `INSERT INTO public.scores
           (edition_year, judge_id, team_id, looks_score, technical_score, communication_score, innovation_score, impact_score, remarks, status, is_locked, submitted_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, CASE WHEN $11 THEN now() ELSE NULL END)
         ON CONFLICT (judge_id, team_id) DO UPDATE SET
           looks_score = EXCLUDED.looks_score,
           technical_score = EXCLUDED.technical_score,
           communication_score = EXCLUDED.communication_score,
           innovation_score = EXCLUDED.innovation_score,
           impact_score = EXCLUDED.impact_score,
           remarks = EXCLUDED.remarks,
           status = EXCLUDED.status,
           is_locked = EXCLUDED.is_locked,
           submitted_at = CASE WHEN EXCLUDED.is_locked THEN COALESCE(public.scores.submitted_at, now()) ELSE NULL END
         RETURNING *`,
        [ctx.judge.edition_year, ctx.judge.id, teamId, nums[0], nums[1], nums[2], nums[3], nums[4], remarks, status, submit],
      );

      if (submit) {
        const tr = await db.query(`SELECT name FROM public.teams WHERE id = $1`, [teamId]);
        const tName = tr.rows[0]?.name ?? "Team";
        await notifyTpos("Judge score submitted", `${ctx.judge.full_name} submitted final score (${r.rows[0].total_score}/50) for ${tName}.`, "success", "/tpo/marksheet");
      }
      return r.rows[0];
    }

    case "tpo_unlock_score": {
      if (role !== "tpo" || !caller) throw new Error("Only the TPO can unlock submitted scores");
      const r = await db.query(
        `UPDATE public.scores SET is_locked = false, status = 'DRAFT', unlocked_at = now(), unlocked_by = $2
         WHERE id = $1 RETURNING *`,
        [args.p_score_id, caller.id],
      );
      if (r.rowCount === 0) throw new Error("Score record not found");
      return r.rows[0];
    }

    case "tpo_marksheet_data": {
      if (role !== "tpo") throw new Error("Only the TPO can view the Marksheet Portal");
      const ed = parseEdition(args.p_edition);
      const [teamsRes, slotsRes, judgesRes, allocRes, scoresRes] = await Promise.all([
        db.query(`SELECT * FROM public.teams WHERE edition_year = $1 AND registration_status <> 'REJECTED' ORDER BY name ASC`, [ed]),
        db.query(`SELECT * FROM public.slots WHERE edition_year = $1 AND slot_number <= 2 ORDER BY category_id, slot_number`, [ed]),
        db.query(`SELECT id, full_name, category_id, organization, designation FROM public.judges WHERE edition_year = $1`, [ed]),
        db.query(`SELECT * FROM public.judge_allocations WHERE edition_year = $1`, [ed]),
        db.query(
          `SELECT s.*, j.full_name AS judge_name
           FROM public.scores s
           JOIN public.judges j ON j.id = s.judge_id
           WHERE s.edition_year = $1
           ORDER BY s.updated_at DESC`,
          [ed],
        ),
      ]);
      const teams = await hydrateTeams(teamsRes.rows);
      return {
        edition_year: ed,
        teams,
        slots: slotsRes.rows,
        judges: judgesRes.rows,
        allocations: allocRes.rows,
        scores: scoresRes.rows,
      };
    }

    default:
      throw new Error(`Unknown RPC: ${fn}`);
  }
}

async function handleFunction(caller: AuthUser | null, name: string, body: any, origin: string) {
  const db = getPool();
  const appUrl = siteUrl(origin);

  if (name === "register-team") {
    const teamName = String(body.team_name ?? "").trim();
    const projectId = String(body.project_id ?? "");
    const leader = body.leader;
    const members = Array.isArray(body.members) ? body.members : [];
    if (teamName.length < 3) throw new Error("Team name must be at least 3 characters");
    if (members.length > 4) throw new Error("A team can have at most 5 members including the leader");

    const editionYear = parseEdition(body.edition_year);
    const ideaRes = await db.query(`SELECT id, title FROM public.project_ideas WHERE id = $1 AND status = 'PUBLISHED'`, [projectId]);
    if (ideaRes.rowCount === 0) throw new Error("Selected project idea is not available");
    const idea = ideaRes.rows[0];

    const alreadyTaken = await db.query(
      `SELECT 1 FROM public.teams WHERE project_id = $1 AND edition_year = $2 AND registration_status <> 'REJECTED' LIMIT 1`,
      [projectId, editionYear],
    );
    if ((alreadyTaken.rowCount ?? 0) > 0) {
      throw new Error("This project idea is already registered by another team for this edition");
    }

    const leaderEmail = String(leader.email).trim().toLowerCase();
    const token = crypto.randomBytes(24).toString("hex");
    const tempHash = await bcrypt.hash(process.env.DEMO_PASSWORD?.trim() || "ChangeMe@2026", 10);

    const client = await db.connect();
    let teamId = "";
    let registrationId = "";
    let leaderUserId = "";
    try {
      await client.query("BEGIN");
      const uRes = await client.query(
        `INSERT INTO public.users (email, password_hash, full_name, role_id, phone, must_change_password, reset_token, reset_expires_at)
         VALUES ($1, $2, $3, 2, $4, true, $5, now() + interval '7 days') RETURNING id`,
        [leaderEmail, tempHash, String(leader.full_name).trim(), String(leader.contact_number).trim(), token],
      );
      leaderUserId = uRes.rows[0].id;

      const tRes = await client.query(
        `INSERT INTO public.teams (name, project_id, leader_user_id, edition_year) VALUES ($1, $2, $3, $4) RETURNING id, registration_id`,
        [teamName, projectId, leaderUserId, editionYear],
      );
      teamId = tRes.rows[0].id;
      registrationId = tRes.rows[0].registration_id;

      const all = [leader, ...members];
      for (let i = 0; i < all.length; i++) {
        const s = all[i];
        const sr = await client.query(
          `INSERT INTO public.student_profiles (user_id, full_name, email, contact_number, class_name, semester, enrollment_number, branch, department)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
          [i === 0 ? leaderUserId : null, String(s.full_name).trim(), String(s.email).trim().toLowerCase(), String(s.contact_number).trim(), String(s.class_name).trim(), Number(s.semester), String(s.enrollment_number).trim().toUpperCase(), String(s.branch).trim(), String(s.department).trim()],
        );
        await client.query(`INSERT INTO public.team_members (team_id, student_id, is_leader) VALUES ($1, $2, $3)`, [teamId, sr.rows[0].id, i === 0]);
      }
      await client.query("COMMIT");
    } catch (e: any) {
      await client.query("ROLLBACK");
      if (e.code === "23505") {
        if (String(e.message).includes("teams_name")) throw new Error("This team name is already taken");
        if (String(e.message).includes("enrollment")) throw new Error("One of the enrollment numbers is already registered in another team");
        throw new Error("One of the emails is already registered");
      }
      throw e;
    } finally {
      client.release();
    }

    await notifyTpos("New team registered", `Team "${teamName}" (${registrationId}) registered for "${idea.title}".`, "info", `/tpo/teams/${teamId}`);
    await notifyUser(leaderUserId, "Registration received", `Team "${teamName}" (${registrationId}) is pending TPO review.`, "info", "/team");
    const emailRes = await deliverEmail(
      leaderEmail,
      `TechManjari 2027 – Activate Team Account (${teamName})`,
      "account_invite",
      [
        `Hi ${leader.full_name},`,
        `Your team "${teamName}" (${registrationId}) has been registered for "${idea.title}".`,
        "Click the button below to set your password and activate your Team Portal account.",
      ],
      { label: "Activate Team Account", url: `${appUrl}/activate?token=${token}` },
      teamId,
    );
    return { team_id: teamId, registration_id: registrationId, team_name: teamName, email_sent: emailRes.sent };
  }

  if (name === "mentor-admin") {
    if (caller?.role !== "tpo") throw new Error("Only the TPO can manage mentors");
    const action = body.action as "assign" | "resend_invite" | "set_active";

    if (action === "assign") {
      const mRes = await db.query(`SELECT * FROM public.mentor_profiles WHERE id = $1`, [body.mentor_id]);
      const tRes = await db.query(
        `SELECT t.*, pi.title AS project_title, u.email AS leader_email, u.full_name AS leader_name
         FROM public.teams t JOIN public.project_ideas pi ON pi.id = t.project_id
         LEFT JOIN public.users u ON u.id = t.leader_user_id WHERE t.id = $1`,
        [body.team_id],
      );
      const mentor = mRes.rows[0];
      const team = tRes.rows[0];
      if (!mentor || !team) throw new Error("Team or mentor not found");
      if (team.registration_status !== "APPROVED") throw new Error("Approve the team registration before assigning a mentor");
      if (!mentor.is_active) throw new Error("Cannot assign an inactive mentor");

      await db.query(`UPDATE public.mentor_assignments SET status = 'REASSIGNED', ended_at = now() WHERE team_id = $1 AND status = 'ACTIVE'`, [team.id]);
      await db.query(`INSERT INTO public.mentor_assignments (team_id, mentor_id, assigned_by, status) VALUES ($1, $2, $3, 'ACTIVE')`, [team.id, mentor.id, caller.id]);

      let invited = false;
      let mentorUserId = mentor.user_id as string | null;
      let inviteToken: string | null = null;
      if (!mentorUserId) {
        inviteToken = crypto.randomBytes(24).toString("hex");
        const tempHash = await bcrypt.hash(process.env.DEMO_PASSWORD?.trim() || "ChangeMe@2026", 10);
        const uRes = await db.query(
          `INSERT INTO public.users (email, password_hash, full_name, role_id, phone, must_change_password, reset_token, reset_expires_at)
           VALUES ($1, $2, $3, 3, $4, true, $5, now() + interval '7 days')
           ON CONFLICT (lower(email)) DO UPDATE SET reset_token = EXCLUDED.reset_token, reset_expires_at = EXCLUDED.reset_expires_at, must_change_password = CASE WHEN public.users.activated_at IS NULL THEN true ELSE public.users.must_change_password END
           RETURNING id`,
          [mentor.official_email.toLowerCase(), tempHash, mentor.full_name, mentor.contact_number, inviteToken],
        );
        mentorUserId = uRes.rows[0].id;
        await db.query(`UPDATE public.mentor_profiles SET user_id = $2, account_status = 'INVITED', invited_at = now() WHERE id = $1`, [mentor.id, mentorUserId]);
        invited = true;
      }

      await notifyUser(mentorUserId, "New team assigned", `You have been assigned to mentor "${team.name}" – ${team.project_title}.`, "info", `/mentor/projects/${team.id}`);
      await notifyUser(team.leader_user_id, "Mentor assigned", `${mentor.full_name} has been assigned as your team mentor.`, "success", "/team/mentor");

      const emailRes = inviteToken
        ? await deliverEmail(
            mentor.official_email,
            "TechManjari 2027 – Mentor Portal Setup",
            "account_invite",
            [
              `Hello ${mentor.full_name},`,
              `You have been added as a faculty mentor for TechManjari 2027 and assigned to team "${team.name}" (${team.project_title}).`,
              "Use the link below to set your password and access the Mentor Portal.",
            ],
            { label: "Set Mentor Password", url: `${appUrl}/activate?token=${inviteToken}` },
            team.id,
          )
        : await deliverEmail(
            mentor.official_email,
            `TechManjari 2027 – New Team Assigned (${team.name})`,
            "mentor_assigned_mentor",
            [`Hello ${mentor.full_name},`, `You have been assigned to mentor "${team.name}" working on "${team.project_title}" for TechManjari 2027.`],
            { label: "Open Mentor Portal", url: `${appUrl}/mentor` },
            team.id,
          );
      return { ok: true, invited, email_sent: emailRes.sent, email_error: emailRes.error };
    }

    const mRes = await db.query(`SELECT * FROM public.mentor_profiles WHERE id = $1`, [body.mentor_id]);
    const mentor = mRes.rows[0];
    if (!mentor) throw new Error("Mentor not found");

    if (action === "resend_invite") {
      if (mentor.account_status === "ACTIVE") throw new Error("This mentor has already activated their account");
      if (!mentor.is_active) throw new Error("Activate the mentor first");
      const inviteToken = crypto.randomBytes(24).toString("hex");
      const tempHash = await bcrypt.hash(process.env.DEMO_PASSWORD?.trim() || "ChangeMe@2026", 10);
      let mentorUserId = mentor.user_id as string | null;
      if (!mentorUserId) {
        const uRes = await db.query(
          `INSERT INTO public.users (email, password_hash, full_name, role_id, phone, must_change_password, reset_token, reset_expires_at)
           VALUES ($1, $2, $3, 3, $4, true, $5, now() + interval '7 days')
           ON CONFLICT (lower(email)) DO UPDATE SET reset_token = EXCLUDED.reset_token, reset_expires_at = EXCLUDED.reset_expires_at, must_change_password = CASE WHEN public.users.activated_at IS NULL THEN true ELSE public.users.must_change_password END
           RETURNING id`,
          [mentor.official_email.toLowerCase(), tempHash, mentor.full_name, mentor.contact_number, inviteToken],
        );
        mentorUserId = uRes.rows[0].id;
      } else {
        await db.query(`UPDATE public.users SET reset_token = $2, reset_expires_at = now() + interval '7 days', must_change_password = CASE WHEN activated_at IS NULL THEN true ELSE must_change_password END WHERE id = $1`, [mentorUserId, inviteToken]);
      }
      await db.query(`UPDATE public.mentor_profiles SET user_id = $2, account_status = 'INVITED', invited_at = now() WHERE id = $1`, [mentor.id, mentorUserId]);

      const emailRes = await deliverEmail(
        mentor.official_email,
        "TechManjari 2027 – Mentor Portal Setup",
        "account_invite",
        [
          `Hello ${mentor.full_name},`,
          "You have been invited to the TechManjari 2027 Mentor Portal.",
          "Use the link below to set your password and complete your account setup.",
        ],
        { label: "Set Mentor Password", url: `${appUrl}/activate?token=${inviteToken}` },
      );
      return { ok: true, email_sent: emailRes.sent, email_error: emailRes.error };
    }

    if (action === "set_active") {
      const active = Boolean(body.active);
      await db.query(`UPDATE public.mentor_profiles SET is_active = $2 WHERE id = $1`, [mentor.id, active]);
      if (mentor.user_id) {
        await db.query(`UPDATE public.users SET is_active = $2 WHERE id = $1`, [mentor.user_id, active]);
      }
      return { ok: true };
    }
  }

  if (name === "process-email-queue") {
    const smtp = getSmtpConfig();
    const queued = await db.query(`SELECT * FROM public.email_logs WHERE status = 'QUEUED' ORDER BY created_at ASC LIMIT 25`);
    let sent = 0, failed = 0, skipped = 0;
    for (const row of queued.rows) {
      if (!smtp.configured) {
        await db.query(`UPDATE public.email_logs SET status = 'SKIPPED', error = 'SMTP_USER / SMTP_PASS not configured' WHERE id = $1`, [row.id]);
        skipped++;
        continue;
      }
      try {
        const p = row.payload ?? {};
        const { html, text } = renderEmailHtml(row.subject, Array.isArray(p.lines) ? p.lines : [row.subject], p.cta, String(row.template ?? ""));
        const info = await sendSmtpMail(smtp, row.to_email, row.subject, html, text);
        await db.query(`UPDATE public.email_logs SET status = 'SENT', provider_id = $2, sent_at = now(), error = NULL WHERE id = $1`, [row.id, info.messageId ?? null]);
        sent++;
      } catch (e) {
        await db.query(`UPDATE public.email_logs SET status = 'FAILED', error = $2 WHERE id = $1`, [row.id, (e instanceof Error ? e.message : String(e)).slice(0, 500)]);
        failed++;
      }
    }
    return { sent, failed, skipped };
  }

  throw new Error(`Unknown function: ${name}`);
}

export async function handleNeonApiRequest(
  pathname: string,
  method: string,
  headers: Record<string, string | string[] | undefined>,
  body: any,
  origin: string,
): Promise<{ status: number; body: unknown }> {
  const cleanPath = pathname.replace(/^\/api\/neon/, "") || "/";

  if (cleanPath === "/status" && method === "GET") {
    const smtp = getSmtpConfig();
    const r2 = getR2Config();
    const cld = getCloudinaryConfig();
    return {
      status: 200,
      body: {
        neonConfigured: Boolean(process.env.DATABASE_URL?.trim()),
        emailConfigured: smtp.configured,
        r2Configured: r2.configured,
        cloudinaryConfigured: cld.configured,
        categories: CATEGORIES.length,
      },
    };
  }

  if (!process.env.DATABASE_URL?.trim()) {
    return { status: 503, body: { error: "DATABASE_URL is not configured" } };
  }

  try {
    const caller = await resolveCaller(headers);

    if (cleanPath === "/auth/session" && method === "GET") {
      return { status: 200, body: { user: caller } };
    }

    if (cleanPath === "/auth/signin" && method === "POST") {
      const email = String(body?.email ?? "").trim().toLowerCase();
      const password = String(body?.password ?? "");
      const res = await getPool().query(
        `SELECT u.*, r.name AS role FROM public.users u JOIN public.roles r ON r.id = u.role_id WHERE lower(u.email) = $1`,
        [email],
      );
      const u = res.rows[0];
      if (!u || !(await bcrypt.compare(password, u.password_hash))) {
        return { status: 401, body: { error: "Invalid login credentials" } };
      }
      const role = ROLE_BY_ID[u.role_id];
      const token = signToken({ id: u.id, email: u.email, role });
      return {
        status: 200,
        body: {
          token,
          user: { id: u.id, email: u.email, full_name: u.full_name, phone: u.phone, is_active: u.is_active, must_change_password: Boolean(u.must_change_password), activated_at: u.activated_at, created_at: u.created_at, role },
        },
      };
    }

    if (cleanPath === "/auth/update-password" && method === "POST") {
      if (!caller) return { status: 401, body: { error: "Not authenticated" } };
      const hash = await bcrypt.hash(String(body?.password ?? ""), 10);
      await getPool().query(`UPDATE public.users SET password_hash = $2, must_change_password = false, activated_at = COALESCE(activated_at, now()) WHERE id = $1`, [caller.id, hash]);
      return { status: 200, body: { ok: true } };
    }

    if (cleanPath === "/auth/forgot-password" && method === "POST") {
      const email = String(body?.email ?? "").trim().toLowerCase();
      const res = await getPool().query(`SELECT id, full_name FROM public.users WHERE lower(email) = $1 AND is_active = true`, [email]);
      if (res.rows[0]) {
        const token = crypto.randomBytes(24).toString("hex");
        await getPool().query(`UPDATE public.users SET reset_token = $2, reset_expires_at = now() + interval '1 hour' WHERE id = $1`, [res.rows[0].id, token]);
        await deliverEmail(
          email,
          "TechManjari 2027 – Password Reset",
          "password_reset",
          [`Hi ${res.rows[0].full_name},`, "Click the button below to set a new password. This link expires in 1 hour."],
          { label: "Reset Password", url: `${siteUrl(origin)}/reset-password?token=${token}` },
        );
      }
      return { status: 200, body: { ok: true } };
    }

    if (cleanPath === "/auth/activate-token" && method === "POST") {
      const token = String(body?.token ?? "").trim();
      const password = String(body?.password ?? "");
      if (!token || password.length < 8) return { status: 400, body: { error: "Invalid or expired activation link" } };
      const res = await getPool().query(
        `SELECT u.*, r.name AS role FROM public.users u JOIN public.roles r ON r.id = u.role_id
         WHERE u.reset_token = $1 AND u.reset_expires_at > now()`,
        [token],
      );
      const u = res.rows[0];
      if (!u) return { status: 400, body: { error: "This secure link has already been used or has expired." } };
      const hash = await bcrypt.hash(password, 10);
      await getPool().query(
        `UPDATE public.users SET password_hash = $2, must_change_password = false, activated_at = COALESCE(activated_at, now()), reset_token = NULL, reset_expires_at = NULL WHERE id = $1`,
        [u.id, hash],
      );
      if (u.role === "mentor") {
        await getPool().query(`UPDATE public.mentor_profiles SET account_status = 'ACTIVE' WHERE user_id = $1`, [u.id]);
      }
      const authJwt = signToken({ id: u.id, email: u.email, role: u.role });
      return {
        status: 200,
        body: {
          token: authJwt,
          user: { id: u.id, email: u.email, full_name: u.full_name, phone: u.phone, is_active: u.is_active, activated_at: u.activated_at ?? new Date().toISOString(), created_at: u.created_at, role: u.role },
        },
      };
    }

    if (cleanPath === "/query" && method === "POST") {
      return await handleQuery(caller, body);
    }

    if (cleanPath === "/rpc" && method === "POST") {
      const data = await handleRpc(caller, String(body?.fn ?? ""), body?.args ?? {}, origin);
      return { status: 200, body: { data, error: null } };
    }

    if (cleanPath === "/function" && method === "POST") {
      const data = await handleFunction(caller, String(body?.name ?? ""), body?.body ?? {}, origin);
      return { status: 200, body: { data, error: null } };
    }

    return { status: 404, body: { error: "Not found" } };
  } catch (err: any) {
    return { status: 400, body: { error: err?.message ?? String(err) } };
  }
}
