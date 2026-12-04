import type { IncomingMessage, ServerResponse } from "node:http";
import { handleNeonApiRequest } from "../server/neonHandler.js";

function readRawBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
) {
  try {
    const url = new URL(req.url ?? "/api/neon/status", `https://${req.headers.host ?? "localhost"}`);
    const rewrittenPath = url.searchParams.get("path");
    const pathname = rewrittenPath
      ? `/api/neon/${rewrittenPath.replace(/^\/+/, "")}`
      : url.pathname;

    let body: unknown = req.body;
    if (body === undefined && req.method && !["GET", "HEAD"].includes(req.method)) {
      const raw = await readRawBody(req);
      body = raw ? JSON.parse(raw) : {};
    } else if (typeof body === "string") {
      body = body ? JSON.parse(body) : {};
    }

    const origin = `${(req.headers["x-forwarded-proto"] as string) || "https"}://${req.headers.host ?? "localhost"}`;
    const result = await handleNeonApiRequest(pathname, req.method ?? "GET", req.headers, body, origin);

    res.statusCode = result.status;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(result.body));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
  }
}
