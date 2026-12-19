/**
 * What earns a badge (owner, 2026-12-19): every badge is earned by itself,
 * never handed over. A rule is one or more ways to earn it (any one will do),
 * each a few conditions that must all hold, in the manner of Moodle's badge
 * criteria. A condition counts one thing the person did; "holds badge" chains
 * badges into tiers (Bronze, then Silver, then Gold).
 *
 * An every-cycle badge counts only what happened in the current cycle; any
 * other counts everything. Stored as small JSON in `Badge.rule`.
 */

export const METRICS = [
  "course",
  "courses",
  "chapters",
  "postTest",
  "certificates",
  "paths",
  "assessments",
  "onTarget",
  "goals",
  "streak",
  "points",
  "badge",
  "preTests",
  "firstTry",
  "shorts",
  "aboveTarget",
  "teamReviews",
  "goalsOnTime",
  "evidence",
  "activeDays",
  "redemptions",
  "reports",
  "badgeCount",
] as const;
export type Metric = (typeof METRICS)[number];
export type Category = "CORE" | "FUNCTIONAL" | "MANAGERIAL";

export type Condition = {
  m: Metric;
  /** at least this many */
  n: number;
  /** only courses (or competencies) of this category */
  cat?: Category;
  /** for postTest: the lowest score that counts, in % */
  score?: number;
  /** for badge: the key of the badge to hold */
  badge?: string;
  /** for course: the id of the course to complete */
  course?: string;
};
export type BadgeRule = { any: Condition[][] };

export const MAX_WAYS = 3;
export const MAX_CONDITIONS = 4;

/** How each thing is said, and which extra choice it takes. */
/** The choices in the order shown, in plain groups. */
export const METRIC_GROUPS: { en: string; th: string; metrics: Metric[] }[] = [
  { en: "Learning", th: "การเรียน", metrics: ["course", "courses", "chapters", "preTests", "postTest", "firstTry", "certificates", "paths", "shorts"] },
  { en: "Assessment and IDP", th: "การประเมินและ IDP", metrics: ["assessments", "onTarget", "aboveTarget", "teamReviews", "goals", "goalsOnTime", "evidence"] },
  { en: "Activity", th: "ความต่อเนื่องและคะแนน", metrics: ["streak", "activeDays", "points", "redemptions", "reports"] },
  { en: "Badges", th: "เหรียญตรา", metrics: ["badge", "badgeCount"] },
];

export const METRIC_INFO: Record<Metric, { en: string; th: string; unitEn: string; unitTh: string; cat?: boolean; score?: boolean; badge?: boolean; course?: boolean }> = {
  course: { en: "Completed a specific course", th: "เรียนจบคอร์สที่กำหนด", unitEn: "", unitTh: "", course: true },
  courses: { en: "Courses completed", th: "คอร์สที่เรียนจบ", unitEn: "courses", unitTh: "คอร์ส", cat: true },
  chapters: { en: "Chapters finished", th: "บทเรียนที่เรียนจบ", unitEn: "chapters", unitTh: "บท", cat: true },
  postTest: { en: "Post-tests passed at a score", th: "สอบหลังเรียนผ่านด้วยคะแนนที่กำหนด", unitEn: "courses", unitTh: "คอร์ส", cat: true, score: true },
  certificates: { en: "Certificates earned", th: "ใบรับรองที่ได้รับ", unitEn: "certificates", unitTh: "ใบ", cat: true },
  paths: { en: "Learning paths finished", th: "เส้นทางการเรียนรู้ที่เรียนจบ", unitEn: "paths", unitTh: "เส้นทาง" },
  assessments: { en: "Self assessments submitted", th: "แบบประเมินตนเองที่ส่ง", unitEn: "assessments", unitTh: "ครั้ง" },
  onTarget: { en: "Competencies on target", th: "สมรรถนะที่ถึงเป้า", unitEn: "competencies", unitTh: "ข้อ", cat: true },
  goals: { en: "IDP goals completed", th: "เป้าหมาย IDP ที่สำเร็จ", unitEn: "goals", unitTh: "เป้าหมาย" },
  streak: { en: "Days in a row on the learning streak", th: "จำนวนวันที่เรียนต่อเนื่อง", unitEn: "days", unitTh: "วัน" },
  points: { en: "Points earned", th: "คะแนนที่ได้รับ", unitEn: "points", unitTh: "คะแนน" },
  badge: { en: "Already holds the badge", th: "มีเหรียญตรานี้แล้ว", unitEn: "", unitTh: "", badge: true },
  preTests: { en: "Pre-tests taken", th: "ทำแบบทดสอบก่อนเรียน", unitEn: "pre-tests", unitTh: "ครั้ง", cat: true },
  firstTry: { en: "Post-tests passed on the first try", th: "สอบหลังเรียนผ่านตั้งแต่ครั้งแรก", unitEn: "courses", unitTh: "คอร์ส", cat: true },
  shorts: { en: "Shorts watched to the end", th: "ดู Shorts จนจบ", unitEn: "shorts", unitTh: "คลิป" },
  aboveTarget: { en: "Competencies above target", th: "สมรรถนะที่เกินเป้า", unitEn: "competencies", unitTh: "ข้อ", cat: true },
  teamReviews: { en: "Team reviews submitted (managers)", th: "ส่งผลประเมินลูกทีม (สำหรับหัวหน้า)", unitEn: "reviews", unitTh: "คน" },
  goalsOnTime: { en: "IDP goals completed on time", th: "เป้าหมาย IDP ที่สำเร็จทันกำหนด", unitEn: "goals", unitTh: "เป้าหมาย" },
  evidence: { en: "Evidence added to IDP goals", th: "หลักฐานที่แนบในเป้าหมาย IDP", unitEn: "pieces", unitTh: "ชิ้น" },
  activeDays: { en: "Days on the system in total", th: "จำนวนวันที่เข้าใช้ระบบทั้งหมด", unitEn: "days", unitTh: "วัน" },
  redemptions: { en: "Rewards redeemed", th: "แลกของรางวัล", unitEn: "rewards", unitTh: "ครั้ง" },
  reports: { en: "Problem reports sent", th: "แจ้งปัญหา", unitEn: "reports", unitTh: "ครั้ง" },
  badgeCount: { en: "Badges earned", th: "จำนวนเหรียญตราที่ได้", unitEn: "badges", unitTh: "เหรียญตรา" },
};

export const CATEGORY_NAME: Record<Category, string> = { CORE: "Core", FUNCTIONAL: "Functional", MANAGERIAL: "Managerial" };

const int = (v: unknown, lo: number, hi: number, d: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d;

function readCondition(raw: unknown): Condition | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<Condition>;
  if (!METRICS.includes(r.m as Metric)) return null;
  const m = r.m as Metric;
  const info = METRIC_INFO[m];
  const c: Condition = { m, n: m === "badge" || m === "course" ? 1 : int(r.n, 1, 100_000, 1) };
  if (info.course) {
    if (typeof r.course !== "string" || !/^[A-Za-z0-9_-]{1,60}$/.test(r.course)) return null;
    c.course = r.course;
  }
  // a test condition can be about one course (set from the course editor)
  if ((m === "postTest" || m === "firstTry") && typeof r.course === "string" && /^[A-Za-z0-9_-]{1,60}$/.test(r.course)) c.course = r.course;
  if (info.cat && (r.cat === "CORE" || r.cat === "FUNCTIONAL" || r.cat === "MANAGERIAL")) c.cat = r.cat;
  if (info.score) c.score = int(r.score, 1, 100, 80);
  if (info.badge) {
    if (typeof r.badge !== "string" || !/^[a-z0-9-]{1,60}$/.test(r.badge)) return null;
    c.badge = r.badge;
  }
  return c;
}

/** Read a stored rule; null when there is none or nothing in it is usable. */
export function readRule(raw: unknown): BadgeRule | null {
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as BadgeRule).any)) return null;
  const any = (raw as BadgeRule).any
    .slice(0, MAX_WAYS)
    .map((way) => (Array.isArray(way) ? way.slice(0, MAX_CONDITIONS).map(readCondition).filter((c): c is Condition => !!c) : []))
    .filter((way) => way.length);
  return any.length ? { any } : null;
}

/** A badge from before rules: its one counter and target become a rule. */
export function ruleOf(badge: { rule?: unknown; source: string; target: number | null }): BadgeRule | null {
  const stored = readRule(badge.rule);
  if (stored) return stored;
  const old: Record<string, Metric> = { courses: "courses", certificates: "certificates", assessments: "assessments", paths: "paths", streak: "streak" };
  const m = old[badge.source];
  return m && badge.target ? { any: [[{ m, n: badge.target }]] } : null;
}

/** One condition in plain words: "5 Core courses completed". */
export function sayCondition(c: Condition, th: boolean, badgeName?: (key: string) => string, courseName?: (id: string) => string) {
  const info = METRIC_INFO[c.m];
  if (c.m === "course") return th ? `จบคอร์ส ${courseName?.(c.course!) ?? "ที่กำหนด"}` : `completed ${courseName?.(c.course!) ?? "a set course"}`;
  if (c.m === "badge") return th ? `มีเหรียญตรา ${badgeName?.(c.badge!) ?? c.badge}` : `holds ${badgeName?.(c.badge!) ?? c.badge}`;
  const cat = c.cat ? `${CATEGORY_NAME[c.cat]} ` : "";
  if ((c.m === "postTest" || c.m === "firstTry") && c.course) {
    const name = courseName?.(c.course) ?? "";
    return c.m === "postTest"
      ? th ? `post-test ${name} ได้ ${c.score}%+` : `${c.score}%+ on the ${name} post-test`
      : th ? `ผ่าน post-test ${name} ครั้งแรก` : `passed the ${name} post-test first time`;
  }
  if (c.m === "postTest")
    return th ? `ผ่าน post-test ${c.score}%+ ${c.n} ${cat}${info.unitTh}` : `${c.n} ${cat}post-tests at ${c.score}%+`;
  return th ? `${info.th} ${cat}${c.n} ${info.unitTh}` : `${c.n} ${cat}${info.unitEn}`;
}

/** The whole rule in one short line. */
export function sayRule(rule: BadgeRule | null, th: boolean, badgeName?: (key: string) => string, courseName?: (id: string) => string) {
  if (!rule) return th ? "ยังไม่ได้ตั้งเงื่อนไข" : "No condition yet";
  return rule.any
    .map((way) => way.map((c) => sayCondition(c, th, badgeName, courseName)).join(th ? " และ " : " and "))
    .join(th ? " หรือ " : " or ");
}

/** A fresh condition for the builder. */
export const newCondition = (m: Metric = "courses"): Condition =>
  m === "badge" ? { m, n: 1, badge: "" } : m === "course" ? { m, n: 1, course: "" } : m === "postTest" ? { m, n: 1, score: 80 } : { m, n: m === "streak" ? 7 : 1 };

/** How far along a value is toward a condition, and whether every way is met. */
export function progressOf(rule: BadgeRule, values: number[][]) {
  // the way that is closest to done is the one shown
  let best = { met: false, current: 0, target: 1 };
  rule.any.forEach((way, i) => {
    const parts = way.map((c, j) => Math.min(1, (values[i]?.[j] ?? 0) / Math.max(1, c.n)));
    const share = parts.reduce((a, b) => a + b, 0) / parts.length;
    const met = parts.every((p) => p >= 1);
    const single = way.length === 1 ? { current: Math.min(values[i]?.[0] ?? 0, way[0]!.n), target: way[0]!.n } : { current: parts.filter((p) => p >= 1).length, target: way.length };
    if (met || share > best.current / best.target) best = { met, ...single };
    if (met) best.met = true;
  });
  return best;
}

/**
 * The old one-counter form of a rule, kept beside it for what still reads it
 * (the streak track, the self assessment points switch): a rule of one plain
 * condition, else "manual", which means "see the rule".
 */
export function legacyOf(rule: BadgeRule | null): { source: "manual" | "courses" | "certificates" | "assessments" | "paths" | "streak"; target?: number } {
  const only = rule?.any.length === 1 && rule.any[0]!.length === 1 ? rule.any[0]![0]! : null;
  if (only && !only.cat && (["courses", "certificates", "assessments", "paths", "streak"] as const).includes(only.m as "courses"))
    return { source: only.m as "courses", target: only.n };
  return { source: "manual" };
}

/** A badge's category, from what its trigger counts first; null when it has none. */
export function categoryOf(rule: BadgeRule | null): string | null {
  const first = rule?.any[0]?.[0];
  if (!first) return null;
  return METRIC_GROUPS.find((g) => g.metrics.includes(first.m))?.en ?? null;
}
