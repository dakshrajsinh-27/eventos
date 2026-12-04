import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

/** Service-role client. Bypasses RLS – server side only. */
export function adminClient(): SupabaseClient {
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Client acting as the caller, so auth.uid() and RLS apply inside RPCs. */
export function userClient(req: Request): SupabaseClient {
  return createClient(url, anonKey, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export type CallerRole = "tpo" | "team_leader" | "mentor";

/** Verifies the bearer token and returns the caller's id + application role. */
export async function requireCaller(req: Request, admin: SupabaseClient) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) throw new HttpError(401, "Missing authorization");
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "Invalid or expired session");
  const { data: profile } = await admin
    .from("users")
    .select("id, is_active, roles(name)")
    .eq("id", data.user.id)
    .maybeSingle();
  // deno-lint-ignore no-explicit-any
  const role = (profile as any)?.roles?.name as CallerRole | undefined;
  if (!profile || !profile.is_active || !role) throw new HttpError(403, "Account is not active");
  return { id: data.user.id, role };
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
