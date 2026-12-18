/**
 * The shapes the content-administration screens exchange with the server —
 * rewards, badges, the organisation, the course library, the assessment cycle
 * and the overview.
 *
 * They live here rather than in `src/server/admin-content.ts` because that
 * module carries `"use server"` and a `"use server"` file may only export async
 * functions. The server never picks a language: it hands both columns down and
 * the client chooses with `useT()`.
 */

import type { LessonFile } from "@/components/learning/model";
import type { PointRulesData } from "@/components/admin/PointRulesPanel";
import type { ActionResult, Bilingual } from "@/components/admin/admin-types";
import type { GroupTally } from "@/components/profile/gap";

export type { ActionResult, Bilingual };

export type PublishStatusValue = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type RedemptionStatusValue = "PREPARING" | "DELIVERED" | "CANCELLED";
export type CompetencyGroupValue = "CORE" | "FUNCTIONAL" | "MANAGERIAL";
/** "PDF" is any document: an uploaded file, or text written in the editor. */
export type ChapterKindValue = "VIDEO" | "PDF";
export type CycleStatusValue = "DRAFT" | "OPEN" | "REVIEW" | "CLOSED";

/* ==========================================================  /admin/reward */

export type AdminRewardRow = {
  id: string;
  key: string;
  nameEn: string;
  nameTh: string | null;
  points: number;
  stock: number;
  tone: string | null;
  image: string | null;
  active: boolean;
  /** redemptions that were not cancelled */
  redeemedCount: number;
  /** redemptions still waiting to be handed over */
  preparingCount: number;
};

export type RedemptionQueueRow = {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  rewardId: string;
  rewardNameEn: string;
  rewardNameTh: string | null;
  points: number;
  status: RedemptionStatusValue;
  /** ISO timestamp */
  createdAt: string;
};

export type RewardAdminData = {
  /** what pays points, for the "how to earn points" tab */
  earning: PointRulesData;
  rewards: AdminRewardRow[];
  queue: RedemptionQueueRow[];
  counts: {
    total: number;
    active: number;
    inStock: number;
    redeemed: number;
    preparing: number;
    pointsSpent: number;
  };
};

/* ================================================  /admin/reward: badges */

export type BadgeHolder = {
  employeeId: string;
  name: string;
  employeeCode: string;
  /** ISO timestamp */
  earnedAt: string;
  /** the cycle it was earned for; "" for a badge kept for good */
  cycleKey: string;
};

export type AdminBadgeRow = {
  id: string;
  key: string;
  nameEn: string;
  nameTh: string | null;
  requirementEn: string | null;
  requirementTh: string | null;
  points: number;
  tone: string | null;
  /** courses | certificates | assessments | paths | streak | manual */
  source: string;
  target: number | null;
  active: boolean;
  /** earned again every assessment cycle; otherwise once, for good */
  perCycle: boolean;
  /** people, not copies */
  holderCount: number;
  holders: BadgeHolder[];
};

export type EmployeeOptionRow = {
  id: string;
  name: string;
  employeeCode: string;
  departmentName: string | null;
};

export type BadgeAdminData = {
  badges: AdminBadgeRow[];
  /** everyone a badge can be granted to */
  employees: EmployeeOptionRow[];
  /** the cycle a recurring badge is given for today */
  cycleKey: string | null;
  counts: { total: number; active: number; awarded: number };
};

/** One issued certificate, for the list under rewards. */
export type AdminCertificateRow = {
  id: string;
  code: string;
  titleEn: string;
  titleTh: string | null;
  kind: "COURSE" | "PATH" | "OTHER";
  score: number | null;
  issuedAt: string;
  holderName: string;
  employeeCode: string;
  departmentName: string | null;
};

/* =================================================================  /admin */

/** The open cycle as the overview and the cycle editor both see it. */
export type CycleSummary = {
  id: string;
  key: string;
  nameEn: string;
  nameTh: string;
  /** ISO date, `YYYY-MM-DD` */
  startsAt: string;
  endsAt: string;
  status: CycleStatusValue;
  /** whole days from today to `endsAt`, floored at zero */
  daysRemaining: number;
};

/** A cycle in the admin list, with where it stands and how far it got. */
export type CycleListItem = CycleSummary & {
  phase: "upcoming" | "active" | "ended";
  /** self-assessments handed in */
  selfSubmitted: number;
  /** supervisor reviews handed in */
  supervisorSubmitted: number;
};

/**
 * One person on the overview. Every number here is derived from the framework
 * and the cycle's scores — none of them is a stored column.
 */
export type OverviewEmployeeRow = {
  id: string;
  employeeCode: string;
  name: string;
  nickname: string | null;
  email: string;
  jobRoleName: string;
  level: string;
  positionName: string | null;
  departmentName: string | null;
  divisionName: string | null;
  businessUnit: string | null;
  grade: string | null;
  remark: string | null;
  managerName: string | null;
  /** the supervisor's scores as counts on target, one entry per competency group */
  groups: GroupTally[];
  /** how much of this cycle's assessment is done, 0-100 */
  phase: number;
  /** competencies this person's career role is assessed on at all */
  assessedCount: number;
  points: number;
  selfSubmitted: boolean;
  supervisorSubmitted: boolean;
};

export type DepartmentProgressRow = {
  id: string;
  name: string;
  headcount: number;
  /** members assessed on at least one competency (C Suite is not) */
  assessable: number;
  /** how many of those have a complete set of scores */
  assessed: number;
  progress: number;
  status: "complete" | "on-track" | "follow-up";
};

export type ActivityFeedRow = {
  id: string;
  actorLabel: string;
  action: string;
  targetLabel: string | null;
  /** ISO timestamp */
  createdAt: string;
};

/* ======================================================  /admin/assessment */

export type MatrixJobRole = {
  id: string;
  name: string;
  level: string;
  levelRank: number;
  employeeCount: number;
};

export type CompetencyLevelRow = {
  score: number;
  labelEn: string;
  labelTh: string;
  descEn: string | null;
  descTh: string | null;
};

export type MatrixCompetency = {
  id: string;
  key: string;
  group: CompetencyGroupValue;
  nameEn: string;
  nameTh: string | null;
  definitionEn: string | null;
  definitionTh: string | null;
  levels: CompetencyLevelRow[];
  /** FUNCTIONAL only: in the set every position without its own uses */
  defaultFunctional: boolean;
};

/** One person's standing in the open cycle. */
export type CycleStatusRow = {
  id: string;
  name: string;
  jobRoleName: string;
  level: string;
  departmentName: string | null;
  /** who reviews them; null when they report to nobody */
  managerName: string | null;
  assessedCount: number;
  phase: number;
  selfSubmitted: boolean;
  supervisorSubmitted: boolean;
};

export type AssessmentAdminData = {
  /** the cycle being looked at (`?cycle=`), else the current one */
  cycle: CycleSummary | null;
  /** the cycle running today, which matrix edits are weighed against */
  currentCycleId: string | null;
  /** every cycle, newest first */
  cycles: CycleListItem[];
  jobRoles: MatrixJobRole[];
  competencies: MatrixCompetency[];
  /**
   * `"<jobRoleId>:<competencyId>"` → expected level. A key that is absent, or
   * present with `null`, both mean the same thing: that career role is **not
   * assessed** on that competency and it never appears in their gap report.
   */
  matrix: Record<string, number | null>;
  /**
   * Same key → how many people in that career role already carry a score for
   * that competency in the open cycle. This is the blast radius of a change.
   */
  scored: Record<string, number>;
  /**
   * Same key → how many active people the cell reaches: the whole role for a
   * core or managerial competency, only those whose position's functional set
   * includes it for a functional one.
   */
  affected: Record<string, number>;
  /** migration 0017 has run: functional sets per position can be used */
  functionalSetsReady: boolean;
  employees: CycleStatusRow[];
  counts: {
    headcount: number;
    /**
     * People assessed on at least one competency — the denominator of the
     * Self/Supervisor totals, so a role assessed on nothing (C Suite) can
     * never keep the cycle from reading complete.
     */
    assessable: number;
    selfSubmitted: number;
    supervisorSubmitted: number;
    assessedCells: number;
    notAssessedCells: number;
  };
};

/** Functional competencies per job position (server/functional-sets.ts). */
export type FunctionalSetsData = {
  /** migration 0017 has run; before it, sets can be seen but not changed */
  ready: boolean;
  /** the brief's number of functional competencies per position */
  briefSetSize: number;
  competencies: { id: string; nameEn: string; nameTh: string | null; defaultFunctional: boolean }[];
  /** positionId → its own set; a position missing here uses the default set */
  sets: Record<string, string[]>;
};

/** What changing a position's functional set would do, shown before it is saved. */
export type FunctionalSetImpact = {
  positionName: string;
  usesDefault: boolean;
  setSize: number;
  /** the set is not the brief's five — a warning, not a refusal */
  notBriefSize: boolean;
  /** active people in the position */
  people: number;
  /** of them, how many end up assessed on something different */
  peopleChanged: number;
  /** competency ids someone gains / loses */
  added: string[];
  removed: string[];
  /** scores already given this cycle on competencies that leave someone's set */
  scoresOrphaned: number;
};

/** What changing one matrix cell actually did, so the screen can say so. */
export type ExpectedLevelOutcome = {
  jobRoleName: string;
  competencyNameEn: string;
  competencyNameTh: string | null;
  from: number | null;
  to: number | null;
  employeesAffected: number;
  scoresOrphaned: number;
};

/**
 * The same shape every other action answers with — so the shared `ResultBanner`
 * renders it — plus what the change did, for the screen's own accounting.
 */
export type ExpectedLevelResult =
  | { ok: true; message: Bilingual; outcome: ExpectedLevelOutcome }
  | { ok: false; error: Bilingual };

/* =============================================================  /admin/lms */

export type AdminChapterRow = {
  id: string;
  sortOrder: number;
  kind: ChapterKindValue;
  titleEn: string;
  titleTh: string | null;
  summaryEn: string | null;
  summaryTh: string | null;
  bodyEn: string | null;
  bodyTh: string | null;
  minutes: number;
  pages: number | null;
  /** the uploaded video or PDF, when there is one */
  mediaUrl: string | null;
  mediaBytes: number | null;
  /** files a learner can take away */
  files: LessonFile[];
};

export type AdminCourseRow = {
  id: string;
  slug: string;
  titleEn: string;
  titleTh: string | null;
  descriptionEn: string | null;
  descriptionTh: string | null;
  category: CompetencyGroupValue;
  competencyId: string | null;
  competencyName: string | null;
  competencyNameTh: string | null;
  hours: number;
  cover: string | null;
  status: PublishStatusValue;
  /** words the subtitle check should spell this way */
  glossary: string[];
  /** the competency level (1-4) the course brings a learner up to */
  level: number | null;
  /** its place on the path of its competency at its level; null = not on a path */
  pathOrder: number | null;
  chapters: AdminChapterRow[];
  enrolledCount: number;
  completedCount: number;
  certificateCount: number;
  /** learning paths that include this course as a step */
  pathStepCount: number;
  /** questions in its pre/post-test bank; with none the test is generated */
  questionCount: number;
  /** the courses a learner completes before this one */
  prerequisiteIds: string[];
};

export type CompetencyOption = {
  id: string;
  key: string;
  group: CompetencyGroupValue;
  nameEn: string;
  nameTh: string | null;
};

export type LmsAdminData = {
  courses: AdminCourseRow[];
  competencies: CompetencyOption[];
  /** false until migration 0018 creates the prerequisite table */
  prerequisitesReady: boolean;
  counts: {
    total: number;
    published: number;
    draft: number;
    archived: number;
    chapters: number;
    taggedCompetencies: number;
  };
};

/* ========================================================  /admin/employee */

/** The requirement pack's Data Set, one row per person. */
export type AdminEmployeeRow = {
  id: string;
  employeeCode: string;
  name: string;
  nickname: string | null;
  email: string;
  grade: string | null;
  businessUnit: string | null;
  remark: string | null;
  active: boolean;
  jobRoleId: string;
  jobRoleName: string;
  /** the career level the job role carries, e.g. "Level 3: Supervise" */
  level: string;
  departmentId: string | null;
  departmentName: string | null;
  divisionId: string | null;
  divisionName: string | null;
  /** every division the person works in (at least one), the primary one first */
  divisions: { id: string; name: string }[];
  positionId: string | null;
  positionName: string | null;
  managerId: string | null;
  managerName: string | null;
  /** true when a login account is linked to this person */
  hasLogin: boolean;
  reportCount: number;
};

export type OrgEntity = "department" | "division" | "position";

/** A department, division or position — everything shares the same shape. */
export type OrgUnitRow = {
  id: string;
  name: string;
  /** the department a division or position belongs to, when it has one */
  parentId: string | null;
  parentName: string | null;
  employeeCount: number;
  /** divisions under a department; always 0 for the other two */
  childCount: number;
  /** a position's career role; null = any role (positions only) */
  jobRoleId?: string | null;
};

export type JobRoleRow = {
  id: string;
  key: string;
  name: string;
  level: string;
  levelRank: number;
  gradeFrom: string;
  gradeTo: string;
  employeeCount: number;
  /** competencies this career role is assessed on (a non-null expected level) */
  assessedCount: number;
};

export type EmployeeAdminData = {
  employees: AdminEmployeeRow[];
  departments: OrgUnitRow[];
  divisions: OrgUnitRow[];
  positions: OrgUnitRow[];
  jobRoles: JobRoleRow[];
  counts: { active: number; inactive: number; withLogin: number };
};

export type AdminOverviewData = {
  cycle: CycleSummary | null;
  counts: {
    headcount: number;
    /** people assessed on at least one competency; see CycleStatusData */
    assessable: number;
    selfSubmitted: number;
    supervisorSubmitted: number;
    certificates: number;
  };
  departments: DepartmentProgressRow[];
  employees: OverviewEmployeeRow[];
  activity: ActivityFeedRow[];
};
