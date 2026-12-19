/**
 * The permission vocabulary. Roles are rows in the database and an admin can
 * re-point them at any time, but the *keys* are code: every server action and
 * page checks one of these, so they have to be a closed set the compiler knows.
 */
export const PERMISSIONS = {
  // own data
  SEE_OWN_RESULT: "see_own_result",
  RUN_SELF_ASSESSMENT: "run_self_assessment",
  WORK_OWN_IDP: "work_own_idp",
  TAKE_COURSES: "take_courses",
  REDEEM_REWARDS: "redeem_rewards",

  // team
  SEE_TEAM_RESULT: "see_team_result",
  REVIEW_DIRECT_REPORTS: "review_direct_reports",
  SET_TEAM_IDP_GOALS: "set_team_idp_goals",

  // organisation
  SEE_COMPANY_REPORT: "see_company_report",
  EXPORT_EMPLOYEE_LIST: "export_employee_list",

  // administration
  MANAGE_FRAMEWORK: "manage_framework",
  MANAGE_CYCLE: "manage_cycle",
  MANAGE_LMS: "manage_lms",
  MANAGE_REWARDS: "manage_rewards",
  MANAGE_USERS: "manage_users",
  MANAGE_ROLES: "manage_roles",
  SEND_ANNOUNCEMENTS: "send_announcements",
  VIEW_AUDIT_LOG: "view_audit_log",
  MANAGE_PROBLEMS: "manage_problems",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export type PermissionMeta = {
  key: PermissionKey;
  nameEn: string;
  nameTh: string;
  category: "own" | "team" | "organisation" | "administration";
  descEn: string;
  descTh: string;
  /** the clause in the client requirement pack this comes from */
  source: string;
};

export const PERMISSION_CATALOGUE: PermissionMeta[] = [
  {
    key: PERMISSIONS.SEE_OWN_RESULT,
    nameEn: "See own result",
    nameTh: "ดูผลประเมินของตัวเอง",
    category: "own",
    descEn: "Own scores, gaps, IDP and certificates.",
    descTh: "คะแนน แผนพัฒนา และใบรับรองของตัวเอง",
    source: "1.4",
  },
  {
    key: PERMISSIONS.RUN_SELF_ASSESSMENT,
    nameEn: "Run self assessment",
    nameTh: "ประเมินตนเอง",
    category: "own",
    descEn: "The competencies their role is assessed on.",
    descTh: "ประเมินเฉพาะสมรรถนะที่บทบาทของตัวเองต้องประเมิน",
    source: "1.1",
  },
  {
    key: PERMISSIONS.WORK_OWN_IDP,
    nameEn: "Work on own IDP",
    nameTh: "ทำตามแผนพัฒนาของตัวเอง",
    category: "own",
    descEn: "See the plan, work through it and attach evidence.",
    descTh: "ดูแผน เรียนตามแผน และแนบหลักฐาน",
    source: "2.2",
  },
  {
    key: PERMISSIONS.TAKE_COURSES,
    nameEn: "Take courses and earn certificates",
    nameTh: "เรียนคอร์สและรับใบรับรอง",
    category: "own",
    descEn: "Learning path, pre/post test, certificate.",
    descTh: "เส้นทางการเรียนรู้ แบบทดสอบก่อนและหลังเรียน และใบรับรอง",
    source: "3.1",
  },
  {
    key: PERMISSIONS.REDEEM_REWARDS,
    nameEn: "Collect points and redeem rewards",
    nameTh: "สะสมคะแนนและแลกของรางวัล",
    category: "own",
    descEn: "Points, leaderboard and rewards.",
    descTh: "คะแนนสะสม อันดับ และของรางวัล",
    source: "3.2",
  },
  {
    key: PERMISSIONS.SEE_TEAM_RESULT,
    nameEn: "See team results",
    nameTh: "ดูผลประเมินของทีม",
    category: "team",
    descEn: "Direct reports only, never the whole company.",
    descTh: "เฉพาะลูกทีมของตัวเอง ไม่เห็นทั้งบริษัท",
    source: "1.4 / 2.1",
  },
  {
    key: PERMISSIONS.REVIEW_DIRECT_REPORTS,
    nameEn: "Review direct reports",
    nameTh: "ประเมินลูกทีม",
    category: "team",
    descEn: "The manager's half of the 180° assessment.",
    descTh: "ให้คะแนนลูกทีมในฐานะหัวหน้า",
    source: "Scope 1",
  },
  {
    key: PERMISSIONS.SET_TEAM_IDP_GOALS,
    nameEn: "Set development goals for the team",
    nameTh: "ตั้งเป้าหมายพัฒนาให้ลูกทีม",
    category: "team",
    descEn: "Pick a competency that is below target and set the timeline.",
    descTh: "เลือกสมรรถนะที่ยังไม่ถึงเป้าและตั้งช่วงเวลา",
    source: "2.2",
  },
  {
    key: PERMISSIONS.SEE_COMPANY_REPORT,
    nameEn: "See company report",
    nameTh: "ดูรายงานทั้งบริษัท",
    category: "organisation",
    descEn: "The gap analysis of the whole company, with exports.",
    descTh: "ดูและส่งออกรายงานช่องว่างสมรรถนะของทั้งบริษัท",
    source: "1.4",
  },
  {
    key: PERMISSIONS.EXPORT_EMPLOYEE_LIST,
    nameEn: "Export employee list",
    nameTh: "ส่งออกรายชื่อพนักงาน",
    category: "organisation",
    descEn: "Managers can export their own team only.",
    descTh: "หัวหน้าส่งออกได้เฉพาะทีมของตัวเอง",
    source: "Scope 5",
  },
  {
    key: PERMISSIONS.MANAGE_FRAMEWORK,
    nameEn: "Manage competency framework",
    nameTh: "จัดการกรอบสมรรถนะ",
    category: "administration",
    descEn: "Competencies and expected levels.",
    descTh: "สมรรถนะและระดับที่คาดหวัง",
    source: "Scope 5",
  },
  {
    key: PERMISSIONS.MANAGE_CYCLE,
    nameEn: "Manage assessment cycle",
    nameTh: "จัดการรอบการประเมิน",
    category: "administration",
    descEn: "Cycle dates, reminders and completion tracking.",
    descTh: "วันที่ของแต่ละรอบ การเตือน และความคืบหน้า",
    source: "Scope 5",
  },
  {
    key: PERMISSIONS.MANAGE_LMS,
    nameEn: "Manage courses",
    nameTh: "จัดการคอร์ส",
    category: "administration",
    descEn: "Courses, chapters and content types.",
    descTh: "คอร์ส บทเรียน และประเภทเนื้อหา",
    source: "3.3",
  },
  {
    key: PERMISSIONS.MANAGE_REWARDS,
    nameEn: "Manage rewards and badges",
    nameTh: "จัดการของรางวัลและเหรียญตรา",
    category: "administration",
    descEn: "Rewards, stock, badges and redemptions.",
    descTh: "ของรางวัล สต๊อก เหรียญตรา และการแลก",
    source: "3.2",
  },
  {
    key: PERMISSIONS.MANAGE_USERS,
    nameEn: "Manage users",
    nameTh: "จัดการผู้ใช้งาน",
    category: "administration",
    descEn: "Employees, org structure and account approval.",
    descTh: "พนักงาน โครงสร้างองค์กร และการอนุมัติบัญชี",
    source: "Scope 5",
  },
  {
    key: PERMISSIONS.MANAGE_ROLES,
    nameEn: "Manage roles and permissions",
    nameTh: "จัดการบทบาทและสิทธิ์",
    category: "administration",
    descEn: "Create roles and decide what each one can do.",
    descTh: "สร้างบทบาทและกำหนดว่าแต่ละบทบาททำอะไรได้",
    source: "Scope 5 / 7",
  },
  {
    key: PERMISSIONS.SEND_ANNOUNCEMENTS,
    nameEn: "Send announcements and reminders",
    nameTh: "ส่งประกาศและการแจ้งเตือน",
    category: "administration",
    descEn: "In-app and email notification rules.",
    descTh: "กฎการแจ้งเตือนในระบบและทางอีเมล",
    source: "3.4",
  },
  {
    key: PERMISSIONS.VIEW_AUDIT_LOG,
    nameEn: "View the activity log",
    nameTh: "ดูประวัติการใช้งาน",
    category: "administration",
    descEn: "Who changed what, and when.",
    descTh: "ใครแก้อะไร เมื่อไร",
    source: "7",
  },
  {
    key: PERMISSIONS.MANAGE_PROBLEMS,
    nameEn: "Handle problem reports",
    nameTh: "จัดการปัญหาที่ผู้ใช้แจ้ง",
    category: "administration",
    descEn: "See every report, claim it, and mark it fixed.",
    descTh: "ดูปัญหาที่แจ้งเข้ามา รับเรื่อง และแจ้งว่าแก้แล้ว",
    source: "Support",
  },
];

/** The three roles the system ships with, and what they can do out of the box. */
export const DEFAULT_ROLES: {
  key: string;
  nameEn: string;
  nameTh: string;
  description: string;
  sortOrder: number;
  permissions: PermissionKey[];
}[] = [
  {
    key: "employee",
    nameEn: "Employee",
    nameTh: "พนักงาน",
    description: "Sees and works on their own results, development plan and learning.",
    sortOrder: 1,
    permissions: [
      PERMISSIONS.SEE_OWN_RESULT,
      PERMISSIONS.RUN_SELF_ASSESSMENT,
      PERMISSIONS.WORK_OWN_IDP,
      PERMISSIONS.TAKE_COURSES,
      PERMISSIONS.REDEEM_REWARDS,
    ],
  },
  {
    key: "manager",
    nameEn: "Manager",
    nameTh: "หัวหน้างาน",
    description: "Everything an employee can do, plus their team's results, reviews and plans.",
    sortOrder: 2,
    permissions: [
      PERMISSIONS.SEE_OWN_RESULT,
      PERMISSIONS.RUN_SELF_ASSESSMENT,
      PERMISSIONS.WORK_OWN_IDP,
      PERMISSIONS.TAKE_COURSES,
      PERMISSIONS.REDEEM_REWARDS,
      PERMISSIONS.SEE_TEAM_RESULT,
      PERMISSIONS.REVIEW_DIRECT_REPORTS,
      PERMISSIONS.SET_TEAM_IDP_GOALS,
      PERMISSIONS.EXPORT_EMPLOYEE_LIST,
    ],
  },
  {
    key: "admin",
    nameEn: "Administrator",
    nameTh: "ผู้ดูแลระบบ",
    description: "HR. Runs the system and the competency framework; is not assessed.",
    sortOrder: 3,
    permissions: [
      PERMISSIONS.SEE_TEAM_RESULT,
      PERMISSIONS.SEE_COMPANY_REPORT,
      PERMISSIONS.EXPORT_EMPLOYEE_LIST,
      PERMISSIONS.MANAGE_FRAMEWORK,
      PERMISSIONS.MANAGE_CYCLE,
      PERMISSIONS.MANAGE_LMS,
      PERMISSIONS.MANAGE_REWARDS,
      PERMISSIONS.MANAGE_USERS,
      PERMISSIONS.MANAGE_ROLES,
      PERMISSIONS.SEND_ANNOUNCEMENTS,
      PERMISSIONS.VIEW_AUDIT_LOG,
      PERMISSIONS.MANAGE_PROBLEMS,
    ],
  },
];

export function can(
  permissions: readonly string[] | undefined,
  key: PermissionKey,
): boolean {
  return Boolean(permissions?.includes(key));
}

export function canAny(
  permissions: readonly string[] | undefined,
  keys: PermissionKey[],
): boolean {
  return keys.some((k) => can(permissions, k));
}
