// TPO-only endpoint for mentor account operations that need the Admin API:
//   assign        – assign a mentor to a team (invites the mentor if new)
//   resend_invite – email a fresh password-setup link
//   set_active    – activate / deactivate a mentor (also bans the auth user)
import { z } from "npm:zod@3";
import { adminClient, HttpError, requireCaller, userClient } from "../_shared/clients.ts";
import { corsHeaders, errorResponse, json, messageOf } from "../_shared/http.ts";
import { inviteAccount, processEmailQueue } from "../_shared/email.ts";

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("assign"), team_id: z.string().uuid(), mentor_id: z.string().uuid() }),
  z.object({ action: z.literal("resend_invite"), mentor_id: z.string().uuid() }),
  z.object({ action: z.literal("set_active"), mentor_id: z.string().uuid(), active: z.boolean() }),
]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return errorResponse("Method not allowed", 405);

  const admin = adminClient();
  try {
    const caller = await requireCaller(req, admin);
    if (caller.role !== "tpo") throw new HttpError(403, "Only the TPO can manage mentors");

    const parsed = body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return errorResponse(parsed.error.issues[0].message);
    const input = parsed.data;

    if (input.action === "assign") {
      // run as the caller so tpo_assign_mentor() performs its own role check
      const { data, error } = await userClient(req).rpc("tpo_assign_mentor", {
        p_team: input.team_id, p_mentor: input.mentor_id,
      });
      if (error) throw new HttpError(400, messageOf(error));
      let invited = false;
      if (data.needs_invite) {
        const { userId } = await inviteAccount(admin, {
          email: data.official_email, name: data.full_name, role: "mentor",
          teamName: data.team_name, teamId: input.team_id,
        });
        const link = await admin.rpc("link_mentor_account", { p_mentor: input.mentor_id, p_user: userId });
        if (link.error) throw link.error;
        // in-app notification waiting for them after activation
        await admin.from("notifications").insert({
          user_id: userId, title: "New team assigned",
          message: `You have been assigned to mentor "${data.team_name}" – ${data.project_title}.`,
          type: "info", link: `/mentor/projects/${input.team_id}`,
        });
        invited = true;
      }
      await processEmailQueue(admin).catch((e) => console.error("email queue", e));
      return json({ ok: true, invited });
    }

    const { data: mentor, error: mErr } = await admin
      .from("mentor_profiles").select("*").eq("id", input.mentor_id).maybeSingle();
    if (mErr || !mentor) throw new HttpError(404, "Mentor not found");

    if (input.action === "resend_invite") {
      if (mentor.account_status === "ACTIVE") throw new HttpError(400, "This mentor has already activated their account");
      if (!mentor.is_active) throw new HttpError(400, "Activate the mentor first");
      const { userId } = await inviteAccount(admin, { email: mentor.official_email, name: mentor.full_name, role: "mentor" });
      if (!mentor.user_id) {
        const link = await admin.rpc("link_mentor_account", { p_mentor: mentor.id, p_user: userId });
        if (link.error) throw link.error;
      } else {
        await admin.from("mentor_profiles").update({ account_status: "INVITED", invited_at: new Date().toISOString() }).eq("id", mentor.id);
      }
      return json({ ok: true });
    }

    // set_active
    const { data: userId, error } = await admin.rpc("set_mentor_active", { p_mentor: mentor.id, p_active: input.active });
    if (error) throw error;
    if (userId) {
      const ban = await admin.auth.admin.updateUserById(userId, { ban_duration: input.active ? "none" : "876000h" });
      if (ban.error) throw ban.error;
    }
    return json({ ok: true });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return errorResponse(messageOf(e), status);
  }
});
