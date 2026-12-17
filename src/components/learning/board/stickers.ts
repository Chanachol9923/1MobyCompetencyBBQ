/**
 * Stickers, drawn in a 100 by 100 box out of plain paths, so one set of shapes
 * serves the screen, the picture and the PDF, sharp at any size.
 */
type Part = { d: string; fill?: string; line?: string; w?: number };
export type Sticker = { id: string; en: string; th: string; parts: Part[] };

export const STICKERS: Sticker[] = [
  {
    id: "star",
    en: "Star",
    th: "ดาว",
    parts: [
      { d: "M50 10 61.500 35 89 38.500 69 57.500 74 85 50 71.500 26 85 31 57.500 11 38.500 38.500 35Z", fill: "#ffc928" },
      { d: "M50 10 61.500 35 89 38.500 50 50Z", fill: "#ffe07a" },
    ],
  },
  {
    id: "heart",
    en: "Heart",
    th: "หัวใจ",
    parts: [
      { d: "M50 86C20 66 10 50 10 34A21 21 0 0 1 50 26 21 21 0 0 1 90 34C90 50 80 66 50 86Z", fill: "#ff4f70" },
      { d: "M21 36a11 11 0 0 1 11-11", line: "#ffb3c1", w: 6 },
    ],
  },
  {
    id: "check",
    en: "Got it",
    th: "เข้าใจแล้ว",
    parts: [
      { d: "M50 10a40 40 0 1 0 .01 0Z", fill: "#16a05a" },
      { d: "M31 52 45 66 70 37", line: "#ffffff", w: 10 },
    ],
  },
  {
    id: "question",
    en: "Ask about this",
    th: "ไว้ถาม",
    parts: [
      { d: "M24 12H76A14 14 0 0 1 90 26V58A14 14 0 0 1 76 72H50L30 90V72H24A14 14 0 0 1 10 58V26A14 14 0 0 1 24 12Z", fill: "#006bff" },
      { d: "M40 33a10.500 10.500 0 1 1 14.500 9.800C50.500 44.500 50 46.500 50 50M50 60v.01", line: "#ffffff", w: 7 },
    ],
  },
  {
    id: "bang",
    en: "Important",
    th: "สำคัญ",
    parts: [
      { d: "M43 14a8 8 0 0 1 14 0L91 74a8 8 0 0 1-7 12H16a8 8 0 0 1-7-12Z", fill: "#f2711c" },
      { d: "M50 36V56M50 70v.01", line: "#ffffff", w: 9 },
    ],
  },
  {
    id: "bulb",
    en: "Idea",
    th: "ไอเดีย",
    parts: [
      { d: "M50 8A29 29 0 0 1 66 61C62 64 62 67 62 71H38C38 67 38 64 34 61A29 29 0 0 1 50 8Z", fill: "#ffd43b" },
      { d: "M38 76H62V84A8 8 0 0 1 54 92H46A8 8 0 0 1 38 84Z", fill: "#5b6880" },
      { d: "M42 69V48L50 54 58 48V69", line: "#e08e00", w: 4 },
      { d: "M31 36A20 20 0 0 1 43 20", line: "#fff3bf", w: 5 },
    ],
  },
  {
    id: "fire",
    en: "On fire",
    th: "ไฟลุก",
    parts: [
      { d: "M54 7C57 23 79 33 79 60A29 30 0 0 1 21 60C21 46 29 39 33 29 37 35 39 38 42 39 43 26 46 15 54 7Z", fill: "#ff6b1a" },
      { d: "M52 45C54 55 66 59 66 71A16 17 0 0 1 34 71C34 62 40 59 42 53 46 57 50 53 52 45Z", fill: "#ffd43b" },
    ],
  },
  {
    id: "flag",
    en: "Come back here",
    th: "กลับมาดูอีกที",
    parts: [
      { d: "M30 14C46 6 58 24 82 14V54C58 64 46 46 30 54Z", fill: "#e0342b" },
      { d: "M26 10V92", line: "#5b4636", w: 7 },
    ],
  },
  {
    id: "smile",
    en: "Smile",
    th: "ยิ้ม",
    parts: [
      { d: "M50 10a40 40 0 1 0 .01 0Z", fill: "#ffd43b" },
      { d: "M36 40v6M64 40v6M31 59C38 73 62 73 69 59", line: "#4a3500", w: 6 },
      { d: "M24 56h.01M76 56h.01", line: "#ff9f8a", w: 11 },
    ],
  },
  {
    id: "moby",
    en: "Moby",
    th: "โมบี้",
    parts: [
      { d: "M8 54C8 34 26 24 46 24 68 24 78 40 80 52 84 50 86 42 80 34 88 32 93 37 92 43 96 39 100 42 98 49 95 66 78 84 48 84 22 84 8 72 8 54Z", fill: "#3d9bff" },
      { d: "M10 62C24 70 46 70 58 64 62 74 54 84 44 84 24 84 12 75 10 62Z", fill: "#eaf5ff" },
      { d: "M27 49v5M47 49v5M32 59C35 62 40 62 43 59", line: "#12315c", w: 5 },
      { d: "M42 20C42 12 36 10 32 12M42 20C42 12 48 10 52 12", line: "#8fd0ff", w: 5 },
    ],
  },
  {
    id: "sparkle",
    en: "Sparkle",
    th: "วิบวับ",
    parts: [
      { d: "M42 12C46 36 54 44 78 48 54 52 46 60 42 84 38 60 30 52 6 48 30 44 38 36 42 12Z", fill: "#a56bff" },
      { d: "M78 8C80 18 83 21 93 23 83 25 80 28 78 38 76 28 73 25 63 23 73 21 76 18 78 8Z", fill: "#ff8ad1" },
      { d: "M78 66C79 74 82 77 90 78 82 79 79 82 78 90 77 82 74 79 66 78 74 77 77 74 78 66Z", fill: "#54c7ec" },
    ],
  },
  {
    id: "cross",
    en: "Not this",
    th: "ไม่ใช่",
    parts: [
      { d: "M50 10a40 40 0 1 0 .01 0Z", fill: "#e0342b" },
      { d: "M36 36 64 64M64 36 36 64", line: "#ffffff", w: 10 },
    ],
  },
];

export const stickerOf = (id: string) => STICKERS.find((s) => s.id === id) ?? STICKERS[0]!;
/** The white edge a sticker is cut out with. */
export const CUT = 9;

export function paintSticker(g: CanvasRenderingContext2D, id: string, x: number, y: number, w: number) {
  g.save();
  g.translate(x, y);
  g.scale(w / 100, w / 100);
  g.lineCap = g.lineJoin = "round";
  const paths = stickerOf(id).parts.map((p) => ({ ...p, path: new Path2D(p.d) }));
  g.strokeStyle = "#ffffff";
  for (const p of paths) {
    g.lineWidth = CUT + (p.w ?? 0);
    g.stroke(p.path);
  }
  for (const p of paths) {
    if (p.fill) {
      g.fillStyle = p.fill;
      g.fill(p.path);
    }
    if (p.line) {
      g.strokeStyle = p.line;
      g.lineWidth = p.w ?? 4;
      g.stroke(p.path);
    }
  }
  g.restore();
}
