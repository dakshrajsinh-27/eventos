import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import dotenv from "dotenv";
import { handleNeonApiRequest } from "./server/neonHandler.js";

const DB_FILE = path.resolve(__dirname, "data/local-db.json");

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

function localApiPlugin(): Plugin {
  return {
    name: "innovate-hub-local-api",
    configureServer(server) {
      server.middlewares.use("/api/neon", async (req, res, next) => {
        try {
          dotenv.config({ path: path.resolve(__dirname, ".env"), override: true });
          const rawUrl = req.originalUrl || req.url || "/api/neon/status";
          const pathname = new URL(rawUrl, "http://localhost").pathname;
          const body = req.method && !["GET", "HEAD"].includes(req.method)
            ? JSON.parse((await readBody(req)) || "{}")
            : undefined;
          const origin = `http://${req.headers.host || "localhost:5173"}`;
          const result = await handleNeonApiRequest(pathname, req.method || "GET", req.headers, body, origin);
          return sendJson(res, result.status, result.body);
        } catch (err) {
          return sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
        }
      });

      server.middlewares.use("/api/local-db", async (req, res, next) => {
        try {
          if (req.method === "GET") {
            if (!fs.existsSync(DB_FILE)) return sendJson(res, 200, { db: null });
            const raw = fs.readFileSync(DB_FILE, "utf8");
            return sendJson(res, 200, { db: JSON.parse(raw) });
          }
          if (req.method === "POST") {
            const raw = await readBody(req);
            const parsed = JSON.parse(raw || "{}") as { db?: unknown };
            if (!parsed || typeof parsed.db !== "object" || parsed.db === null) {
              return sendJson(res, 400, { error: "Invalid database payload" });
            }
            fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
            fs.writeFileSync(DB_FILE, JSON.stringify(parsed.db, null, 2), "utf8");
            return sendJson(res, 200, { ok: true });
          }
          if (req.method === "DELETE") {
            if (fs.existsSync(DB_FILE)) fs.unlinkSync(DB_FILE);
            return sendJson(res, 200, { ok: true });
          }
          next();
        } catch (err) {
          sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
        }
      });

      server.middlewares.use("/api/local-email", async (req, res, next) => {
        if (req.method !== "POST") return next();
        try {
          dotenv.config({ path: path.resolve(__dirname, ".env"), override: true });
          const apiKey = process.env.RESEND_API_KEY?.trim();
          const from = process.env.EMAIL_FROM?.trim() || "Innovate Hub <onboarding@resend.dev>";
          const payload = JSON.parse((await readBody(req)) || "{}") as {
            to?: string;
            subject?: string;
            html?: string;
            text?: string;
          };
          if (!payload.to || !payload.subject) {
            return sendJson(res, 400, { sent: false, error: "Missing recipient or subject" });
          }
          if (!apiKey || apiKey.startsWith("re_xxxx")) {
            return sendJson(res, 200, {
              sent: false,
              skipped: true,
              reason: "RESEND_API_KEY not configured in .env (email logged locally)",
            });
          }
          const resp = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from,
              to: [payload.to],
              subject: payload.subject,
              html: payload.html || `<p>${payload.text ?? ""}</p>`,
              text: payload.text || "",
            }),
          });
          const data = (await resp.json().catch(() => ({}))) as { id?: string; message?: string };
          if (!resp.ok) {
            return sendJson(res, 200, {
              sent: false,
              error: data.message || `Resend HTTP ${resp.status}`,
            });
          }
          return sendJson(res, 200, { sent: true, id: data.id });
        } catch (err) {
          return sendJson(res, 200, {
            sent: false,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localApiPlugin()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  server: {
    watch: {
      ignored: ["**/data/**"],
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          charts: ["recharts"],
          supabase: ["@supabase/supabase-js"],
        },
      },
    },
  },
});
