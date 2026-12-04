import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const EMAIL_FROM = Deno.env.get("EMAIL_FROM") ?? "Innovate Hub <onboarding@resend.dev>";
export const SITE_URL = (Deno.env.get("SITE_URL") ?? "http://localhost:5173").replace(/\/$/, "");

type Payload = Record<string, unknown>;

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!
  );

function layout(title: string, body: string, cta?: { label: string; url: string }) {
  const button = cta
    ? `<p style="margin:28px 0"><a href="${esc(cta.url)}" style="background:#2563EB;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block">${esc(cta.label)}</a></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#F8FAFC;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0f172a">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
  <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0">
    <tr><td style="background:#14213D;padding:20px 28px;color:#fff;font-size:18px;font-weight:700">
      <span style="color:#14B8A6">&#9679;</span> INNOVATE HUB</td></tr>
    <tr><td style="padding:28px">
      <h1 style="font-size:20px;margin:0 0 16px">${esc(title)}</h1>
      <div style="font-size:15px;line-height:1.6;color:#334155">${body}</div>
      ${button}
    </td></tr>
    <tr><td style="padding:16px 28px;background:#f1f5f9;font-size:12px;color:#64748b">
      This is an automated message from Innovate Hub. Please do not reply.</td></tr>
  </table></td></tr></table></body></html>`;
}

const p = (s: string) => `<p style="margin:0 0 12px">${s}</p>`;

/** Renders a template from the email_logs outbox. */
export function renderTemplate(template: string, d: Payload): { html: string; text: string } {
  let title = "Innovate Hub update";
  let body = "";
  let cta: { label: string; url: string } | undefined;
  const decision = String(d.decision ?? d.status ?? "");

  switch (template) {
    case "registration_received":
      title = "Registration received";
      body = p(`Hi ${esc(d.leader_name)},`) +
        p(`Your team <b>${esc(d.team_name)}</b> has registered for <b>${esc(d.project_title)}</b>.`) +
        p(`Registration ID: <b>${esc(d.registration_id)}</b>. Status: <b>PENDING</b> review by the TPO.`) +
        p("You will receive a separate email with a secure link to activate your Team Portal account.");
      break;
    case "registration_decision":
      title = decision === "APPROVED" ? "Registration approved" : "Registration rejected";
      body = p(`Hi ${esc(d.leader_name)},`) +
        p(`Your team <b>${esc(d.team_name)}</b> (${esc(d.registration_id)}) was <b>${esc(decision.toLowerCase())}</b> by the TPO.`) +
        (d.note ? p(`Note: ${esc(d.note)}`) : "");
      cta = { label: "Open Team Portal", url: `${SITE_URL}/team` };
      break;
    case "member_request_decision":
      title = d.approved ? "Additional members approved" : "Additional member request rejected";
      body = p(`Hi ${esc(d.leader_name)},`) +
        p(d.approved
          ? `You may now add <b>${esc(d.count)}</b> more member(s) to <b>${esc(d.team_name)}</b>.`
          : `Your request to add ${esc(d.count)} member(s) to <b>${esc(d.team_name)}</b> was rejected.`) +
        (d.note ? p(`Note: ${esc(d.note)}`) : "");
      cta = { label: "View request", url: `${SITE_URL}/team/member-request` };
      break;
    case "mentor_assigned_team":
      title = "Your mentor has been assigned";
      body = p(`Hi ${esc(d.leader_name)},`) +
        p(`<b>${esc(d.mentor_name)}</b> (${esc(d.mentor_designation)}) will mentor <b>${esc(d.team_name)}</b>.`) +
        p(`Contact: ${esc(d.mentor_email)}`);
      cta = { label: "View mentor details", url: `${SITE_URL}/team/mentor` };
      break;
    case "mentor_assigned_mentor":
      title = "New team assigned";
      body = p(`Hello ${esc(d.mentor_name)},`) +
        p(`You have been assigned to mentor <b>${esc(d.team_name)}</b> (${esc(d.registration_id)}) working on <b>${esc(d.project_title)}</b>.`);
      cta = { label: "Open Mentor Portal", url: `${SITE_URL}/mentor` };
      break;
    case "suggestion_added":
      title = "New suggestion from your mentor";
      body = p(`Hi ${esc(d.leader_name)},`) +
        p(`${esc(d.mentor_name)} shared a new suggestion for <b>${esc(d.team_name)}</b>: “${esc(d.title)}”.`);
      cta = { label: "Read suggestion", url: `${SITE_URL}/team/updates` };
      break;
    case "review_scheduled":
      title = "Project review scheduled";
      body = p(`Hi ${esc(d.leader_name)},`) +
        p(`${esc(d.mentor_name)} scheduled a <b>${esc(d.type)}</b> review for <b>${esc(d.team_name)}</b>.`) +
        p(`<b>${esc(d.date)}</b> at <b>${esc(d.time)}</b>`) +
        (d.description ? p(esc(d.description)) : "");
      cta = { label: "View schedule", url: `${SITE_URL}/team/schedule` };
      break;
    case "review_feedback":
      title = "Modifications requested";
      body = p(`Hi ${esc(d.leader_name)},`) +
        p(`${esc(d.mentor_name)} reviewed <b>${esc(d.team_name)}</b> and requested modifications.`) +
        p(`<b>Comments:</b> ${esc(d.comments)}`) +
        (d.improvements ? p(`<b>Required improvements:</b> ${esc(d.improvements)}`) : "");
      cta = { label: "View feedback", url: `${SITE_URL}/team/updates` };
      break;
    case "mentor_accepted":
      title = "Your mentor accepted the project";
      body = p(`Hi ${esc(d.leader_name)},`) +
        p(`${esc(d.mentor_name)} accepted <b>${esc(d.project_title)}</b>. It is now <b>pending final approval</b> from the TPO.`);
      cta = { label: "Track status", url: `${SITE_URL}/team/project` };
      break;
    case "awaiting_final":
      title = "Project awaiting final approval";
      body = p(`${esc(d.mentor_name)} accepted <b>${esc(d.project_title)}</b> by team <b>${esc(d.team_name)}</b>.`);
      cta = { label: "Review now", url: `${SITE_URL}/tpo/final-approvals` };
      break;
    case "final_decision": {
      const label = decision === "APPROVED" ? "Final approval granted"
        : decision === "REJECTED" ? "Project rejected" : "Modifications requested by TPO";
      title = label;
      body = p(`Hi ${esc(d.name)},`) +
        p(`The TPO's decision on <b>${esc(d.project_title)}</b> (team ${esc(d.team_name)}): <b>${esc(label)}</b>.`) +
        (d.comments ? p(`Comments: ${esc(d.comments)}`) : "");
      break;
    }
    case "account_invite":
      title = d.role === "mentor" ? "Activate your Mentor Portal account" : "Activate your Team Portal account";
      body = p(`Hello ${esc(d.name)},`) +
        p(d.role === "mentor"
          ? `You have been added as a mentor on Innovate Hub${d.team_name ? ` and assigned to team <b>${esc(d.team_name)}</b>` : ""}.`
          : `Your team <b>${esc(d.team_name)}</b> is registered. Set your password to access the Team Portal.`) +
        p("Click the button below to set your password. The link is single-use and expires automatically.") +
        p(`<span style="font-size:13px;color:#64748b">If you did not expect this email you can ignore it.</span>`);
      cta = { label: "Set my password", url: String(d.link) };
      break;
    default:
      body = p(esc(JSON.stringify(d)));
  }
  const text = body.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&") + (cta ? `\n\n${cta.label}: ${cta.url}` : "");
  return { html: layout(title, body, cta), text };
}

export async function sendViaResend(to: string, subject: string, html: string, text: string) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject, html, text }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.message ?? `Resend error ${res.status}`);
  return body?.id as string | undefined;
}

/** Sends every queued email in the outbox. Safe to call concurrently. */
export async function processEmailQueue(admin: SupabaseClient, limit = 25) {
  const { data: batch, error } = await admin.rpc("claim_email_batch", { p_limit: limit });
  if (error) throw error;
  let sent = 0, failed = 0, skipped = 0;
  for (const row of batch ?? []) {
    if (!RESEND_API_KEY) {
      await admin.from("email_logs").update({ status: "SKIPPED", error: "RESEND_API_KEY not configured" }).eq("id", row.id);
      skipped++;
      continue;
    }
    try {
      const { html, text } = renderTemplate(row.template, row.payload ?? {});
      const id = await sendViaResend(row.to_email, row.subject, html, text);
      await admin.from("email_logs").update({ status: "SENT", provider_id: id, sent_at: new Date().toISOString(), error: null }).eq("id", row.id);
      sent++;
    } catch (e) {
      await admin.from("email_logs").update({ status: "FAILED", error: String((e as Error).message).slice(0, 500) }).eq("id", row.id);
      failed++;
    }
  }
  return { sent, failed, skipped };
}

/**
 * Creates (or re-uses) an auth account and emails a secure, single-use
 * password-setup link. No password is ever generated or emailed.
 *  - With RESEND_API_KEY: link generated via Admin API, branded email sent via Resend.
 *  - Without: falls back to Supabase Auth's built-in invite mailer.
 */
export async function inviteAccount(
  admin: SupabaseClient,
  opts: { email: string; name: string; role: "team_leader" | "mentor"; teamName?: string; teamId?: string },
): Promise<{ userId: string }> {
  const redirectTo = `${SITE_URL}/activate`;
  const meta = { full_name: opts.name, app_role: opts.role };
  const subject = opts.role === "mentor" ? "Activate your Innovate Hub mentor account" : "Activate your Innovate Hub team account";

  const log = (status: string, error?: string) =>
    admin.from("email_logs").insert({
      to_email: opts.email.toLowerCase(), subject, template: "account_invite",
      payload: { name: opts.name, role: opts.role, team_name: opts.teamName ?? null }, // link intentionally not stored
      status, error: error ?? null, related_team_id: opts.teamId ?? null, attempts: 1,
      sent_at: status === "SENT" ? new Date().toISOString() : null,
    });

  if (!RESEND_API_KEY) {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(opts.email, { redirectTo, data: meta });
    if (error && /already/i.test(error.message)) {
      // account exists but was never activated – send a password-setup (recovery) link instead
      const existing = await findAuthUser(admin, opts.email);
      if (!existing) throw error;
      const r = await admin.auth.resetPasswordForEmail(opts.email, { redirectTo });
      if (r.error) throw r.error;
      await log("SENT", "sent via Supabase Auth mailer (recovery)");
      return { userId: existing };
    }
    if (error || !data.user) throw error ?? new Error("Invite failed");
    await log("SENT", "sent via Supabase Auth mailer");
    return { userId: data.user.id };
  }

  let link: string | undefined;
  let userId: string | undefined;
  const invite = await admin.auth.admin.generateLink({ type: "invite", email: opts.email, options: { redirectTo, data: meta } });
  if (invite.error && /already/i.test(invite.error.message)) {
    const rec = await admin.auth.admin.generateLink({ type: "recovery", email: opts.email, options: { redirectTo } });
    if (rec.error) throw rec.error;
    link = rec.data.properties?.action_link;
    userId = rec.data.user?.id;
  } else if (invite.error) {
    throw invite.error;
  } else {
    link = invite.data.properties?.action_link;
    userId = invite.data.user?.id;
  }
  if (!link || !userId) throw new Error("Could not generate activation link");

  const { html, text } = renderTemplate("account_invite", {
    name: opts.name, role: opts.role, team_name: opts.teamName, link,
  });
  try {
    await sendViaResend(opts.email, subject, html, text);
    await log("SENT");
  } catch (e) {
    await log("FAILED", String((e as Error).message));
    throw new Error("Account created but the activation email could not be sent: " + (e as Error).message);
  }
  return { userId };
}

async function findAuthUser(admin: SupabaseClient, email: string): Promise<string | null> {
  const { data } = await admin.from("users").select("id").ilike("email", email).maybeSingle();
  if (data?.id) return data.id;
  // fall back to scanning auth users (small installations)
  for (let page = 1; page <= 10; page++) {
    const { data: list } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    const hit = list?.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (hit) return hit.id;
    if (!list || list.users.length < 200) break;
  }
  return null;
}
