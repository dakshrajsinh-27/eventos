import crypto from "node:crypto";

export interface R2Config {
  configured: boolean;
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicUrl: string;
}

export function getR2Config(): R2Config {
  const accountId = process.env.R2_ACCOUNT_ID?.trim() || "";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() || "";
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() || "";
  const bucket = process.env.R2_BUCKET_NAME?.trim() || "techmanjari-uploads";
  const publicUrl = (process.env.R2_PUBLIC_URL?.trim() || "").replace(/\/$/, "");
  const configured = Boolean(accountId && accessKeyId && secretAccessKey && bucket && publicUrl);
  return { configured, accountId, accessKeyId, secretAccessKey, bucket, publicUrl };
}

function hmac(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function sha256Hex(data: string): string {
  return crypto.createHash("sha256").update(data, "utf8").digest("hex");
}

function encodeRfc3986(str: string): string {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** Generates a standard AWS SigV4 presigned PUT URL for Cloudflare R2 (zero SDK dependencies). */
export function createR2PresignedPut(objectKey: string, expiresSeconds = 300): { uploadUrl: string; publicUrl: string } {
  const cfg = getR2Config();
  if (!cfg.configured) throw new Error("Cloudflare R2 is not configured");

  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const cleanKey = objectKey.replace(/^\/+/, "");
  const encodedKey = cleanKey.split("/").map(encodeRfc3986).join("/");
  const canonicalUri = `/${encodeRfc3986(cfg.bucket)}/${encodedKey}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;

  const params: [string, string][] = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${cfg.accessKeyId}/${credentialScope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(expiresSeconds)],
    ["X-Amz-SignedHeaders", "host"],
  ];
  params.sort((a, b) => a[0].localeCompare(b[0]));
  const canonicalQuery = params.map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`).join("&");

  const canonicalHeaders = `host:${host}\n`;
  const canonicalRequest = ["PUT", canonicalUri, canonicalQuery, canonicalHeaders, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, credentialScope, sha256Hex(canonicalRequest)].join("\n");

  const kDate = hmac(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, "auto");
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");

  const uploadUrl = `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
  const publicUrl = `${cfg.publicUrl}/${encodedKey}`;
  return { uploadUrl, publicUrl };
}

/** Uploads a base64 data URL directly from the server to Cloudflare R2 using the presigned PUT URL. */
export async function uploadDataUrlToR2(dataUrl: string, objectKey: string): Promise<string> {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) throw new Error("Invalid image data URL");
  const contentType = match[1];
  const buffer = Buffer.from(match[2], "base64");
  const { uploadUrl, publicUrl } = createR2PresignedPut(objectKey, 300);

  const resp = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: buffer,
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    throw new Error(`R2 upload failed (${resp.status}): ${errText.slice(0, 200)}`);
  }
  return publicUrl;
}

// ============================================================================
// Cloudinary Support (Free tier, NO credit card required, CORS-enabled by default)
// ============================================================================

export interface CloudinaryConfig {
  configured: boolean;
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  uploadPreset: string;
}

export function getCloudinaryConfig(): CloudinaryConfig {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() || "";
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim() || "";
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim() || "";
  const uploadPreset = process.env.CLOUDINARY_UPLOAD_PRESET?.trim() || "";
  return {
    configured: Boolean(cloudName && (uploadPreset || (apiKey && apiSecret))),
    cloudName,
    apiKey,
    apiSecret,
    uploadPreset,
  };
}

export function createCloudinarySignedParams(folder: string) {
  const cfg = getCloudinaryConfig();
  if (!cfg.configured) throw new Error("Cloudinary is not configured");
  const uploadUrl = `https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/upload`;
  if (cfg.uploadPreset) {
    return {
      uploadUrl,
      fields: {
        upload_preset: cfg.uploadPreset,
        folder,
      } as Record<string, string>,
    };
  }
  const timestamp = Math.floor(Date.now() / 1000);
  const toSign = `folder=${folder}&timestamp=${timestamp}${cfg.apiSecret}`;
  const signature = crypto.createHash("sha1").update(toSign, "utf8").digest("hex");
  return {
    uploadUrl,
    fields: {
      api_key: cfg.apiKey,
      timestamp: String(timestamp),
      folder,
      signature,
    } as Record<string, string>,
  };
}

export async function uploadDataUrlToCloudinary(dataUrl: string, folder: string): Promise<string> {
  const { uploadUrl, fields } = createCloudinarySignedParams(folder);
  const form = new FormData();
  form.append("file", dataUrl);
  for (const [k, v] of Object.entries(fields)) {
    form.append(k, v);
  }

  const resp = await fetch(uploadUrl, { method: "POST", body: form });
  const json = (await resp.json().catch(() => ({}))) as { secure_url?: string; error?: { message?: string } };
  if (!resp.ok || !json.secure_url) {
    throw new Error(json.error?.message || `Cloudinary upload failed (${resp.status})`);
  }
  return json.secure_url;
}
