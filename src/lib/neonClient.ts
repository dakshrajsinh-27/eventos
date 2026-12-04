/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Session, User } from "@supabase/supabase-js";
import type { AppUser } from "@/types/database";

const NEON_SESSION_KEY = "innovate_hub_neon_session_v1";

type AuthListener = (event: string, session: Session | null) => void;
const authListeners = new Set<AuthListener>();

interface StoredNeonSession {
  token: string;
  user: AppUser;
}

function readStored(): StoredNeonSession | null {
  try {
    const raw = window.localStorage.getItem(NEON_SESSION_KEY);
    return raw ? (JSON.parse(raw) as StoredNeonSession) : null;
  } catch {
    return null;
  }
}

function writeStored(val: StoredNeonSession | null) {
  try {
    if (val) window.localStorage.setItem(NEON_SESSION_KEY, JSON.stringify(val));
    else window.localStorage.removeItem(NEON_SESSION_KEY);
  } catch { /* ignore */ }
}

function toSupabaseSession(s: StoredNeonSession): Session {
  const user: User = {
    id: s.user.id,
    app_metadata: { role: s.user.role },
    user_metadata: { full_name: s.user.full_name },
    aud: "authenticated",
    created_at: s.user.created_at,
    email: s.user.email,
  };
  return {
    access_token: s.token,
    refresh_token: s.token,
    expires_in: 3600 * 24 * 7,
    expires_at: Math.floor(Date.now() / 1000) + 3600 * 24 * 7,
    token_type: "bearer",
    user,
  };
}

function emitAuth(event: string, session: Session | null) {
  authListeners.forEach((cb) => {
    try { cb(event, session); } catch { /* ignore */ }
  });
}

async function apiPost<T = any>(path: string, body: unknown): Promise<T> {
  const stored = readStored();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (stored?.token) headers.Authorization = `Bearer ${stored.token}`;
  const res = await fetch(`/api/neon${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || `Request failed (${res.status})`);
  return json as T;
}

export async function activateNeonToken(token: string, password: string): Promise<AppUser> {
  const res = await apiPost<{ token: string; user: AppUser }>("/auth/activate-token", { token, password });
  const stored: StoredNeonSession = { token: res.token, user: res.user };
  writeStored(stored);
  emitAuth("SIGNED_IN", toSupabaseSession(stored));
  return res.user;
}

class NeonQueryBuilder {
  private op: "select" | "insert" | "update" | "delete" = "select";
  private selectSpec = "*";
  private selectOpts: { count?: string; head?: boolean } = {};
  private payload: any = null;
  private filters: { col: string; type: "eq" | "neq" | "gte"; val: any }[] = [];
  private orders: { col: string; ascending: boolean }[] = [];
  private limitVal: number | null = null;
  private singleMode: "none" | "maybeSingle" = "none";

  constructor(private table: string) {}

  select(columns = "*", opts: { count?: string; head?: boolean } = {}) {
    if (this.op === "select") {
      this.selectSpec = columns;
      this.selectOpts = opts;
    } else {
      this.selectSpec = columns;
    }
    return this;
  }

  insert(values: any) {
    this.op = "insert";
    this.payload = values;
    return this;
  }

  update(values: any) {
    this.op = "update";
    this.payload = values;
    return this;
  }

  delete() {
    this.op = "delete";
    return this;
  }

  eq(col: string, val: any) {
    this.filters.push({ col, type: "eq", val });
    return this;
  }

  neq(col: string, val: any) {
    this.filters.push({ col, type: "neq", val });
    return this;
  }

  gte(col: string, val: any) {
    this.filters.push({ col, type: "gte", val });
    return this;
  }

  order(col: string, opts: { ascending?: boolean } = {}) {
    this.orders.push({ col, ascending: opts.ascending ?? true });
    return this;
  }

  limit(n: number) {
    this.limitVal = n;
    return this;
  }

  maybeSingle() {
    this.singleMode = "maybeSingle";
    return this;
  }

  private async execute(): Promise<{ data: any; error: any; count?: number | null }> {
    try {
      return await apiPost("/query", {
        table: this.table,
        op: this.op,
        select: this.selectSpec,
        selectOpts: this.selectOpts,
        payload: this.payload,
        filters: this.filters,
        orders: this.orders,
        limit: this.limitVal,
        singleMode: this.singleMode,
      });
    } catch (e) {
      return { data: null, error: { message: e instanceof Error ? e.message : String(e) } };
    }
  }

  then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: { data: any; error: any; count?: number | null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

export function createNeonClient() {
  return {
    auth: {
      async getSession() {
        const stored = readStored();
        if (!stored) return { data: { session: null }, error: null };
        try {
          const res = await fetch("/api/neon/auth/session", {
            headers: { Authorization: `Bearer ${stored.token}` },
          });
          if (res.ok) {
            const json = (await res.json()) as { user: AppUser | null };
            if (!json.user) {
              writeStored(null);
              return { data: { session: null }, error: null };
            }
            const updated = { token: stored.token, user: json.user };
            writeStored(updated);
            return { data: { session: toSupabaseSession(updated) }, error: null };
          }
        } catch { /* fall back to stored */ }
        return { data: { session: toSupabaseSession(stored) }, error: null };
      },
      onAuthStateChange(callback: AuthListener) {
        authListeners.add(callback);
        return { data: { subscription: { unsubscribe: () => authListeners.delete(callback) } } };
      },
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        try {
          const res = await apiPost<{ token: string; user: AppUser }>("/auth/signin", { email, password });
          const stored = { token: res.token, user: res.user };
          writeStored(stored);
          const session = toSupabaseSession(stored);
          emitAuth("SIGNED_IN", session);
          return { data: { user: session.user, session }, error: null };
        } catch (e) {
          return { data: { user: null, session: null }, error: { message: e instanceof Error ? e.message : String(e) } };
        }
      },
      async signOut() {
        writeStored(null);
        emitAuth("SIGNED_OUT", null);
        return { error: null };
      },
      async updateUser({ password }: { password?: string }) {
        try {
          await apiPost("/auth/update-password", { password });
          const stored = readStored();
          return { data: { user: stored ? toSupabaseSession(stored).user : null }, error: null };
        } catch (e) {
          return { data: { user: null }, error: { message: e instanceof Error ? e.message : String(e) } };
        }
      },
      async resetPasswordForEmail(email: string) {
        try {
          await apiPost("/auth/forgot-password", { email });
          return { data: {}, error: null };
        } catch (e) {
          return { data: {}, error: { message: e instanceof Error ? e.message : String(e) } };
        }
      },
    },
    from(table: string) {
      return new NeonQueryBuilder(table);
    },
    async rpc<T = unknown>(fn: string, args?: Record<string, unknown>) {
      try {
        const res = await apiPost<{ data: T; error: any }>("/rpc", { fn, args });
        return res;
      } catch (e) {
        return { data: null, error: { message: e instanceof Error ? e.message : String(e) } };
      }
    },
    functions: {
      async invoke(name: string, opts?: { body?: Record<string, any> }) {
        try {
          const res = await apiPost<{ data: any; error: any }>("/function", { name, body: opts?.body ?? {} });
          return res;
        } catch (e) {
          return { data: null, error: { message: e instanceof Error ? e.message : String(e) } };
        }
      },
    },
    channel() {
      const ch = { on: () => ch, subscribe: () => ch };
      return ch;
    },
    async removeChannel() {
      return "ok";
    },
  };
}
