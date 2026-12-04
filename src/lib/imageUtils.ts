/** Reads and compresses a browser File into a JPEG data URL (max 960px, ~60-90KB) for fast upload. */
export async function compressImageToDataUrl(file: File, maxDim = 960, quality = 0.76): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Only image files (PNG, JPG, WebP) are supported");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Image file is too large (max 10 MB)");
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read image file"));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Invalid image data"));
    el.src = rawDataUrl;
  });

  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const scale = Math.min(maxDim / width, maxDim / height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return rawDataUrl;
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", quality);
}

/** Converts a base64 data URL into a Blob for direct PUT upload to Cloudflare R2. */
export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(",");
  const mime = header.match(/data:([^;]+);/)?.[1] || "image/jpeg";
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return new Blob([bytes.buffer], { type: mime });
}
