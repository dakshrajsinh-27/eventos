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

export function renderEidCardCanvas(visitor: Visitor): HTMLCanvasElement {
  const width = 1000;
  const height = 580;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  const isExpert = visitor.visitor_type === "EXPERT";

  // Background card
  ctx.fillStyle = isExpert ? "#0F172A" : "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  if (isExpert) {
    // Expert theme: Midnight navy + royal indigo + gold accent
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, "#14213D");
    grad.addColorStop(0.55, "#1E293B");
    grad.addColorStop(1, "#312E81");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Accent strip
    const strip = ctx.createLinearGradient(0, 0, width, 0);
    strip.addColorStop(0, "#F59E0B");
    strip.addColorStop(1, "#EC4899");
    ctx.fillStyle = strip;
    ctx.fillRect(0, 0, width, 14);
  } else {
    // General visitor theme: Crisp white + teal header
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(0, 0, width, height);
    const hdr = ctx.createLinearGradient(0, 0, width, 0);
    hdr.addColorStop(0, "#0D9488");
    hdr.addColorStop(1, "#2563EB");
    ctx.fillStyle = hdr;
    ctx.fillRect(0, 0, width, 130);
  }

  // Event Header
  ctx.fillStyle = isExpert ? "#F8FAFC" : "#FFFFFF";
  ctx.font = "800 34px Inter, Segoe UI, Arial, sans-serif";
  ctx.fillText(`${EVENT_NAME.toUpperCase()} ${visitor.edition_year}`, 48, 72);

  ctx.fillStyle = isExpert ? "#94A3B8" : "#E0F2FE";
  ctx.font = "500 18px Inter, Segoe UI, Arial, sans-serif";
  ctx.fillText(COLLEGE_NAME, 48, 104);

  // Badge pill ("EXPERT" vs "VISITOR")
  const badgeLabel = isExpert ? "EXPERT" : "VISITOR";
  ctx.fillStyle = isExpert ? "#F59E0B" : "#FFFFFF";
  roundRect(ctx, 760, 44, 192, 48, 24);
  ctx.fill();
  ctx.fillStyle = isExpert ? "#14213D" : "#0F766E";
  ctx.font = "800 20px Inter, Segoe UI, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(badgeLabel, 856, 75);
  ctx.textAlign = "left";

  // Subtype subtitle
  if (isExpert) {
    ctx.fillStyle = "#FCD34D";
    ctx.font = "700 16px Inter, Segoe UI, Arial, sans-serif";
    ctx.fillText(
      visitor.expert_subtype === "SCHOOL" ? "SCHOOL EXPERT DELEGATE" : "TECHNICAL EXPERT GUEST",
      48,
      166,
    );
  } else {
    ctx.fillStyle = "#0F766E";
    ctx.font = "700 16px Inter, Segoe UI, Arial, sans-serif";
    ctx.fillText("GENERAL EXHIBITION PASS", 48, 178);
  }

  // Visitor Name
  ctx.fillStyle = isExpert ? "#FFFFFF" : "#0F172A";
  ctx.font = "800 42px Inter, Segoe UI, Arial, sans-serif";
  const displayName = visitor.full_name.length > 26 ? `${visitor.full_name.slice(0, 25)}…` : visitor.full_name;
  ctx.fillText(displayName, 48, 240);

  // Organisation / School details for Expert
  let infoY = 292;
  if (isExpert && visitor.organization) {
    ctx.fillStyle = "#CBD5E1";
    ctx.font = "600 22px Inter, Segoe UI, Arial, sans-serif";
    const orgLabel = visitor.expert_subtype === "SCHOOL" ? `School: ${visitor.organization}` : visitor.organization;
    ctx.fillText(orgLabel.length > 42 ? `${orgLabel.slice(0, 41)}…` : orgLabel, 48, infoY);
    infoY += 40;
    if (visitor.expert_subtype === "SCHOOL" && visitor.student_count) {
      ctx.fillStyle = "#5EEAD4";
      ctx.font = "700 20px Inter, Segoe UI, Arial, sans-serif";
      ctx.fillText(`Accompanying Students: ${visitor.student_count}`, 48, infoY);
      infoY += 38;
    }
  } else {
    ctx.fillStyle = "#475569";
    ctx.font = "500 20px Inter, Segoe UI, Arial, sans-serif";
    ctx.fillText(`Mobile: ${visitor.mobile}`, 48, infoY);
    infoY += 40;
  }

  // Unique Visitor ID Box
  ctx.fillStyle = isExpert ? "rgba(255,255,255,0.09)" : "#E2E8F0";
  roundRect(ctx, 48, 410, 440, 110, 16);
  ctx.fill();
  ctx.fillStyle = isExpert ? "#94A3B8" : "#475569";
  ctx.font = "600 14px Inter, Segoe UI, Arial, sans-serif";
  ctx.fillText("VISITOR ID", 72, 444);
  ctx.fillStyle = isExpert ? "#FFFFFF" : "#0F172A";
  ctx.font = "800 32px monospace";
  ctx.fillText(visitor.visitor_code, 72, 492);

  // QR Code Box on Right
  const qrPayload = `${visitor.visitor_code}|${EVENT_NAME}-${visitor.edition_year}|${visitor.full_name}|${visitor.visitor_type}`;
  const matrix = generateQrMatrix(qrPayload);
  const qrBoxSize = 260;
  const qrX = 692;
  const qrY = 190;

  ctx.fillStyle = "#FFFFFF";
  roundRect(ctx, qrX, qrY, qrBoxSize, qrBoxSize + 44, 18);
  ctx.fill();
  if (!isExpert) {
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const padding = 20;
  const cellSize = Math.floor((qrBoxSize - padding * 2) / matrix.length);
  const offset = qrX + Math.floor((qrBoxSize - cellSize * matrix.length) / 2);
  const offsetY = qrY + padding;
  ctx.fillStyle = "#0F172A";
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix.length; c++) {
      if (matrix[r][c]) {
        ctx.fillRect(offset + c * cellSize, offsetY + r * cellSize, cellSize, cellSize);
      }
    }
  }
  ctx.fillStyle = "#475569";
  ctx.font = "600 13px monospace";
  ctx.textAlign = "center";
  ctx.fillText("SCAN AT ENTRY GATE", qrX + qrBoxSize / 2, qrY + qrBoxSize + 24);
  ctx.textAlign = "left";

  return canvas;
}

export function downloadEidPng(visitor: Visitor) {
  const canvas = renderEidCardCanvas(visitor);
  const link = document.createElement("a");
  link.download = `${visitor.visitor_code}-eID.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

/** Builds a clean single-page PDF 1.4 embedding the rendered e-ID JPEG canvas with zero dependencies. */
export function downloadEidPdf(visitor: Visitor) {
  const canvas = renderEidCardCanvas(visitor);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.95);
  const base64 = dataUrl.split(",")[1];
  const raw = atob(base64);
  const imgBytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) imgBytes[i] = raw.charCodeAt(i);

  const pageW = 600;
  const pageH = 348; // proportional to 1000x580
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
