/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createLocalSupabaseClient } from "@/lib/localBackend";
import { createNeonClient } from "@/lib/neonClient";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

const isPlaceholder =
  !url ||
  !anonKey ||
  url.includes("YOUR-PROJECT-REF") ||
  anonKey.includes("your-anon-or-publishable-key");

export const isSupabaseConfigured = !isPlaceholder;

export type BackendMode = "supabase" | "neon" | "local";
export interface BackendStatus {
  mode: BackendMode;
  emailConfigured: boolean;
}

let resolvedStatus: BackendStatus | null = isSupabaseConfigured ? { mode: "supabase", emailConfigured: true } : null;
let statusPromise: Promise<BackendStatus> | null = null;
const neonClient = createNeonClient();
const localClient = createLocalSupabaseClient();

export async function getBackendStatus(): Promise<BackendStatus> {
  if (resolvedStatus) return resolvedStatus;
  if (statusPromise) return statusPromise;
  statusPromise = (async () => {
    if (typeof window !== "undefined" && typeof fetch === "function" && window.location?.protocol?.startsWith("http")) {
      try {
        const res = await fetch("/api/neon/status");
        if (res.ok) {
          const json = (await res.json()) as { neonConfigured?: boolean; emailConfigured?: boolean };
          if (json.neonConfigured) {
            resolvedStatus = { mode: "neon", emailConfigured: Boolean(json.emailConfigured) };
            return resolvedStatus;
          }
        }
      } catch { /* fall back to local */ }
    }
    resolvedStatus = { mode: "local", emailConfigured: false };
    return resolvedStatus;
  })();
  return statusPromise;
}

async function activeClient(): Promise<any> {
  const s = await getBackendStatus();
  return s.mode === "neon" ? neonClient : localClient;
}

function createAdaptiveQuery(table: string) {
  const ops: ((q: any) => any)[] = [];
  const builder: any = {
    select(columns?: string, opts?: any) { ops.push((q) => q.select(columns, opts)); return builder; },
    insert(values: any) { ops.push((q) => q.insert(values)); return builder; },
    update(values: any) { ops.push((q) => q.update(values)); return builder; },
    delete() { ops.push((q) => q.delete()); return builder; },
    eq(col: string, val: any) { ops.push((q) => q.eq(col, val)); return builder; },
    neq(col: string, val: any) { ops.push((q) => q.neq(col, val)); return builder; },
    gte(col: string, val: any) { ops.push((q) => q.gte(col, val)); return builder; },
    order(col: string, opts?: any) { ops.push((q) => q.order(col, opts)); return builder; },
    limit(n: number) { ops.push((q) => q.limit(n)); return builder; },
    maybeSingle() { ops.push((q) => q.maybeSingle()); return builder; },
    then(onfulfilled?: any, onrejected?: any) {
      return activeClient()
        .then((c) => {
          let q = c.from(table);
          for (const fn of ops) q = fn(q);
          return q;
        })
        .then(onfulfilled, onrejected);
    },
  };
  return builder;
}

function createAdaptiveClient() {
  return {
    auth: {
      async getSession() { return (await activeClient()).auth.getSession(); },
      onAuthStateChange(cb: any) {
        const sub1 = neonClient.auth.onAuthStateChange(cb);
        const sub2 = localClient.auth.onAuthStateChange(cb);
        return {
          data: {
            subscription: {
              unsubscribe() {
                sub1.data.subscription.unsubscribe();
                sub2.data.subscription.unsubscribe();
              },
            },
          },
        };
      },
      async signInWithPassword(creds: { email: string; password: string }) {
        return (await activeClient()).auth.signInWithPassword(creds);
      },
      async signOut() { return (await activeClient()).auth.signOut(); },
      async updateUser(attrs: { password?: string }) { return (await activeClient()).auth.updateUser(attrs); },
      async resetPasswordForEmail(email: string, opts?: any) {
        return (await activeClient()).auth.resetPasswordForEmail(email, opts);
      },
    },
    from(table: string) {
      return createAdaptiveQuery(table);
    },
    async rpc<T = unknown>(fn: string, args?: Record<string, unknown>) {
      return (await activeClient()).rpc(fn, args) as { data: T | null; error: any };
    },
    functions: {
      async invoke(name: string, opts?: { body?: Record<string, any> }) {
        return (await activeClient()).functions.invoke(name, opts);
      },
    },
    channel(name: string) {
      return localClient.channel(name);
    },
    async removeChannel(ch: any) {
      return localClient.removeChannel(ch);
    },
  };
}

// Only the public anon/publishable key is ever used in the browser.
export const supabase = (
  isSupabaseConfigured
    ? createClient(url!, anonKey!, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      })
    : createAdaptiveClient()
) as unknown as SupabaseClient;

/** Calls a Postgres function and throws a readable Error on failure. */
export async function rpc<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

/** Calls an Edge Function and surfaces its { error } body as an Error. */
export async function callFunction<T = unknown>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let message = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === "function") {
      try {
        const parsed = await ctx.clone().json();
        if (parsed?.error) message = parsed.error;
      } catch {
        /* keep default */
      }
    }
    throw new Error(message);
  }
  if (data && typeof data === "object" && "error" in data) throw new Error(String((data as { error: string }).error));
  return data as T;
}

/** Delivers emails queued by the last workflow action (fire-and-forget). */
export function flushEmails() {
  supabase.functions.invoke("process-email-queue", { body: {} }).catch(() => undefined);
}
