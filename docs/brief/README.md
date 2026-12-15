# Brief ของโจทย์ (1MOBY) → สถานะในระบบ

The original brief images are `brief-01.png` to `brief-09.png`. This file summarises them as text, so you do not need to read the images every time.
✅ = done · ⛔ = deliberately not done (product owner's decision) · ⏳ = not done yet

## Objective (brief-01)

Build a web app for Competency Assessment that is easy to use and engaging. It must connect to the IDP and the Competency Profile, and to a mock LMS. It must work end-to-end:
- data model
- UX/UI
- score calculation
- automatic IDP
- LMS
- results dashboard

## Scope of Work (brief-01, 02)

| # | Brief requirement | Status / where in the system |
|---|---|---|
| 1 | 180° assessment (Self, Peer, Supervisor) | ✅ Self + Supervisor. ⛔ **No Peer** (owner's decision) |
| 1 | Set competency groups Core / Managerial / Functional and their weights | ✅ Groups. ⛔ **No weights** (owner's decision, 2026-12-15). ⛔ **No KPI** |
| 1 | Score 1–4, no .5, with Behavioral Indicators | ✅ |
| 1 | Total score calculated automatically and compared with the Expected Level | ✅ Each competency's score against its Expected Level, and how many are on target per group. ⛔ **No total or average** (owner's decision, 2026-12-15) |
| 2 | Score and GAP per competency; Radar / Bar / Heatmap | ✅ Dashboard, Team profile, Reports |
| 2 | Automatic strengths and development points | ✅ |
| 3 | Pull the GAP to recommend courses / activities | ✅ Courses are assigned automatically from the score (`src/server/course-assignment.ts`) and become IDP goals automatically |
| 3 | User can add, edit or delete activities in the IDP | ⚠ Changed by owner's decision: **employees cannot add goals themselves**; the system creates them. Managers can add, edit and delete. Employees attach evidence |
| 3 | Track progress + attach evidence | ✅ |
| 4 | LMS mini module | ✅ `/lms` |
| 4 | Pre-test / Post-test, automatic certificate | ✅ Pre-test is mandatory and can be taken only once. Graded on the server (`src/server/course-test.ts`) |
| 4 | Mission / Training Journey | ✅ Learning Path |
| 4 | Finishing a course updates the IDP automatically | ✅ |
| 5 | Dashboard: averages (shown as counts on target), GAP, assessment completion rate, learning statistics | ✅ `/dashboard`, `/reports` |
| 5 | Admin sets the Framework, Expected Level, assessment cycles and permissions | ✅ `/admin/*` |
| 5 | Notify by **email** | ⛔ Not done yet (owner's decision). Notifications are in-app only (`src/lib/delivery.ts`) |
| 5 | Export employees to Excel / link a Google Sheet to import | ✅ Admin → Employees (Import/Export `.xlsx` + Google Sheet) |
| 6 | Points + rewards; points for activities; personal statistics | ✅ `/reward`, `/achievements` |
| 7 | Thai / English | ✅ Every message uses `tt(en, th)` |
| 7 | Works in Google Chrome | ✅ |
| 7 | RBAC / company email only | ✅ RBAC (`src/lib/permissions.ts`) + login IDs restricted to the company domain |
| 7 | Activity Log + Audit Trail | ✅ `/admin/audit` |

## Module 1: Assessment (brief-03 to brief-06)

**1.1 Assessment structure**
- KPI ⛔ removed (not our part).
- Core, 4 competencies:
  - Create Impact
  - Take Ownership
  - Adaptive
  - Collaboration
- Managerial, 4 competencies, depending on level (from Senior up):
  - Process
  - Purpose
  - People
  - Result

**Managerial competencies assessed at each level** (brief-05):

| Level | Process | Purpose | People | Result |
|---|---|---|---|---|
| Senior (2) | – | – | ✓ | ✓ |
| Team Lead (3) | ✓ | ✓ | ✓ | ✓ |
| Manager (4) | ✓ | ✓ | ✓ | ✓ |
| Director (5) | ✓ | ✓ | ✓ | ✓ |
| Specialist (2) | ✓ | – | – | ✓ |
| Specialist Lead (3) | ✓ | – | ✓ | ✓ |
| Expertise (4–5) | ✓ | ✓ | ✓ | ✓ |

**Functional**, 5 competencies, depending on the position:
- ✅ Tied to **Position** (`PositionCompetency`, `src/server/assessed-competencies.ts`).
- ⏳ There are no sets for HR/PMO yet (content work).

**1.2 Rating Scale:**
- 4 Exceeds Expectations
- 3 Meets Expectations
- 2 Needs Improvement
- 1 Unacceptable
- ✅ The labels match the brief.

**1.3 Additions**
- Set the competency groups for each Role / Level. ✅
- Career Path chart (brief-06):
  - Operation G01–G02
  - Senior SR1–SR2 (G03–G04)
  - Team Lead TL1–TL2 (G05–G06)
  - Manager MG1–MG2 (G07–G08)
  - Director (G09–G10)
  - C Suite (G11, level 6)
  - Specialist SP1–SP2
  - Specialist Lead SP3–SP4
  - Expertise EP1–EP4
  - ✅ in migrations 0011 and 0013. C Suite is not assessed.
- Weighting. ⛔ Removed by the owner on 2026-12-15 (KPI removed earlier)
- Score compared with the Expected Level, giving the GAP. ✅ Per competency; no total
- Only competencies with a GAP go into the IDP. ✅
- Managers are notified in the system to finish their assessments. ✅ "Remind supervisors" button in Admin → Assessment.

**1.4 Permissions and reports**
- Company-wide / team GAP report. ✅
- Supervisors see their direct reports.
- Employees see only their own results.
- Employees cannot see their colleagues'. ✅

## Module 2: IDP Profile (brief-07)

- Score + GAP per competency. Radar chart for each person. Heatmap from Team Lead up (Team Profile). ✅
- The supervisor picks a GAP competency as a goal (e.g. "raise negotiation skill from Level 2 to 3"). ✅
- A timeline with start and end dates. ✅
- Manager view: who is developing what, with progress %. ✅

## Module 3: LMS (brief-07, 08)

- **3.1 Training Journey:**
  - Learning Path / Roadmap (e.g. 5 courses + 1 project). ✅
  - Pre/Post-test. ✅
  - Certificate. ✅
  - Courses in a sequence (prerequisites). ✅ `CoursePrerequisite`
- **3.2 Points & Rewards:**
  - Earn points, redeem rewards. ✅
  - Top Learner. ✅ Achievements leaderboard
- **3.3 Content Library:** split by type (Video, PDF). ✅ Including shorts.
- **3.4 Notifications:**
  - Email when a new course arrives in the IDP or a deadline is near.
  - ⚠ In-app only for now: reminders at 7 days and 1 day (`src/server/deadline-reminders.ts`). ⛔ Email.

## 4. Data Set & Field (brief-08)

Employee data columns:
- Employee_ID (3–4 digits only)
- Level
- Role
- Business Unit
- Department
- Division
- Report to
- Remark

✅ Import/export uses these column names (`src/components/admin/EmployeeImport.tsx`). The database enforces numeric-only codes.

## 5. Design

The system can be designed freely, but must follow the company CI. ✅ Brand colours and the login image `/login-brand.webp`.

## 6. Technology Stack & API (brief-08, 09)

| Brief | What we use | |
|---|---|---|
| Node.js TypeScript, Next.js (back + front), React | Next.js 15 App Router, React 19, TS | ✅ |
| Postgres / MySQL | Postgres (Supabase) + Prisma 7 | ✅ |
| SSO login | Company account + password (an OIDC slot exists in `.env.example`) | ⛔ not done yet |
| shadcn/ui + antd | Our own Tailwind components (`src/components/ui`) | ⛔ by agreement (no stack migration) |
| class-validator, field validation | zod (server) + validation in forms | ⛔ by agreement |

## Timeline (brief-09)

| When | Work |
|---|---|
| Jan–Mar 2026 (2569) | UX/UI of all 3 parts + database structure |
| Apr–Jun 2026 | Module 1: assessment + Skill Profile (Radar) |
| Jul–Sep 2026 | Module 2: IDP |
| Oct–Dec 2026 | Module 3: LMS integration, gamification & polish, implementation |
