// Sends queued transactional emails from the email_logs outbox via Resend.
// Called by the app after workflow actions and (optionally) by a cron job.
// It only delivers messages already queued by database functions, so it
// is safe to expose; it cannot be used to send arbitrary email.
import { adminClient } from "../_shared/clients.ts";
import { corsHeaders, errorResponse, json, messageOf } from "../_shared/http.ts";
import { processEmailQueue } from "../_shared/email.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const result = await processEmailQueue(adminClient(), 50);
    return json(result);
  } catch (e) {
    return errorResponse(messageOf(e), 500);
  }
});
