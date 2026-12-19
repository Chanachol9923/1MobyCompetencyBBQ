/**
 * A badge an administrator puts together from three parts (owner, 2026-12-19):
 * a base, a ribbon and an icon, plus the badge's name as text. Every part but
 * the base can move up or down, and each takes one of twelve colours, drawn
 * in a tone of its own so a base is always darker than a ribbon of the same
 * colour. Stored as small JSON in `Badge.design`; `BadgeArt` draws it.
 */

export const BASES = ["circle", "seal", "scallop", "hexagon", "shield", "diamond", "octagon", "square", "starburst", "rosette", "stars"] as const;
export const RIBBONS = ["none", "band", "wide", "arc", "frown", "chevron", "double", "tails", "banner", "splay", "flags", "over", "lanyard"] as const;
export type BaseShape = (typeof BASES)[number];
export type RibbonShape = (typeof RIBBONS)[number];
export type Part = "base" | "ribbon" | "icon" | "text";

export type BadgeDesign = {
  v: 1;
  base: BaseShape;
  ribbon: RibbonShape;
  /** a name in BADGE_ICONS */
  icon: string;
  /** a colour of COLORS, by index, per part */
  c: Record<Part, number>;
  /** how far each part is moved down (negative: up), in drawing units */
  y: Record<Exclude<Part, "base">, number>;
  /** the text's two lines; the first left out is the badge's title, the second left out is none */
  t1?: string;
  t2?: string;
};

/**
 * The twelve colours, each as a set of tones so every part draws the same
 * colour its own way: the base strong, the ribbon lighter, the icon and text pale.
 */
const PALETTE = [
  { en: "Red", th: "แดง", deep: "#991b1b", base: "#dc2626", ribbon: "#f87171", shade: "#b91c1c", text: "#fee2e2" },
  { en: "Orange", th: "ส้ม", deep: "#9a3412", base: "#ea580c", ribbon: "#fb923c", shade: "#c2410c", text: "#ffedd5" },
  { en: "Amber", th: "เหลืองอำพัน", deep: "#92400e", base: "#d97706", ribbon: "#fbbf24", shade: "#b45309", text: "#fef3c7" },
  { en: "Green", th: "เขียว", deep: "#166534", base: "#16a34a", ribbon: "#4ade80", shade: "#15803d", text: "#dcfce7" },
  { en: "Emerald", th: "เขียวมรกต", deep: "#065f46", base: "#059669", ribbon: "#34d399", shade: "#047857", text: "#d1fae5" },
  { en: "Teal", th: "เขียวน้ำทะเล", deep: "#115e59", base: "#0d9488", ribbon: "#2dd4bf", shade: "#0f766e", text: "#ccfbf1" },
  { en: "Sky", th: "ฟ้า", deep: "#075985", base: "#0284c7", ribbon: "#38bdf8", shade: "#0369a1", text: "#e0f2fe" },
  { en: "Blue", th: "น้ำเงิน", deep: "#1e40af", base: "#2563eb", ribbon: "#60a5fa", shade: "#1d4ed8", text: "#dbeafe" },
  { en: "Indigo", th: "คราม", deep: "#3730a3", base: "#4f46e5", ribbon: "#818cf8", shade: "#4338ca", text: "#e0e7ff" },
  { en: "Violet", th: "ม่วง", deep: "#5b21b6", base: "#7c3aed", ribbon: "#a78bfa", shade: "#6d28d9", text: "#ede9fe" },
  { en: "Pink", th: "ชมพู", deep: "#9d174d", base: "#db2777", ribbon: "#f472b6", shade: "#be185d", text: "#fce7f3" },
  { en: "Slate", th: "เทา", deep: "#1e293b", base: "#475569", ribbon: "#94a3b8", shade: "#334155", text: "#f1f5f9" },
] as const;
export const COLORS = PALETTE.map((c) => ({ en: c.en, th: c.th, swatch: c.ribbon }));
export const COLOR_COUNT = PALETTE.length;

const at = (i: number) => PALETTE[((i % COLOR_COUNT) + COLOR_COUNT) % COLOR_COUNT]!;

/** Each part draws the same colour in its own tone. */
export const tone = {
  base: (i: number) => ({ fill: at(i).base, deep: at(i).deep, rim: at(i).text }),
  // the count on a bright ribbon is written in the colour's deep tone, so it reads
  ribbon: (i: number) => ({ fill: at(i).ribbon, shade: at(i).shade, ink: at(i).deep }),
  icon: (i: number) => at(i).text,
  text: (i: number) => at(i).text,
};

/** the longest a line of text on a badge may be */
export const TEXT_MAX = 24;

export const MOVE = 14; // how far a part may move either way

export const DEFAULT_DESIGN: BadgeDesign = {
  v: 1,
  base: "circle",
  ribbon: "band",
  icon: "trophy",
  c: { base: 7, ribbon: 1, icon: 2, text: 11 },
  y: { ribbon: 0, icon: 0, text: 0 },
};

const clampY = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(-MOVE, Math.min(MOVE, Math.round(v))) : 0);
const color = (v: unknown, d: number) =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v < COLOR_COUNT ? v : d;

/** Read a stored design, or null when there is none or it is not one. */
export function readDesign(raw: unknown, icons?: Record<string, unknown>): BadgeDesign | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<BadgeDesign> & { c?: Partial<Record<Part, number>>; y?: Partial<Record<string, number>> };
  if (!BASES.includes(r.base as BaseShape)) return null;
  const icon = typeof r.icon === "string" && /^[a-z-]{1,40}$/.test(r.icon) && (!icons || r.icon in icons) ? r.icon : DEFAULT_DESIGN.icon;
  return {
    v: 1,
    base: r.base as BaseShape,
    ribbon: RIBBONS.includes(r.ribbon as RibbonShape) ? (r.ribbon as RibbonShape) : "none",
    icon,
    c: {
      base: color(r.c?.base, DEFAULT_DESIGN.c.base),
      ribbon: color(r.c?.ribbon, DEFAULT_DESIGN.c.ribbon),
      icon: color(r.c?.icon, DEFAULT_DESIGN.c.icon),
      text: color(r.c?.text, DEFAULT_DESIGN.c.text),
    },
    y: { ribbon: clampY(r.y?.ribbon), icon: clampY(r.y?.icon), text: clampY(r.y?.text) },
    ...(typeof r.t1 === "string" ? { t1: r.t1.slice(0, TEXT_MAX) } : {}),
    ...(typeof r.t2 === "string" && r.t2.trim() ? { t2: r.t2.slice(0, TEXT_MAX) } : {}),
  };
}

/** What makes two badges look alike: their shapes, icon and main colours. */
export const lookOf = (d: BadgeDesign) => `${d.base}|${d.ribbon}|${d.icon}|${d.c.base}|${d.c.ribbon}`;

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;

/**
 * A random design that looks like none of `taken`. Colours are picked so the
 * ribbon never matches the base and the icon stays light on it.
 */
export function randomDesign(icons: readonly string[], taken: readonly BadgeDesign[]): BadgeDesign {
  const seen = new Set(taken.map(lookOf));
  let d = DEFAULT_DESIGN;
  for (let i = 0; i < 200; i++) {
    const base = Math.floor(Math.random() * COLOR_COUNT);
    let ribbon = Math.floor(Math.random() * COLOR_COUNT);
    if (ribbon === base) ribbon = (ribbon + 4) % COLOR_COUNT;
    d = {
      v: 1,
      base: pick(BASES),
      ribbon: pick(RIBBONS),
      icon: pick(icons),
      c: { base, ribbon, icon: Math.random() < 0.5 ? ribbon : base, text: Math.random() < 0.5 ? base : 11 },
      y: { ribbon: 0, icon: 0, text: 0 },
    };
    if (!seen.has(lookOf(d))) return d;
  }
  return d;
}

/** A cycle's key as it is written on a ribbon: "2026-Q2" → "Q2 2026". */
export const cycleLabel = (key: string) => {
  const m = /^(\d{4})-Q([1-4])$/.exec(key);
  return m ? `Q${m[2]} ${m[1]}` : key;
};
