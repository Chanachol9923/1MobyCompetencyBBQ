/**
 * What pays points, and how many. The amounts live in the `PointRule` table and
 * an administrator sets them under Manage rewards; the ones here are only where
 * a fresh database starts. Safe on client and server.
 *
 * Badges carry their own points (`Badge.points`) and a learning path its
 * project's (`LearningPath.projectPoints`). Shorts earn nothing: they are for
 * browsing, not for scrolling after points.
 */
export const DEFAULT_POINT_RULES = {
  /** finishing one chapter of a course */
  chapter: 10,
  /** taking the pre-test, whatever the score */
  preTest: 5,
  /** passing the post-test, awarded with the certificate */
  postTest: 20,
  /** reading a document to the last page */
  document: 10,
  /** a development goal in the IDP reaching 100%, once per goal */
  idpGoal: 20,
  /** a chest in a stronghold of the plan, before each course's post-test */
  planChest: 10,
  /** the big one, for everything a competency's plan asks for */
  planKeep: 50,
  /** every day the fire is fed */
  streakDay: 1,
  /** the milestones along a run of days */
  streak3: 5,
  streak14: 30,
  streak60: 80,
  streak180: 150,
  /** day 500 and every hundred days after it */
  streakLong: 100,
};

export type PointRuleKey = keyof typeof DEFAULT_POINT_RULES;
export type PointRules = Record<PointRuleKey, number>;

export const POINT_RULE_KEYS = Object.keys(DEFAULT_POINT_RULES) as PointRuleKey[];

/**
 * What can be switched off: every rule, and the points that badges hold. The
 * self assessment pays through a badge of its own, so it has its own switch.
 */
export const POINT_SWITCHES = [...POINT_RULE_KEYS, "badge", "selfAssessment"] as const;
export type PointSwitch = (typeof POINT_SWITCHES)[number];
export type PointSwitches = Record<PointSwitch, boolean>;

/** The most one rule may pay; the table has the same limit. */
export const MAX_RULE_POINTS = 1000;
