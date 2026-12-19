/**
 * A badge an administrator puts together from three parts (owner, 2026-12-19):
 * a base, a ribbon and an icon, plus the badge's name as text. Every part but
 * the base can move up or down, and each takes one of twelve colours, drawn
 * in a tone of its own so a base is always darker than a ribbon of the same
 * colour. Stored as small JSON in `Badge.design`; `BadgeArt` draws it.
 */

export const BASES = ["circle", "seal", "scallop", "hexagon", "shield", "diamond", "octagon", "square"] as const;
export const RIBBONS = ["none", "band", "arc", "chevron", "tails"] as const;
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
};

/** The twelve colours, by hue and how strong. */
const HUES: { h: number; s: number; en: string; th: string }[] = [
  { h: 2, s: 74, en: "Red", th: "แดง" },
  { h: 22, s: 88, en: "Orange", th: "ส้ม" },
  { h: 42, s: 92, en: "Amber", th: "เหลืองอำพัน" },
  { h: 95, s: 50, en: "Green", th: "เขียวอ่อน" },
  { h: 150, s: 58, en: "Emerald", th: "เขียวมรกต" },
  { h: 178, s: 62, en: "Teal", th: "เขียวน้ำทะเล" },
  { h: 198, s: 82, en: "Sky", th: "ฟ้า" },
  { h: 216, s: 82, en: "Blue", th: "น้ำเงิน" },
  { h: 238, s: 58, en: "Indigo", th: "คราม" },
  { h: 268, s: 52, en: "Violet", th: "ม่วง" },
  { h: 330, s: 68, en: "Pink", th: "ชมพู" },
  { h: 214, s: 16, en: "Slate", th: "เทา" },
];
export const COLORS = HUES.map((c) => ({ en: c.en, th: c.th, swatch: `hsl(${c.h} ${c.s}% 50%)` }));
export const COLOR_COUNT = HUES.length;

const hsl = (i: number, s: number, l: number) => {
  const c = HUES[((i % COLOR_COUNT) + COLOR_COUNT) % COLOR_COUNT]!;
  return `hsl(${c.h} ${Math.round(c.s * s)}% ${l}%)`;
};

/** Each part draws the same colour in its own tone. */
export const tone = {
  base: (i: number) => ({ fill: hsl(i, 0.72, 27), deep: hsl(i, 0.72, 20), rim: hsl(i, 0.5, 80) }),
  ribbon: (i: number) => ({ fill: hsl(i, 1, 52), shade: hsl(i, 1, 38), ink: "#fff" }),
  icon: (i: number) => hsl(i, 0.85, 86),
  text: (i: number) => hsl(i, 0.6, 94),
};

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
