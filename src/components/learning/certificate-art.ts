"use client";

/**
 * The certificate, drawn once and used everywhere: the small card, the full
 * view, the award scene and the downloaded file are this same drawing at
 * different sizes, so what someone downloads is exactly what they saw.
 *
 * It is an A4 page on its side, drawn in units of 1/96 inch.
 */
export const SHEET = { w: 1123, h: 794 } as const;
/** where the seal sits, so that the award scene can stamp it on */
export const SEAL = { x: SHEET.w / 2, y: 662, r: 58 } as const;

export type CertificateData = {
  recipient: string;
  subject: string;
  kind: "COURSE" | "PATH" | "OTHER";
  code: string;
  /** ISO date */
  issuedAt: string;
  score?: number | null;
  lang: "th" | "en";
};

const INK = "#0f2342";
const NAVY = "#0b2f66";
const BRAND = "#006bff";
const MUTED = "#5b6b82";
const GOLD = "#e0a03a";
const GOLD_DARK = "#a86c0b";

const words = {
  title: { th: "ใบรับรอง", en: "Certificate" },
  under: { th: "CERTIFICATE OF ACHIEVEMENT", en: "OF ACHIEVEMENT" },
  to: { th: "ขอมอบให้ไว้เพื่อแสดงว่า", en: "This is proudly presented to" },
  course: {
    th: "ได้เรียนจบหลักสูตรและผ่านแบบทดสอบหลังเรียน",
    en: "for completing the course and passing its post-test",
  },
  path: {
    th: "ได้เรียนจบเส้นทางการเรียนรู้ครบทุกขั้น",
    en: "for completing every step of the learning path",
  },
  score: { th: "คะแนนหลังเรียน", en: "Post-test score" },
  date: { th: "วันที่ออกใบรับรอง", en: "Date of issue" },
  code: { th: "เลขที่ใบรับรอง", en: "Certificate number" },
};

const family = () => getComputedStyle(document.body).fontFamily || "sans-serif";

let logo: Promise<HTMLCanvasElement | null> | null = null;
/** The white wordmark, tinted for paper. */
function loadLogo() {
  logo ??= new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext("2d")!;
      g.drawImage(img, 0, 0);
      g.globalCompositeOperation = "source-in";
      g.fillStyle = BRAND;
      g.fillRect(0, 0, c.width, c.height);
      resolve(c);
    };
    img.onerror = () => resolve(null);
    img.src = "/1moby-logo-white.png";
  });
  return logo;
}

/** Splits into at most two lines, between words; Thai has no spaces to go by. */
function wrap(g: CanvasRenderingContext2D, text: string, width: number, lang: "th" | "en") {
  if (g.measureText(text).width <= width) return [text];
  const parts =
    typeof Intl.Segmenter === "function"
      ? [...new Intl.Segmenter(lang, { granularity: "word" }).segment(text)].map((s) => s.segment)
      : text.split(/(\s+)/);
  const total = g.measureText(text).width;
  // two lines of about the same length look better than one full and one short
  const target = Math.min(width, total / 2 + 20);
  let first = "";
  let i = 0;
  while (i < parts.length && g.measureText(first + parts[i]).width <= target) first += parts[i++];
  let second = parts.slice(i).join("").trim();
  if (g.measureText(second).width > width) {
    while (second && g.measureText(`${second}…`).width > width) second = second.slice(0, -1);
    second += "…";
  }
  return [first.trim(), second].filter(Boolean);
}

/** Sets the largest size that still fits the width. */
function fit(g: CanvasRenderingContext2D, text: string, font: (px: number) => string, max: number, min: number, width: number) {
  let px = max;
  do g.font = font(px);
  while (g.measureText(text).width > width && --px > min);
  return px;
}

function spaced(g: CanvasRenderingContext2D, text: string, x: number, y: number, gap: string) {
  const c = g as CanvasRenderingContext2D & { letterSpacing?: string };
  c.letterSpacing = gap;
  g.fillText(text, x, y);
  c.letterSpacing = "0px";
}

/** Two corners of sweeping curves in the brand's blue, edged with gold. */
function corner(g: CanvasRenderingContext2D, x: number, y: number) {
  const arc = (r: number) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
  };
  const blue = g.createRadialGradient(x, y, 20, x, y, 210);
  blue.addColorStop(0, NAVY);
  blue.addColorStop(1, BRAND);
  arc(236);
  g.fillStyle = "rgba(0,107,255,.07)";
  g.fill();
  arc(206);
  g.fillStyle = "rgba(0,107,255,.12)";
  g.fill();
  arc(172);
  g.fillStyle = blue;
  g.fill();
  arc(182);
  g.strokeStyle = GOLD;
  g.lineWidth = 3;
  g.stroke();
}

/** The gold seal, drawn round (x, y). */
export function drawSeal(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.save();
  g.translate(x, y);
  // ribbon tails
  for (const side of [-1, 1]) {
    g.save();
    g.rotate(side * 0.32);
    g.beginPath();
    g.moveTo(-r * 0.24, r * 0.6);
    g.lineTo(-r * 0.24, r * 1.46);
    g.lineTo(0, r * 1.28);
    g.lineTo(r * 0.24, r * 1.46);
    g.lineTo(r * 0.24, r * 0.6);
    g.closePath();
    g.fillStyle = side < 0 ? BRAND : "#0058d6";
    g.fill();
    g.restore();
  }
  const gold = g.createLinearGradient(-r, -r, r, r);
  gold.addColorStop(0, "#fbe3a6");
  gold.addColorStop(0.45, "#eeb04a");
  gold.addColorStop(1, "#c9821b");
  // scalloped edge
  g.beginPath();
  const n = 24;
  for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2;
    const d = i % 2 ? r * 0.93 : r;
    g[i ? "lineTo" : "moveTo"](Math.cos(a) * d, Math.sin(a) * d);
  }
  g.closePath();
  g.fillStyle = gold;
  g.fill();
  const face = g.createLinearGradient(-r, r, r, -r);
  face.addColorStop(0, "#f8d78c");
  face.addColorStop(1, "#dc972c");
  g.beginPath();
  g.arc(0, 0, r * 0.78, 0, Math.PI * 2);
  g.fillStyle = face;
  g.fill();
  g.strokeStyle = "rgba(255,255,255,.75)";
  g.lineWidth = r * 0.035;
  g.stroke();
  // star
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.21 : r * 0.48;
    g[i ? "lineTo" : "moveTo"](Math.cos(a) * d, Math.sin(a) * d);
  }
  g.closePath();
  g.fillStyle = "#fff";
  g.fill();
  g.restore();
}

/**
 * Draws the sheet onto the canvas at `scale` pixels per unit. The seal can be
 * left off, for the scene that stamps it on.
 */
export async function drawCertificate(
  canvas: HTMLCanvasElement,
  data: CertificateData,
  scale: number,
  { seal = true }: { seal?: boolean } = {},
) {
  const { lang } = data;
  const fam = family();
  const font = (weight: number) => (px: number) => `${weight} ${px}px ${fam}`;
  const text = data.recipient + data.subject + words.title[lang] + words.course[lang];
  const [mark] = await Promise.all([
    loadLogo(),
    ...[400, 600, 700].map((w) => document.fonts.load(font(w)(40), text).catch(() => [])),
  ]);

  canvas.width = Math.round(SHEET.w * scale);
  canvas.height = Math.round(SHEET.h * scale);
  const g = canvas.getContext("2d");
  if (!g) return;
  g.setTransform(canvas.width / SHEET.w, 0, 0, canvas.height / SHEET.h, 0, 0);
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  const mid = SHEET.w / 2;

  // paper
  const paper = g.createLinearGradient(0, 0, SHEET.w, SHEET.h);
  paper.addColorStop(0, "#ffffff");
  paper.addColorStop(1, "#f3f8ff");
  g.fillStyle = paper;
  g.fillRect(0, 0, SHEET.w, SHEET.h);
  // fine waves, like the ground of a banknote
  g.strokeStyle = "rgba(0,107,255,.045)";
  g.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    g.beginPath();
    for (let x = 0; x <= SHEET.w; x += 12) {
      const y = 250 + i * 13 + Math.sin(x / 120 + i * 0.22) * (34 - i);
      g[x ? "lineTo" : "moveTo"](x, y);
    }
    g.stroke();
  }
  corner(g, SHEET.w + 24, -24);
  corner(g, -24, SHEET.h + 24);
  // frame
  g.strokeStyle = GOLD;
  g.lineWidth = 2;
  g.strokeRect(30, 30, SHEET.w - 60, SHEET.h - 60);
  g.strokeStyle = "rgba(11,47,102,.18)";
  g.lineWidth = 1;
  g.strokeRect(38, 38, SHEET.w - 76, SHEET.h - 76);

  if (mark) g.drawImage(mark, mid - 92, 76, 184, (184 * mark.height) / mark.width);

  g.fillStyle = NAVY;
  g.font = font(700)(62);
  g.fillText(words.title[lang], mid, 188);
  g.fillStyle = GOLD_DARK;
  g.font = font(600)(15);
  spaced(g, words.under[lang], mid + 3, 224, "6px");

  g.fillStyle = MUTED;
  g.font = font(400)(19);
  g.fillText(words.to[lang], mid, 284);

  g.fillStyle = BRAND;
  fit(g, data.recipient, font(700), 52, 26, 800);
  g.fillText(data.recipient, mid, 350);
  // a gold rule with a diamond in the middle
  const rule = g.createLinearGradient(mid - 260, 0, mid + 260, 0);
  rule.addColorStop(0, "rgba(224,160,58,0)");
  rule.addColorStop(0.5, GOLD);
  rule.addColorStop(1, "rgba(224,160,58,0)");
  g.fillStyle = rule;
  g.fillRect(mid - 260, 380, 520, 2);
  g.save();
  g.translate(mid, 381);
  g.rotate(Math.PI / 4);
  g.fillStyle = GOLD;
  g.fillRect(-5, -5, 10, 10);
  g.restore();

  g.fillStyle = MUTED;
  g.font = font(400)(19);
  g.fillText(words[data.kind === "PATH" ? "path" : "course"][lang], mid, 424);

  g.fillStyle = INK;
  g.font = font(700)(31);
  const lines = wrap(g, data.subject, 800, lang);
  lines.forEach((l, i) => g.fillText(l, mid, (lines.length > 1 ? 470 : 482) + i * 42));

  if (data.score !== undefined && data.score !== null) {
    g.fillStyle = MUTED;
    g.font = font(600)(18);
    g.fillText(`${words.score[lang]} ${data.score}%`, mid, lines.length > 1 ? 560 : 534);
  }

  const date = new Date(data.issuedAt).toLocaleDateString(lang === "th" ? "th-TH" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const column = (x: number, value: string, label: string) => {
    g.fillStyle = INK;
    fit(g, value, font(600), 20, 12, 250);
    g.fillText(value, x, 668);
    g.fillStyle = "rgba(11,47,102,.28)";
    g.fillRect(x - 115, 682, 230, 1);
    g.fillStyle = MUTED;
    g.font = font(400)(15);
    g.fillText(label, x, 706);
  };
  column(mid - 262, date, words.date[lang]);
  column(mid + 262, data.code, words.code[lang]);

  if (seal) drawSeal(g, SEAL.x, SEAL.y, SEAL.r);
}

/** One JPEG on one A4 page; a PDF this simple needs no library. */
function pdfOf(jpeg: Uint8Array, w: number, h: number): Blob {
  const page = [841.89, 595.28];
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let at = 0;
  const put = (x: string | Uint8Array) => {
    const b = typeof x === "string" ? enc.encode(x) : x;
    parts.push(b);
    at += b.length;
  };
  const object = (n: number, head: string, body?: Uint8Array) => {
    offsets[n] = at;
    put(`${n} 0 obj\n${head}\n`);
    if (body) {
      put("stream\n");
      put(body);
      put("\nendstream\n");
    }
    put("endobj\n");
  };
  const draw = enc.encode(`q ${page[0]} 0 0 ${page[1]} 0 0 cm /Im Do Q`);
  put("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  object(
    3,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page[0]} ${page[1]}] /Resources << /XObject << /Im 4 0 R >> >> /Contents 5 0 R >>`,
  );
  object(
    4,
    `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`,
    jpeg,
  );
  object(5, `<< /Length ${draw.length} >>`, draw);
  const xref = at;
  put(
    `xref\n0 6\n0000000000 65535 f \n${offsets
      .slice(1)
      .map((o) => `${String(o).padStart(10, "0")} 00000 n \n`)
      .join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
  );
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}

/** Saves this one certificate, and nothing else of the page, as a PDF. */
export async function downloadCertificate(data: CertificateData) {
  const canvas = document.createElement("canvas");
  // about 240 dots per inch on A4
  await drawCertificate(canvas, data, 2.5);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.94));
  if (!blob) throw new Error("The certificate could not be drawn.");
  const pdf = pdfOf(new Uint8Array(await blob.arrayBuffer()), canvas.width, canvas.height);
  const url = URL.createObjectURL(pdf);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${data.code}.pdf`;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
