import { COLLEGE_NAME, EVENT_NAME } from "@/lib/constants";
import { generateQrMatrix } from "@/lib/qrCode";
import type { Visitor } from "@/types/database";

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 2 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

let cachedLogoPromise: Promise<HTMLImageElement | null> | null = null;
export function preloadEidLogo(): Promise<HTMLImageElement | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (!cachedLogoPromise) {
    cachedLogoPromise = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = "/techmanjari-logo.png";
    });
  }
  return cachedLogoPromise;
}

export function renderEidCardCanvas(visitor: Visitor, logoImg?: HTMLImageElement | null): HTMLCanvasElement {
  const width = 760;
  const height = 940;
  const stubY = 560;
  const splitX = 368;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  const isExpert = visitor.visitor_type === "EXPERT";
  const editionStr = String(visitor.edition_year || 2027);

  // Outer card clip with rounded ticket corners + side notches at stubY
  ctx.fillStyle = "#F8F7F5";
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  const r = 32;
  const nr = 18; // notch radius
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(width - r, 0);
  ctx.arcTo(width, 0, width, r, r);
  ctx.lineTo(width, stubY - nr);
  ctx.arc(width, stubY, nr, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(width, height - r);
  ctx.arcTo(width, height, width - r, height, r);
  ctx.lineTo(r, height);
  ctx.arcTo(0, height, 0, height - r, r);
  ctx.lineTo(0, stubY + nr);
  ctx.arc(0, stubY, nr, Math.PI / 2, -Math.PI / 2, true);
  ctx.lineTo(0, r);
  ctx.arcTo(0, 0, r, 0, r);
  ctx.closePath();
  ctx.clip();

  // =========================================================================
  // 1. TOP LEFT: Rule-separated info panel (Soft White / Warm Peach tint)
  // =========================================================================
  ctx.fillStyle = isExpert ? "#F8F7F5" : "#FFF6F1";
  ctx.fillRect(0, 0, splitX, stubY);

  // Brand headline
  ctx.fillStyle = "#172B65";
  ctx.font = '800 35px "Space Grotesk", "Plus Jakarta Sans", Inter, sans-serif';
  ctx.fillText(EVENT_NAME, 36, 74);

  // Orange year pill with breathing room to the right of TechManjari
  ctx.fillStyle = "#F47735";
  roundRect(ctx, 266, 44, 78, 34, 17);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 17px "JetBrains Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText(editionStr, 305, 67);
  ctx.textAlign = "left";

  // Helper to draw clean boarding-pass stacked rows (Value -> rule -> Label)
  const drawField = (value: string, label: string, y: number, accentValue = false) => {
    ctx.fillStyle = accentValue ? "#F47735" : "#172B65";
    ctx.font = '700 22px "Plus Jakarta Sans", Inter, sans-serif';
    ctx.fillText(fitText(ctx, value, splitX - 72), 36, y);

    ctx.strokeStyle = isExpert ? "#DFD8D4" : "#ECCFC2";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(36, y + 11);
    ctx.lineTo(splitX - 32, y + 11);
    ctx.stroke();

    ctx.fillStyle = "#64748B";
    ctx.font = '600 13px "Plus Jakarta Sans", Inter, sans-serif';
    ctx.fillText(label, 36, y + 30);
  };

  const passTypeLabel = isExpert
    ? visitor.expert_subtype === "SCHOOL"
      ? `School Expert (${visitor.student_count ?? 0} Students)`
      : "Technical Expert"
    : "General Exhibition Pass";

  const orgOrMobile = isExpert
    ? visitor.organization || COLLEGE_NAME
    : visitor.mobile;

  drawField(visitor.visitor_code, "Pass ID", 136, true);
  drawField(visitor.full_name, "Visitor Name", 220);
  drawField(passTypeLabel, "Pass Category", 304);
  drawField(orgOrMobile, isExpert ? (visitor.expert_subtype === "SCHOOL" ? "School / Institution" : "Company / Organization") : "Mobile Number", 388);
  drawField("Day 1 – Day 4 · GMIU", "Valid Showcase Days", 472);

  // =========================================================================
  // 2. TOP RIGHT: Full-bleed GMIU Dome + TechManjari Visual Showcase Panel
  // =========================================================================
  const panelW = width - splitX;
  const panelGrad = ctx.createLinearGradient(splitX, 0, width, stubY);
  if (isExpert) {
    panelGrad.addColorStop(0, "#172B65");
    panelGrad.addColorStop(1, "#101D46");
  } else {
    panelGrad.addColorStop(0, "#F5D9CC");
    panelGrad.addColorStop(1, "#FFB36B");
  }
  ctx.fillStyle = panelGrad;
  ctx.fillRect(splitX, 0, panelW, stubY);

  // Subtle architectural dome silhouettes (homage to GMIU campus dome)
  ctx.save();
  ctx.beginPath();
  ctx.rect(splitX, 0, panelW, stubY);
  ctx.clip();

  // Glow circle behind dome
  const glow = ctx.createRadialGradient(splitX + panelW / 2, 230, 20, splitX + panelW / 2, 230, 230);
  glow.addColorStop(0, isExpert ? "rgba(244, 119, 53, 0.35)" : "rgba(255, 255, 255, 0.55)");
  glow.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(splitX, 0, panelW, stubY);

  // Layered dome arch curves at bottom of right panel
  ctx.fillStyle = isExpert ? "rgba(244, 119, 53, 0.16)" : "rgba(23, 43, 101, 0.10)";
  ctx.beginPath();
  ctx.arc(splitX + panelW / 2, stubY + 30, 220, Math.PI, 0);
  ctx.fill();

  ctx.fillStyle = isExpert ? "rgba(255, 179, 107, 0.14)" : "rgba(23, 43, 101, 0.15)";
  ctx.beginPath();
  ctx.arc(splitX + panelW / 2, stubY + 30, 155, Math.PI, 0);
  ctx.fill();

  // Subtle decorative tech rings
  ctx.strokeStyle = isExpert ? "rgba(255,255,255,0.12)" : "rgba(23,43,101,0.14)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(splitX + panelW / 2, 240, 148, 0, Math.PI * 2);
  ctx.stroke();

  // Giant subtle vertical/background 2027 stamp on top-right
  ctx.fillStyle = isExpert ? "rgba(255,255,255,0.08)" : "rgba(23,43,101,0.09)";
  ctx.font = '800 84px "Space Grotesk", sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(editionStr, splitX + panelW / 2, 104);
  ctx.restore();

  // Official Logo card centered inside visual panel
  const logoBoxSize = 216;
  const logoX = splitX + (panelW - logoBoxSize) / 2;
  const logoY = 136;
  ctx.fillStyle = "#FFFFFF";
  roundRect(ctx, logoX, logoY, logoBoxSize, logoBoxSize, 28);
  ctx.fill();

  if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
    const pad = 16;
    ctx.drawImage(logoImg, logoX + pad, logoY + pad, logoBoxSize - pad * 2, logoBoxSize - pad * 2);
  } else {
    // Crisp vector emblem fallback if image hasn't loaded
    ctx.fillStyle = "#172B65";
    ctx.font = '800 28px "Space Grotesk", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("TECH", logoX + logoBoxSize / 2, logoY + 86);
    ctx.fillText("MANJARI", logoX + logoBoxSize / 2, logoY + 120);
    ctx.fillStyle = "#F47735";
    ctx.font = '800 40px "Space Grotesk", sans-serif';
    ctx.fillText(editionStr, logoX + logoBoxSize / 2, logoY + 168);
  }

  // Role badge pill ("EXPERT" vs "VISITOR") below logo
  const badgeLabel = isExpert ? "EXPERT PASS" : "VISITOR PASS";
  ctx.fillStyle = isExpert ? "#F47735" : "#172B65";
  roundRect(ctx, splitX + (panelW - 196) / 2, 386, 196, 44, 22);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 16px "Plus Jakarta Sans", Inter, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(badgeLabel, splitX + panelW / 2, 414);

  // College caption
  ctx.fillStyle = isExpert ? "#F5D9CC" : "#172B65";
  ctx.font = '600 13px "Plus Jakarta Sans", Inter, sans-serif';
  ctx.fillText(fitText(ctx, COLLEGE_NAME, panelW - 36), splitX + panelW / 2, 468);
  ctx.fillStyle = isExpert ? "rgba(255,255,255,0.65)" : "rgba(23,43,101,0.7)";
  ctx.font = '500 12px "Plus Jakarta Sans", Inter, sans-serif';
  ctx.fillText("Bhavnagar · Gujarat", splitX + panelW / 2, 490);
  ctx.textAlign = "left";

  // =========================================================================
  // 3. BOTTOM STUB (y = 560..940) — Giant Background Code + QR + Pill
  // =========================================================================
  if (isExpert) {
    const stubGrad = ctx.createLinearGradient(0, stubY, width, height);
    stubGrad.addColorStop(0, "#101D46");
    stubGrad.addColorStop(1, "#172B65");
    ctx.fillStyle = stubGrad;
  } else {
    const stubGrad = ctx.createLinearGradient(0, stubY, width, height);
    stubGrad.addColorStop(0, "#F5D9CC");
    stubGrad.addColorStop(1, "#FFB36B");
  }
  ctx.fillRect(0, stubY, width, height - stubY);

  // Dashed tear perforation line at stubY
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = isExpert ? "rgba(255,255,255,0.28)" : "rgba(23,43,101,0.22)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(28, stubY);
  ctx.lineTo(width - 28, stubY);
  ctx.stroke();
  ctx.restore();

  // Giant background stacked typography (matching SFO/SYD / JFK/KEF style!)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, stubY, width, height - stubY);
  ctx.clip();

  ctx.fillStyle = isExpert ? "rgba(255, 255, 255, 0.08)" : "rgba(23, 43, 101, 0.11)";
  ctx.font = '800 132px "Space Grotesk", "Plus Jakarta Sans", sans-serif';
  ctx.fillText("TECH", 28, stubY + 150);

  ctx.fillStyle = isExpert ? "rgba(244, 119, 53, 0.25)" : "rgba(244, 119, 53, 0.34)";
  ctx.font = '800 148px "Space Grotesk", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(editionStr, 28, stubY + 320);

  // Tiny center emblem pill between TECH & 2027
  ctx.fillStyle = isExpert ? "rgba(255, 179, 107, 0.28)" : "rgba(255, 255, 255, 0.55)";
  roundRect(ctx, 134, stubY + 165, 96, 30, 8);
  ctx.fill();
  ctx.fillStyle = isExpert ? "#FFB36B" : "#172B65";
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText("GMIU EXPO", 182, stubY + 184);
  ctx.textAlign = "left";
  ctx.restore();

  // Crisp QR Code on Right Side of Stub — encodes live verification URL so any phone camera verifies pass
  const baseOrigin =
    typeof window !== "undefined" && window.location?.origin?.startsWith("http")
      ? window.location.origin.replace(/\/$/, "")
      : "https://eventos-sepia-three.vercel.app";
  const qrPayload = `${baseOrigin}/verify-pass/${visitor.visitor_code}`;
  const matrix = generateQrMatrix(qrPayload);
  const qrPadSize = 236;
  const qrX = 446;
  const qrY = stubY + 42;

  ctx.fillStyle = "#FFFFFF";
  roundRect(ctx, qrX, qrY, qrPadSize, qrPadSize, 20);
  ctx.fill();

  const innerPad = 16;
  const cellSize = Math.floor((qrPadSize - innerPad * 2) / matrix.length);
  const offsetX = qrX + Math.floor((qrPadSize - cellSize * matrix.length) / 2);
  const offsetY = qrY + Math.floor((qrPadSize - cellSize * matrix.length) / 2);

  ctx.fillStyle = "#101D46";
  for (let row = 0; row < matrix.length; row++) {
    for (let col = 0; col < matrix.length; col++) {
      if (matrix[row][col]) {
        ctx.fillRect(offsetX + col * cellSize, offsetY + row * cellSize, cellSize, cellSize);
      }
    }
  }

  // Action pill below QR code (matching "Add to wallet" pill)
  const pillW = 216;
  const pillX = qrX + (qrPadSize - pillW) / 2;
  const pillY = qrY + qrPadSize + 20;
  ctx.fillStyle = isExpert ? "#F47735" : "#172B65";
  roundRect(ctx, pillX, pillY, pillW, 40, 20);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText("SCAN AT ENTRY GATE", pillX + pillW / 2, pillY + 25);
  ctx.textAlign = "left";

  ctx.restore();

  // Crisp outer ticket border following notched path
  ctx.strokeStyle = isExpert ? "rgba(23,43,101,0.22)" : "rgba(244,119,53,0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(r, 1);
  ctx.lineTo(width - r, 1);
  ctx.arcTo(width - 1, 1, width - 1, r, r);
  ctx.lineTo(width - 1, stubY - nr);
  ctx.arc(width - 1, stubY, nr, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(width - 1, height - r);
  ctx.arcTo(width - 1, height - 1, width - r, height - 1, r);
  ctx.lineTo(r, height - 1);
  ctx.arcTo(1, height - 1, 1, height - r, r);
  ctx.lineTo(1, stubY + nr);
  ctx.arc(1, stubY, nr, Math.PI / 2, -Math.PI / 2, true);
  ctx.lineTo(1, r);
  ctx.arcTo(1, 1, r, 1, r);
  ctx.closePath();
  ctx.stroke();

  return canvas;
}

export async function downloadEidPng(visitor: Visitor) {
  const logoImg = await preloadEidLogo();
  const canvas = renderEidCardCanvas(visitor, logoImg);
  const link = document.createElement("a");
  link.download = `${visitor.visitor_code}-eID.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

/** Builds a clean single-page PDF 1.4 embedding the rendered portrait e-ID ticket with zero dependencies. */
export async function downloadEidPdf(visitor: Visitor) {
  const logoImg = await preloadEidLogo();
  const canvas = renderEidCardCanvas(visitor, logoImg);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.95);
  const base64 = dataUrl.split(",")[1];
  const raw = atob(base64);
  const imgBytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) imgBytes[i] = raw.charCodeAt(i);

  const pageW = 420;
  const pageH = Math.round((pageW * canvas.height) / canvas.width); // proportional to 760x940 -> 519
  const enc = new TextEncoder();

  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let byteLen = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    parts.push(b);
    byteLen += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    parts.push(b);
    byteLen += b.length;
  };
  const startObj = (id: number) => {
    offsets[id] = byteLen;
    pushStr(`${id} 0 obj\n`);
  };

  pushStr("%PDF-1.4\n");
  startObj(1);
  pushStr("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  startObj(2);
  pushStr("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  startObj(3);
  pushStr(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);

  startObj(4);
  pushStr(`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgBytes.length} >>\nstream\n`);
  pushBytes(imgBytes);
  pushStr("\nendstream\nendobj\n");

  const contentStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  startObj(5);
  pushStr(`<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  const xrefOffset = byteLen;
  pushStr("xref\n0 6\n0000000000 65535 f \n");
  for (let i = 1; i <= 5; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  const totalBytes = new Uint8Array(byteLen);
  let pos = 0;
  for (const p of parts) {
    totalBytes.set(p, pos);
    pos += p.length;
  }
  const blob = new Blob([totalBytes.buffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${visitor.visitor_code}-eID.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? "" : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
