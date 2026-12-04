// Public endpoint: registers a student team, then emails the team leader
// a secure activation link. Runs with the service role; validates input
// with Zod and again inside the register_team() SQL function.
import { z } from "npm:zod@3";
import { adminClient } from "../_shared/clients.ts";
import { corsHeaders, errorResponse, json, messageOf } from "../_shared/http.ts";
import { inviteAccount, processEmailQueue } from "../_shared/email.ts";

const student = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  contact_number: z.string().trim().regex(/^\+?[0-9][0-9 -]{6,16}$/, "Invalid contact number"),
  class_name: z.string().trim().min(1).max(40),
  semester: z.coerce.number().int().min(1).max(10),
  enrollment_number: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{6,20}$/, "Enrollment number must be 6–20 letters/digits"),
  branch: z.string().trim().min(2).max(80),
  department: z.string().trim().min(2).max(80),
});

const body = z.object({
  team_name: z.string().trim().min(3).max(80),
  project_id: z.string().uuid(),
  leader: student,
  members: z.array(student).max(4, "A team can have at most 5 members including the leader"),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return errorResponse("Method not allowed", 405);

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return errorResponse(`${issue.path.join(".")}: ${issue.message}`);
  }
  const input = parsed.data;
  const admin = adminClient();

  // 1. create team + members atomically (all business rules enforced in SQL)
  const { data: rows, error } = await admin.rpc("register_team", { p: input });
  if (error) return errorResponse(messageOf(error));
  const { team_id, registration_id } = rows[0];

  // 2. create the leader's auth account and email a password-setup link
  try {
    const { userId } = await inviteAccount(admin, {
      email: input.leader.email,
      name: input.leader.full_name,
      role: "team_leader",
      teamName: input.team_name,
      teamId: team_id,
    });
    const link = await admin.rpc("link_team_leader", { p_team: team_id, p_user: userId });
    if (link.error) throw link.error;
  } catch (e) {
    // roll back so the student can retry with a corrected email
    await admin.from("teams").delete().eq("id", team_id);
    return errorResponse("Could not create the team leader account: " + messageOf(e), 500);
  }

  // 3. deliver queued confirmation emails (best effort)
  await processEmailQueue(admin).catch((e) => console.error("email queue", e));

  return json({ team_id, registration_id, team_name: input.team_name });
});
