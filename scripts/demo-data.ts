/**
 * Makes the system look lived in: more staff, two past cycles, the next one,
 * courses for the levels that had none, and what people did with them.
 *
 *   node --conditions react-server --import tsx scripts/demo-data.ts          counts only
 *   ... scripts/demo-data.ts --write                                          adds it
 *   ... scripts/demo-data.ts --undo                                           takes all of it away
 *
 * Every row it makes has an id that starts with "demo-", which is how --undo
 * finds them; rows that were there before are never changed. The accounts have
 * no password, so nobody can sign in with them. It needs the URLs in the
 * environment and prints which database it is about to use. The courses are in
 * `data-private/demo-courses-*.txt` (they hold the answers to the tests, and
 * this repository is public).
 */
import { readFileSync, readdirSync } from "node:fs";
import Module from "node:module";
import type { Prisma } from "@prisma/client";
import { db } from "../src/lib/db";
import { getAssessedSets, loadAssessmentRules } from "../src/server/assessed-competencies";
import { syncCourseAssignments, ASSESSMENT_GOAL_REMARK } from "../src/server/course-assignment";
import { getPointRules } from "../src/server/point-rules";
import { supervisorProblem } from "../src/lib/org-rules";
import { pointMilestones, streakFromDays } from "../src/lib/streak";
import { POINT_REASON, POINT_REF } from "../src/components/learning/model";
import { pathOf } from "../src/lib/course-path";

/** The badges read the session, and so Next's navigation: outside Next it has to be told to take the server's half of it. */
async function loadBadges() {
  const m = Module as unknown as { _resolveFilename: (request: string, ...rest: unknown[]) => string };
  const resolve = m._resolveFilename;
  m._resolveFilename = (request, ...rest) => resolve.call(m, request === "next/navigation" ? "next/dist/client/components/navigation.react-server" : request, ...rest);
  return import("../src/server/badges");
}

const DAY = 864e5;
const NOW = Date.now();
/** An hour in Bangkok on that date. */
const day = (iso: string, hour = 9) => new Date(Date.parse(`${iso}T00:00:00Z`) + (hour - 7) * 36e5);
// the same data every time it is run
let seed = 20261219;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)]!;
const between = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const clamp = (n: number) => Math.min(4, Math.max(1, n));
/** Some moment of that day's working hours, never later than now. */
const workHour = (t: number) => {
  const d = new Date(t);
  d.setUTCHours(between(2, 10), between(0, 59), between(0, 59), 0);
  return new Date(Math.min(d.getTime(), NOW - 6e4));
};

/* ------------------------------------------------------------------ staff */

const ENG = "Software Engineer";
const SNR = "Senior Software Engineer";
const LEAD = "Software Engineer Teamlead";
const MGR = "Software Engineering Manager";
const SPE = "Software Engineer Specialist";
const PD = "Project Development";
const DI = "Data Insight, Product Development";
const MC = "MULTI-COMMUNICATION Product Development";
/** name, Thai name, position, division, who they report to (login), since, how keen (0-1) */
const STAFF: [string, string, string, string, string, string, number][] = [
  ["Kritsada Phromma", "กฤษฎา พรหมมา", MGR, PD, "vichai.som", "2021-03-01", 0.8],
  ["Warisara Jantarat", "วริศรา จันทรัตน์", LEAD, PD, "kritsada.phr", "2021-08-16", 0.9],
  ["Phurin Saelim", "ภูรินทร์ แซ่ลิ้ม", SNR, PD, "warisara.jan", "2022-01-10", 0.75],
  ["Chanya Boonmee", "ชัญญา บุญมี", ENG, PD, "warisara.jan", "2024-06-03", 0.95],
  ["Tanawat Srisuk", "ธนวัฒน์ ศรีสุข", ENG, PD, "warisara.jan", "2024-02-19", 0.5],
  ["Pattaraporn Inthachai", "ภัทราพร อินทชัย", ENG, PD, "warisara.jan", "2025-05-06", 0.7],
  ["Sirawit Kaewkla", "สิรวิชญ์ แก้วกล้า", ENG, PD, "warisara.jan", "2025-09-01", 0.35],
  ["Anucha Wongsawat", "อนุชา วงศ์สวัสดิ์", SNR, PD, "michael.lee", "2020-11-02", 0.6],
  ["Kamonwan Thongdee", "กมลวรรณ ทองดี", SNR, PD, "michael.lee", "2022-07-18", 0.85],
  ["Peerapat Chaiyo", "พีรพัฒน์ ไชโย", ENG, PD, "michael.lee", "2023-10-02", 0.55],
  ["Nichapa Rattanakul", "ณิชาภา รัตนกุล", ENG, PD, "michael.lee", "2024-04-01", 0.8],
  ["Jirayu Panyadee", "จิรายุ ปัญญาดี", ENG, PD, "michael.lee", "2025-01-06", 0.2],
  ["Supansa Kongkaew", "สุพรรษา คงแก้ว", ENG, PD, "michael.lee", "2025-11-03", 0.65],
  ["Ratchanon Yodying", "รัชชานนท์ ยอดยิ่ง", SPE, PD, "kritsada.phr", "2020-05-11", 0.7],
  ["Thanaporn Meechai", "ธนพร มีชัย", LEAD, DI, "emma.wil", "2021-01-18", 0.85],
  ["Nopparat Dechakul", "นพรัตน์ เดชากุล", SNR, DI, "thanaporn.mee", "2022-03-07", 0.7],
  ["Areeya Suwannarat", "อารียา สุวรรณรัตน์", SNR, DI, "thanaporn.mee", "2022-09-12", 0.9],
  ["Pongsakorn Limcharoen", "พงศกร ลิ้มเจริญ", ENG, DI, "thanaporn.mee", "2023-08-15", 0.45],
  ["Kanokwan Sae-Tang", "กนกวรรณ แซ่ตั้ง", ENG, DI, "thanaporn.mee", "2024-10-07", 0.75],
  ["Metawin Charoensuk", "เมธาวิน เจริญสุข", ENG, DI, "thanaporn.mee", "2025-06-16", 0.6],
  ["Suchada Namwong", "สุชาดา นามวงศ์", ENG, DI, "thanaporn.mee", "2026-12-01", 0.8],
  ["Ekkachai Prasert", "เอกชัย ประเสริฐ", LEAD, MC, "kanya.sir", "2020-09-01", 0.75],
  ["Wichuda Panpong", "วิชุดา ปานพงศ์", SNR, MC, "ekkachai.pra", "2021-12-13", 0.8],
  ["Danai Khamsing", "ดนัย คำสิงห์", SNR, MC, "ekkachai.pra", "2022-05-23", 0.4],
  ["Punyawee Sombat", "ปุณยวีร์ สมบัติ", ENG, MC, "ekkachai.pra", "2023-11-20", 0.9],
  ["Natthaphon Ruangsri", "ณัฐพล เรืองศรี", ENG, MC, "ekkachai.pra", "2024-08-05", 0.55],
  ["Saruta Wattana", "ศรุตา วัฒนา", ENG, MC, "ekkachai.pra", "2025-03-17", 0.7],
  ["Kittipong Moonsri", "กิตติพงษ์ มูลศรี", ENG, MC, "ekkachai.pra", "2025-07-01", 0.3],
  ["Orawan Tipsuda", "อรวรรณ ทิพย์สุดา", SPE, MC, "kanya.sir", "2021-06-21", 0.65],
  ["Vorapat Intarasuk", "วรภัทร อินทรสุข", ENG, MC, "ekkachai.pra", "2026-12-08", 0.7],
];
const loginOf = (name: string) => {
  const [first, last] = name.toLowerCase().split(" ") as [string, string];
  return `${first}.${last.replace(/[^a-z]/g, "").slice(0, 3)}`;
};

/* ---------------------------------------------------------------- courses */

type Both = { en: string; th: string };
type NewCourse = {
  slug: string;
  competency: string;
  level: number;
  title: Both;
  about: Both;
  chapters: { title: Both; summary: Both; items: { title: Both; minutes: number; body: Both }[] }[];
  questions: { stem: Both; options: (Both & { right: boolean })[]; explain: Both }[];
};

function readCourses(): NewCourse[] {
  const dir = "data-private";
  const out: NewCourse[] = [];
  for (const file of readdirSync(dir).filter((f) => /^demo-courses-.*\.txt$/.test(f)).sort()) {
    const lines = readFileSync(`${dir}/${file}`, "utf8").split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      if (!line.trim()) continue;
      const parts = line.slice(2).split(" | ").map((s) => s.trim());
      const both = (from = 0): Both => {
        if (!parts[from] || !parts[from + 1]) throw new Error(`${file}:${i + 1} needs both languages`);
        return { en: parts[from]!, th: parts[from + 1]! };
      };
      const c = out.at(-1)!;
      switch (line.slice(0, 2)) {
        case "# ":
          out.push({ slug: parts[0]!, competency: parts[1]!, level: Number(parts[2]), title: both(3), about: { en: "", th: "" }, chapters: [], questions: [] });
          break;
        case "> ":
          c.about = both();
          break;
        case "* ":
          c.chapters.push({ title: both(), summary: both(2), items: [] });
          break;
        case "- ":
          c.chapters.at(-1)!.items.push({ title: both(), minutes: Number(parts[2]), body: { en: lines[++i]!.trim(), th: lines[++i]!.trim() } });
          break;
        case "? ":
          c.questions.push({ stem: both(), options: [], explain: { en: "", th: "" } });
          break;
        case "= ":
        case "x ":
          c.questions.at(-1)!.options.push({ ...both(), right: line[0] === "=" });
          break;
        case "! ":
          c.questions.at(-1)!.explain = both();
          break;
        default:
          throw new Error(`${file}:${i + 1} is not understood: ${line.slice(0, 40)}`);
      }
    }
  }
  for (const c of out) {
    if (c.questions.some((q) => q.options.length !== 4 || q.options.filter((o) => o.right).length !== 1)) throw new Error(`${c.slug}: a question is not complete`);
    if (!c.chapters.length || c.chapters.some((ch) => !ch.items.length)) throw new Error(`${c.slug}: an empty chapter`);
  }
  return out;
}

const COVERS = [
  "from-[#006bff] to-[#0b1b3f]",
  "from-[#f05123] to-[#faa21b]",
  "from-[#00b916] to-[#0b1b3f]",
  "from-[#006bff] to-[#00b916]",
  "from-[#1c1e29] to-[#006bff]",
];

async function addCourses(courses: NewCourse[]) {
  const comps = new Map((await db.competency.findMany({ select: { id: true, key: true, group: true } })).map((c) => [c.key, c]));
  for (const [n, c] of courses.entries()) {
    const comp = comps.get(c.competency);
    if (!comp) throw new Error(`No competency ${c.competency}`);
    const id = `demo-course-${c.slug}`;
    const minutes = c.chapters.flatMap((ch) => ch.items).reduce((m, i) => m + i.minutes, 0);
    await db.course.create({
      data: {
        id,
        slug: c.slug,
        titleEn: c.title.en,
        titleTh: c.title.th,
        descriptionEn: c.about.en,
        descriptionTh: c.about.th,
        category: comp.group,
        competencyId: comp.id,
        level: c.level,
        hours: Math.max(1, Math.round(minutes / 60)),
        status: "PUBLISHED",
        cover: COVERS[n % COVERS.length]!,
        createdAt: new Date(day("2026-06-01").getTime() + n * 2 * DAY),
        chapters: {
          create: c.chapters.map((ch, i) => ({
            id: `${id}-${i + 1}`,
            sortOrder: i,
            kind: "ARTICLE" as const,
            titleEn: ch.title.en,
            titleTh: ch.title.th,
            summaryEn: ch.summary.en,
            summaryTh: ch.summary.th,
            minutes: ch.items.reduce((m, x) => m + x.minutes, 0),
            items: {
              create: ch.items.map((x, j) => ({
                id: `${id}-${i + 1}-${j + 1}`,
                sortOrder: j,
                kind: "ARTICLE" as const,
                minutes: x.minutes,
                titleEn: x.title.en,
                titleTh: x.title.th,
                bodyEn: x.body.en,
                bodyTh: x.body.th,
              })),
            },
          })),
        },
        questions: {
          create: c.questions.map((q, i) => {
            const options = q.options.map((o) => ({ o, at: rnd() })).sort((a, b) => a.at - b.at).map((x) => x.o);
            return {
              id: `${id}-q${i + 1}`,
              sortOrder: i,
              stemEn: q.stem.en,
              stemTh: q.stem.th,
              options: options.map(({ en, th }) => ({ en, th })),
              answerIndex: options.findIndex((o) => o.right),
              explainEn: q.explain.en,
              explainTh: q.explain.th,
            };
          }),
        },
      },
    });
  }
}

/* ----------------------------------------------------------------- people */

type Person = { id: string; email: string; keen: number; since: number; managerId: string; jobRoleId: string; positionId: string | null };
const no = (n: number) => String(n + 1).padStart(2, "0");

async function addStaff(): Promise<Person[]> {
  const [positions, divisions, role, managerRole] = await Promise.all([
    db.position.findMany({ include: { jobRole: true } }),
    db.division.findMany(),
    db.role.findUniqueOrThrow({ where: { key: "employee" } }),
    db.role.findUniqueOrThrow({ where: { key: "manager" } }),
  ]);
  const leads = new Set(STAFF.map((s) => s[4]));
  const out: Person[] = [];
  for (const [n, [name, nameTh, title, divisionName, boss, since, keen]] of STAFF.entries()) {
    const email = `${loginOf(name)}@1moby.com`;
    const division = divisions.find((d) => d.name === divisionName);
    const position = positions.find((p) => p.name === title && p.departmentId === division?.departmentId) ?? positions.find((p) => p.name === title);
    if (!division || !position?.jobRole) throw new Error(`${name}: no such place (${divisionName}, ${title})`);
    const manager = await db.employee.findUniqueOrThrow({ where: { email: `${boss}@1moby.com` }, include: { jobRole: true } });
    const wrong = supervisorProblem({ ...manager.jobRole!, name: manager.name }, position.jobRole);
    if (wrong) throw new Error(`${name}: ${JSON.stringify(wrong)}`);
    const [firstName, lastName] = name.split(" ") as [string, string];
    const at = day(since);
    const id = `demo-emp-${no(n)}`;
    await db.user.create({
      data: {
        id: `demo-user-${no(n)}`,
        email,
        name,
        status: "ACTIVE",
        createdAt: at,
        roleId: leads.has(loginOf(name)) ? managerRole.id : role.id,
        lastLoginAt: workHour(NOW - between(1, 6) * DAY),
      },
    });
    await db.employee.create({
      data: {
        id,
        employeeCode: String(8601 + n),
        name,
        nameTh,
        firstName,
        lastName,
        email,
        createdAt: at,
        grade: position.jobRole.gradeFrom,
        userId: `demo-user-${no(n)}`,
        jobRoleId: position.jobRole.id,
        positionId: position.id,
        managerId: manager.id,
        departmentId: division.departmentId,
        divisionId: division.id,
        divisions: { create: { divisionId: division.id } },
      },
    });
    out.push({ id, email, keen, since: at.getTime(), managerId: manager.id, jobRoleId: position.jobRole.id, positionId: position.id });
  }
  return out;
}

/* ------------------------------------------------------ cycles and scores */

type Cycle = { id: string; key: string; from: number; to: number };

async function addCycles(current: { id: string; startsAt: Date; endsAt: Date }) {
  const levels = await db.cycleExpectedLevel.findMany({ where: { cycleId: current.id } });
  const make = async (key: string, nameEn: string, nameTh: string, startsAt: Date, endsAt: Date, status: "CLOSED" | "OPEN"): Promise<Cycle> => {
    const clash = await db.assessmentCycle.findFirst({ where: { startsAt: { lte: endsAt }, endsAt: { gte: startsAt } } });
    if (clash) throw new Error(`${nameEn} would overlap ${clash.nameEn}`);
    const id = `demo-cycle-${key}`;
    await db.assessmentCycle.create({
      data: {
        id,
        key,
        nameEn,
        nameTh,
        startsAt,
        endsAt,
        status,
        createdAt: new Date(Math.min(NOW, startsAt.getTime() - 14 * DAY)),
        expectedLevels: { createMany: { data: levels.map(({ jobRoleId, competencyId, level }) => ({ jobRoleId, competencyId, level })) } },
      },
    });
    return { id, key, from: startsAt.getTime(), to: endsAt.getTime() };
  };
  const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
  const before = new Date(current.startsAt.getTime() - DAY).toISOString().slice(0, 10);
  const q2 = await make("2026-Q2", "Q2 2026", "ไตรมาส 2 ปี 2569", utc("2026-04-01"), utc("2026-06-30"), "CLOSED");
  const q3 = await make("2026-Q3", "Q3 2026", "ไตรมาส 3 ปี 2569", utc("2026-07-01"), utc(before), "CLOSED");
  if (!(await db.assessmentCycle.findFirst({ where: { startsAt: { gt: current.endsAt } } })) && current.endsAt < utc("2027-01-01"))
    await make("2027-Q1", "Q1 2027", "ไตรมาส 1 ปี 2570", utc("2027-01-01"), utc("2027-03-31"), "OPEN");
  return { q2, q3 };
}

type Scores = Map<string, number>;

async function addReview(cycleId: string, cycleKey: string, subjectId: string, managerId: string | null, official: Scores, at: number) {
  const write = async (mode: "SELF" | "SUPERVISOR", reviewerId: string, scores: Scores, when: Date) =>
    db.assessment.create({
      data: {
        id: `demo-${mode.toLowerCase()}-${cycleKey}-${subjectId}`,
        cycleId,
        subjectId,
        reviewerId,
        mode,
        submittedAt: when,
        createdAt: new Date(when.getTime() - 36e5),
        scores: { createMany: { data: [...scores].map(([competencyId, score]) => ({ competencyId, score })) } },
      },
    });
  // people see themselves a little higher, now and then lower
  const self: Scores = new Map([...official].map(([k, s]) => [k, clamp(s + (rnd() < 0.28 ? 1 : rnd() < 0.12 ? -1 : 0))]));
  await write("SELF", subjectId, self, workHour(at));
  if (managerId) await write("SUPERVISOR", managerId, official, workHour(at + between(2, 9) * DAY));
}

/* ----------------------------------------------------------------- points */

class Ledger {
  rows: Prisma.PointLedgerCreateManyInput[] = [];
  add(employeeId: string, delta: number, reason: string, refType: string, refId: string, createdAt: Date) {
    if (delta) this.rows.push({ employeeId, delta, reason, refType, refId, createdAt });
  }
}

/* --------------------------------------------------------------- learning */

const CODE = [..."ABCDEFGHJKLMNPQRSTUVWXYZ23456789"];
const certCode = () => `1M-${Array.from({ length: 4 }, () => pick(CODE)).join("")}-${Array.from({ length: 4 }, () => pick(CODE)).join("")}`;

async function addLearning(people: Person[], rows: Ledger, q3Scores: Map<string, Scores>, q4Scores: Map<string, Scores>, reviewedAt: Map<string, number>) {
  const rules = await getPointRules();
  const courses = await db.course.findMany({
    where: { status: "PUBLISHED", level: { not: null }, competencyId: { not: null }, chapters: { some: {} } },
    select: {
      id: true,
      titleEn: true,
      titleTh: true,
      competencyId: true,
      level: true,
      pathOrder: true,
      _count: { select: { questions: true } },
      chapters: { orderBy: { sortOrder: "asc" }, select: { id: true, items: { orderBy: { sortOrder: "asc" }, select: { id: true } } } },
    },
  });
  type C = (typeof courses)[number];
  /** A score that a paper of this many questions can give. */
  const score = (n: number, least: number, most: number) => {
    const of = Math.max(1, Math.min(10, n));
    return Math.round((Math.min(of, Math.round((between(least, most) / 100) * of)) / of) * 100);
  };

  /** One person works through one course from `at`; says when they stopped and whether they passed. */
  async function study(p: Person, c: C, at: number, upTo: number, pass: boolean): Promise<{ end: number; done: boolean; passed: boolean }> {
    const enrollmentId = `demo-enr-${p.id}-${c.id}`;
    const started = workHour(at);
    await db.enrollment.create({ data: { id: enrollmentId, employeeId: p.id, courseId: c.id, startedAt: started } });
    if (c._count.questions) {
      await db.testResult.create({ data: { employeeId: p.id, courseId: c.id, kind: "PRE", score: score(c._count.questions, 15, 60), takenAt: started } });
      rows.add(p.id, rules.preTest, POINT_REASON.preTest, POINT_REF.preTest, c.id, started);
    }
    let t = started.getTime();
    for (const ch of c.chapters.slice(0, upTo)) {
      t += between(6, 60) * 36e5;
      if (t > NOW) return { end: NOW, done: false, passed: false };
      await db.chapterProgress.create({ data: { enrollmentId, chapterId: ch.id, completedAt: new Date(t) } });
      await db.itemProgress.createMany({ data: ch.items.map((i, n) => ({ enrollmentId, itemId: i.id, completedAt: new Date(t - (ch.items.length - 1 - n) * 6e5) })) });
      rows.add(p.id, rules.chapter, POINT_REASON.chapter, POINT_REF.chapter, ch.id, new Date(t));
    }
    if (upTo < c.chapters.length) return { end: t, done: false, passed: false };
    await db.enrollment.update({ where: { id: enrollmentId }, data: { completedAt: new Date(t) } });
    if (!c._count.questions) return { end: t, done: true, passed: true };
    const test = new Date(Math.min(NOW, t + between(1, 20) * 36e5));
    const got = pass ? Math.max(75, score(c._count.questions, 75, 100)) : score(c._count.questions, 30, 60);
    await db.testResult.create({ data: { employeeId: p.id, courseId: c.id, kind: "POST", score: got, takenAt: test } });
    if (pass) {
      await db.certificate.create({ data: { employeeId: p.id, courseId: c.id, titleEn: c.titleEn, titleTh: c.titleTh, score: got, code: certCode(), issuedAt: test } });
      rows.add(p.id, rules.postTest, POINT_REASON.postTest, POINT_REF.postTest, c.id, test);
    }
    return { end: test.getTime(), done: true, passed: pass };
  }

  const closeGoal = async (p: Person, goalId: string, at: number) => {
    await db.idpGoal.update({ where: { id: goalId }, data: { completedAt: new Date(at) } });
    rows.add(p.id, rules.idpGoal, POINT_REASON.idpGoal, POINT_REF.idpGoal, goalId, new Date(at));
  };

  // last cycle: what lifted a score was learned for, so the two agree
  for (const p of people) {
    const was = q3Scores.get(p.id);
    const is = q4Scores.get(p.id);
    if (!was || !is) continue;
    let at = day("2026-07-20").getTime() + between(0, 12) * DAY;
    for (const [comp, now] of is) {
      const then = was.get(comp);
      if (then === undefined || now <= then || rnd() > p.keen + 0.15) continue;
      const c = pathOf(courses, comp, now)[0];
      if (!c) continue;
      const goal = await db.idpGoal.create({
        data: {
          id: `demo-goal-${p.id}-${c.id}`,
          employeeId: p.id,
          competencyId: comp,
          courseId: c.id,
          fromLevel: then,
          toLevel: now,
          startDate: new Date(at),
          dueDate: new Date(at + 30 * DAY),
          remark: ASSESSMENT_GOAL_REMARK,
          createdAt: new Date(at),
        },
      });
      const r = await study(p, c, at, 99, true);
      await closeGoal(p, goal.id, r.end);
      at = Math.min(day("2026-09-20").getTime(), r.end + between(2, 7) * DAY);
    }
  }

  // this cycle: the system assigns, people work through it in order
  await syncCourseAssignments(people.map((p) => p.id));
  const byId = new Map(courses.map((c) => [c.id, c]));
  for (const p of people) {
    const reviewed = reviewedAt.get(p.id);
    const given = await db.courseAssignment.findMany({ where: { employeeId: p.id }, select: { courseId: true } });
    if (!given.length || !reviewed) continue;
    const start = new Date(reviewed);
    const due = new Date(reviewed + 30 * DAY);
    await db.courseAssignment.updateMany({ where: { employeeId: p.id }, data: { createdAt: start, dueAt: due } });
    await db.notification.updateMany({ where: { employeeId: p.id, kind: "LMS" }, data: { createdAt: start, readAt: new Date(reviewed + DAY) } });
    await db.idpGoal.updateMany({ where: { employeeId: p.id, createdById: null, completedAt: null }, data: { createdAt: start, startDate: start, dueDate: due } });
    const list = given
      .map((g) => byId.get(g.courseId))
      .filter((c): c is C => Boolean(c))
      .sort((a, b) => a.level! - b.level! || (a.pathOrder ?? 99) - (b.pathOrder ?? 99));
    // one course left open holds the ones after it in the same competency
    const stuck = new Set<string>();
    let at = reviewed + between(1, 8) * DAY;
    for (const c of list) {
      if (stuck.has(c.competencyId!) || at > NOW - DAY) continue;
      if (rnd() > p.keen + 0.12) {
        stuck.add(c.competencyId!);
        continue;
      }
      if (await db.enrollment.findUnique({ where: { employeeId_courseId: { employeeId: p.id, courseId: c.id } } })) continue;
      const finish = rnd() < p.keen + 0.1;
      const r = await study(p, c, at, finish ? 99 : between(0, c.chapters.length - 1), rnd() < 0.86);
      if (r.done) {
        const goal = await db.idpGoal.findFirst({ where: { employeeId: p.id, courseId: c.id, completedAt: null }, select: { id: true } });
        if (goal) await closeGoal(p, goal.id, r.end);
      }
      if (!r.passed) stuck.add(c.competencyId!);
      at = r.end + Math.round((1.4 - p.keen) * between(2, 12) * DAY);
    }
  }
}

/* ---------------------------------------------------------------- streaks */

async function addStreaks(people: Person[], rows: Ledger) {
  const rules = await getPointRules();
  const today = Math.floor((NOW + 7 * 36e5) / DAY);
  for (const p of people) {
    const first = Math.max(Math.floor(p.since / DAY), today - 75);
    const last = today - (p.keen > 0.6 ? 0 : between(0, 5));
    const days: number[] = [];
    for (let d = first; d <= last; d++) {
      const weekend = [0, 6].includes(new Date(d * DAY).getUTCDay());
      if (rnd() < (weekend ? p.keen * 0.75 : 0.3 + p.keen * 0.7)) days.push(d);
    }
    await db.loginDay.createMany({ data: days.map((d) => ({ employeeId: p.id, day: new Date(d * DAY), createdAt: workHour(d * DAY) })), skipDuplicates: true });
    const paid = new Set<string>();
    days.forEach((d, i) => {
      rows.add(p.id, rules.streakDay, "Learning streak", "StreakDay", String(d), workHour(d * DAY));
      const s = streakFromDays(days.slice(0, i + 1), d);
      for (const m of pointMilestones(s.days, rules).filter((x) => x.day <= s.days)) {
        const ref = `${s.startDay}:${m.day}`;
        if (paid.has(ref)) continue;
        paid.add(ref);
        rows.add(p.id, m.points, `Learning streak — ${m.day} days`, "StreakMilestone", ref, workHour(d * DAY));
      }
    });
  }
}

/** Badges are given as of now; this puts each on the day it was really earned. */
async function dateBadges(people: Person[], current: { startsAt: Date }) {
  for (const p of people) {
    const employeeId = p.id;
    const [held, certs, self, days] = await Promise.all([
      db.employeeBadge.findMany({ where: { employeeId }, include: { badge: { select: { key: true } } } }),
      db.certificate.findMany({ where: { employeeId }, orderBy: { issuedAt: "asc" }, select: { issuedAt: true } }),
      db.assessment.findFirst({ where: { subjectId: p.id, mode: "SELF", submittedAt: { gte: current.startsAt } }, orderBy: { submittedAt: "desc" }, select: { submittedAt: true } }),
      db.loginDay.findMany({ where: { employeeId }, orderBy: { day: "asc" }, select: { day: true } }),
    ]);
    for (const h of held) {
      const streak = /^streak-(\d+)$/.exec(h.badge.key);
      const when = streak
        ? days[Math.min(days.length, Number(streak[1])) - 1]?.day
        : h.badge.key.includes("self")
          ? self?.submittedAt
          : certs.filter((c) => !h.cycleKey || c.issuedAt >= current.startsAt)[h.badge.key.includes("champion") ? Math.min(certs.length, 5) - 1 : 0]?.issuedAt;
      if (!when) continue;
      const at = workHour(when.getTime());
      await db.employeeBadge.update({ where: { employeeId_badgeId_cycleKey: { employeeId, badgeId: h.badgeId, cycleKey: h.cycleKey } }, data: { earnedAt: at } });
      await db.pointLedger.updateMany({ where: { employeeId, refType: "badge", refId: h.badgeId }, data: { createdAt: at } });
      await db.notification.updateMany({ where: { employeeId, href: { startsWith: `/badges?badge=${encodeURIComponent(h.badge.key)}#` } }, data: { createdAt: at, readAt: at.getTime() < NOW - 2 * DAY ? at : null } });
    }
  }
}

/* ------------------------------------------------------- everything around */

const REWARDS = [
  ["lunch-200", "Lunch Voucher 200 THB", "บัตรอาหารกลางวัน 200 บาท", 200, 60, "gift", "from-[#f05123] to-[#faa21b]"],
  ["book-300", "Book Voucher 300 THB", "บัตรซื้อหนังสือ 300 บาท", 300, 40, "gift", "from-[#006bff] to-[#00b916]"],
  ["movie-2", "Movie Tickets for Two", "ตั๋วหนัง 2 ที่นั่ง", 350, 30, "gift", "from-[#1c1e29] to-[#006bff]"],
  ["mouse", "Wireless Mouse", "เมาส์ไร้สาย", 600, 12, "gift", "from-[#0b1b3f] to-[#006bff]"],
  ["half-day", "Half Day Off", "วันหยุดพิเศษครึ่งวัน", 900, 20, "gift", "from-[#00b916] to-[#9fd8dd]"],
] as const;

const NEWS: [string, string, string, string, string, boolean][] = [
  ["2026-12-14", "Year-end holidays 2026", "วันหยุดส่งท้ายปี 2569", "The office is closed from 31 December to 3 January. On-call teams follow their own schedule, which is on the team calendar.", "บริษัทหยุดตั้งแต่ 31 ธันวาคม ถึง 3 มกราคม ทีมที่เข้าเวรให้ดูตารางของทีมในปฏิทิน", false],
  ["2026-12-10", "Last call for Q4 reviews", "โค้งสุดท้ายการประเมินไตรมาส 4", "Reviews close on 31 December. Supervisors, please finish yours by the 24th, so there is time to talk about the results before the holidays.", "การประเมินปิดวันที่ 31 ธันวาคม ขอให้หัวหน้าประเมินให้เสร็จภายในวันที่ 24 เพื่อให้มีเวลาคุยผลกันก่อนวันหยุด", true],
  ["2026-11-20", "New level 1 courses for people who just joined", "คอร์สระดับ 1 สำหรับคนที่เพิ่งเข้าทีม", "Every competency now has a place to start. The courses take under half an hour and can be read on a phone.", "ทุกสมรรถนะมีจุดเริ่มต้นแล้ว แต่ละคอร์สใช้เวลาไม่ถึงครึ่งชั่วโมง และอ่านบนมือถือได้", false],
  ["2026-11-06", "Tech Talk: what we learned from the October outage", "Tech Talk: บทเรียนจากระบบล่มเดือนตุลาคม", "Friday 13 November, 15:00, meeting room 2 and online. Forty minutes, then questions.", "ศุกร์ที่ 13 พฤศจิกายน 15:00 น. ห้องประชุม 2 และทางออนไลน์ สี่สิบนาที แล้วเปิดให้ถาม", false],
];

const NOTES = [
  "ทำงานละเอียดขึ้นมากในไตรมาสนี้ เดือนหน้าอยากให้ลองนำรีวิวโค้ดของทีมสัปดาห์ละครั้ง",
  "สื่อสารกับทีมอื่นได้ดี สิ่งที่อยากให้เพิ่มคือแจ้งความเสี่ยงให้เร็วขึ้นตั้งแต่ต้นสปรินต์",
  "Strong ownership on the report export. Next step: write the design note before starting, not after.",
  "ตกลงกันว่าจะกันเวลาเรียนวันอังคารและพฤหัสช่วงเช้า เพื่อให้คอร์สที่ได้รับมอบหมายจบก่อนสิ้นเดือน",
  "Handled the customer escalation calmly. Let's pair on database tuning in January.",
  "พร้อมรับงานที่ใหญ่ขึ้นแล้ว จะให้ดูแลโมดูลแจ้งเตือนเองทั้งหมดในไตรมาสหน้า",
];

const PROBLEMS: [string, "BUG" | "OTHER", string, string, "OPEN" | "IN_PROGRESS" | "FIXED", string | null][] = [
  ["2026-12-17", "BUG", "วิดีโอค้างตอนเปลี่ยนจาก Wi-Fi เป็นเน็ตมือถือ", "ดูคอร์สบนมือถือระหว่างเดินทาง พอเปลี่ยนเน็ตแล้ววิดีโอค้าง ต้องโหลดหน้าใหม่", "OPEN", null],
  ["2026-12-11", "OTHER", "ขอให้ปิดการเลื่อนบทอัตโนมัติไว้เป็นค่าเริ่มต้น", "บางครั้งยังจดไม่ทัน บทถัดไปก็เริ่มแล้ว", "IN_PROGRESS", null],
  ["2026-11-25", "BUG", "ชื่อในใบรับรองตัดบรรทัดไม่สวย", "ใบรับรองที่ชื่อคอร์สยาวมาก ข้อความชนกับลายเซ็น", "FIXED", "ปรับขนาดตัวอักษรตามความยาวของชื่อคอร์สแล้ว"],
];

async function addAround(people: Person[]) {
  for (const [key, nameEn, nameTh, points, stock, image, tone] of REWARDS)
    await db.reward.create({ data: { id: `demo-reward-${key}`, key: `demo-${key}`, nameEn, nameTh, points, stock, image, tone } });
  for (const [n, [at, titleEn, titleTh, bodyEn, bodyTh, pinned]] of NEWS.entries())
    await db.announcement.create({ data: { id: `demo-news-${n + 1}`, titleEn, titleTh, bodyEn, bodyTh, pinned, status: "PUBLISHED", publishedAt: day(at, 10), createdAt: day(at, 9) } });
  const admin = await db.user.findFirst({ where: { role: { key: "admin" }, status: "ACTIVE" }, select: { id: true } });
  for (const [n, [at, category, title, description, status, resolutionNote]] of PROBLEMS.entries())
    await db.problemReport.create({
      data: {
        id: `demo-problem-${n + 1}`,
        reporterId: `demo-user-${no(3 + n * 6)}`,
        category,
        title,
        description,
        status,
        resolutionNote,
        createdAt: day(at, 11),
        ...(status === "FIXED" ? { resolvedAt: new Date(day(at).getTime() + 2 * DAY), resolvedById: admin?.id } : {}),
      },
    });
  for (const p of people.filter((x) => x.since < NOW - 40 * DAY)) {
    if (rnd() < 0.45) continue;
    await db.coachingNote.create({ data: { id: `demo-note-${p.id}`, subjectId: p.id, authorId: p.managerId, body: pick(NOTES), createdAt: workHour(NOW - between(3, 30) * DAY) } });
  }
  // rewards are bought with what people really have
  const rewards = await db.reward.findMany({ where: { id: { startsWith: "demo-" } } });
  for (const p of people) {
    if (rnd() < 0.4) continue;
    const have = (await db.pointLedger.aggregate({ where: { employeeId: p.id }, _sum: { delta: true } }))._sum.delta ?? 0;
    const can = rewards.filter((r) => r.points <= have);
    if (!can.length) continue;
    const r = pick(can);
    const at = workHour(NOW - between(1, 12) * DAY);
    const id = `demo-redeem-${p.id}`;
    await db.redemption.create({ data: { id, employeeId: p.id, rewardId: r.id, points: r.points, status: NOW - at.getTime() > 5 * DAY ? "DELIVERED" : "PREPARING", createdAt: at } });
    await db.reward.update({ where: { id: r.id }, data: { stock: { decrement: 1 } } });
    await db.pointLedger.create({ data: { employeeId: p.id, delta: -r.points, reason: `Redeemed ${r.nameEn}`, refType: "redemption", refId: id, createdAt: at } });
  }
}

/* -------------------------------------------------------------------- run */

async function undo() {
  const demo = { startsWith: "demo-" };
  const mine = { id: demo };
  const slugs = (await db.course.findMany({ where: mine, select: { slug: true } })).map((c) => c.slug);
  const out = {
    goals: await db.idpGoal.deleteMany({ where: { OR: [mine, { employeeId: demo }, { courseId: demo }] } }),
    notices: await db.notification.deleteMany({ where: { OR: [{ employeeId: demo }, ...slugs.map((s) => ({ href: { startsWith: `/lms/${s}` } }))] } }),
    problems: await db.problemReport.deleteMany({ where: mine }),
    redemptions: await db.redemption.deleteMany({ where: { OR: [mine, { rewardId: demo }] } }),
    // what somebody else earned on a course that goes away goes with it
    points: await db.pointLedger.deleteMany({ where: { OR: [{ employeeId: demo }, { refId: demo }] } }),
    assessments: await db.assessment.deleteMany({ where: { OR: [mine, { cycleId: demo }, { subjectId: demo }] } }),
    cycles: await db.assessmentCycle.deleteMany({ where: mine }),
    employees: await db.employee.deleteMany({ where: mine }),
    users: await db.user.deleteMany({ where: mine }),
    courses: await db.course.deleteMany({ where: mine }),
    rewards: await db.reward.deleteMany({ where: mine }),
    news: await db.announcement.deleteMany({ where: mine }),
  };
  console.log("removed:", Object.entries(out).map(([k, v]) => `${k} ${v.count}`).join(", "));
  await syncCourseAssignments();
}

async function main() {
  console.log(`database: ${new URL(process.env.DATABASE_URL!).host}`);
  if (process.argv.includes("--undo")) return undo();
  const courses = readCourses();
  await loadBadges(); // better to fail before anything is written
  const there = await db.employee.count({ where: { id: { startsWith: "demo-" } } });
  const slugs = await db.course.count({ where: { slug: { in: courses.map((c) => c.slug) } } });
  const taken = await db.employee.count({
    where: { OR: [{ email: { in: STAFF.map((s) => `${loginOf(s[0])}@1moby.com`) } }, { employeeCode: { in: STAFF.map((_, n) => String(8601 + n)) } }] },
  });
  console.log(`to add: ${courses.length} courses, ${STAFF.length} people; already there: ${there} people, ${slugs} courses, ${taken} logins or codes`);
  if (there || slugs || taken) throw new Error("Something of it is there already. Run --undo first, or change the names.");
  if (!process.argv.includes("--write")) return;

  const current = await db.assessmentCycle.findFirstOrThrow({ where: { startsAt: { lte: new Date() } }, orderBy: { startsAt: "desc" } });
  await addCourses(courses);
  console.log("courses");
  const people = await addStaff();
  console.log("people");
  const { q2, q3 } = await addCycles(current);
  const earlier = (s: Scores, p: number): Scores => new Map([...s].map(([k, v]) => [k, rnd() < p ? clamp(v - 1) : v]));

  // the staff who were there before get a past to look back on; this cycle's result stays theirs
  const old = await db.employee.findMany({
    where: { active: true, id: { not: { startsWith: "demo-" } }, managerId: { not: null } },
    orderBy: { employeeCode: "asc" },
    select: { id: true, managerId: true, assessmentsAbout: { where: { cycleId: current.id, mode: "SUPERVISOR", submittedAt: { not: null } }, select: { scores: true } } },
  });
  for (const e of old) {
    const is = e.assessmentsAbout[0]?.scores;
    if (!is?.length) continue;
    const then = earlier(new Map(is.map((x) => [x.competencyId, x.score])), 0.3);
    await addReview(q3.id, q3.key, e.id, e.managerId, then, q3.from + between(20, 70) * DAY);
    await addReview(q2.id, q2.key, e.id, e.managerId, earlier(then, 0.25), q2.from + between(20, 70) * DAY);
  }

  const expects = await getAssessedSets(people, await loadAssessmentRules());
  const q3Scores = new Map<string, Scores>();
  const q4Scores = new Map<string, Scores>();
  const reviewedAt = new Map<string, number>();
  for (const p of people) {
    // someone who joined this month has not been reviewed yet
    if (p.since > current.startsAt.getTime()) continue;
    const is: Scores = new Map(
      [...(expects.get(p.id) ?? new Map<string, number>())].map(([comp, want]) => {
        const x = rnd() + (p.keen - 0.6) * 0.35;
        return [comp, clamp(want + (x < 0.05 ? -2 : x < 0.34 ? -1 : x < 0.86 ? 0 : 1))];
      }),
    );
    if (!is.size) throw new Error(`${p.email} is assessed on nothing`);
    const was = earlier(is, 0.38);
    const at = current.startsAt.getTime() + between(5, 30) * DAY;
    q4Scores.set(p.id, is);
    reviewedAt.set(p.id, at + 10 * DAY);
    await addReview(current.id, current.key, p.id, p.managerId, is, at);
    if (p.since < q3.from) {
      q3Scores.set(p.id, was);
      await addReview(q3.id, q3.key, p.id, p.managerId, was, q3.from + between(5, 10) * DAY);
    }
    if (p.since < q2.from) await addReview(q2.id, q2.key, p.id, p.managerId, earlier(was, 0.3), q2.from + between(20, 70) * DAY);
  }
  console.log("assessments");

  const rows = new Ledger();
  await addLearning(people, rows, q3Scores, q4Scores, reviewedAt);
  console.log("learning");
  await addStreaks(people, rows);
  await db.pointLedger.createMany({ data: rows.rows });
  const { settleBadges } = await loadBadges();
  for (const p of people) await settleBadges(p.id);
  await dateBadges(people, current);
  console.log("points and badges");
  await addAround(people);
  // the new courses fill gaps of the people who were there before
  await syncCourseAssignments();
  const [staff, published, enrolments, certificates, goals, badges, redemptions] = await Promise.all([
    db.employee.count({ where: { active: true } }),
    db.course.count({ where: { status: "PUBLISHED" } }),
    db.enrollment.count(),
    db.certificate.count(),
    db.idpGoal.count({ where: { completedAt: { not: null } } }),
    db.employeeBadge.count(),
    db.redemption.count(),
  ]);
  console.log("now there:", { staff, published, enrolments, certificates, goals, badges, redemptions });
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
