# CLAUDE.md — 1Moby Comprehensive Assessment System

Claude Code reads this file automatically. These are rules for any Claude working in this repo.
- Current status and the work left: `docs/HANDOFF.md`
- The brief and where each item lives in the system: `docs/brief/README.md`
- **What the owner asked for over months of chat — decisions, reasons, preferences, past mistakes:** `docs/PROJECT-CONTEXT.md`. Read it before changing behaviour or UI.
- ER diagram and data dictionary: `docs/erd/`

The team speaks Thai. Answer in Thai unless asked otherwise. Write code, comments and commit messages in English.

## What this is

A school project for 1MOBY:
- competency assessment (180°: self + supervisor)
- gap analysis
- IDP
- mini LMS with pre/post-tests and certificates
- points and rewards
- admin

Deployment:
- `main` on GitHub auto-deploys to Vercel: https://1moby-competency-bbq.vercel.app
- **Every push to `main` goes live.**

Stack:
- Next.js 15 App Router, React 19, TypeScript, Tailwind v4
- Prisma 7 (adapter-pg) on Supabase Postgres
- Auth.js v5
- zod
- Vercel Blob for uploaded videos and PDFs
- Typhoon API (OpenAI-compatible) for subtitles (ASR), PDF OCR and the study assistant

## ⚠ Hard rules: know which database `.env` points at

There are two ways to work, described in `docs/ONBOARDING-TH.md`. **If you don't know which one this machine uses, ask the human before any database command.**

**Mode 1 — their own Supabase project.** This is a teammate's fork plus their own Vercel.
- `npm run db:migrate` and `npm run db:seed` are fine here.
- Writing test data is fine here.
- Their work reaches production only through a Pull Request to the main repo. The owner migrates production before merging.

**Mode 2, or the owner's machine — `.env` is the PRODUCTION database.** The live site uses the same data, so a wrong write is real damage.

1. **Never run `npx prisma migrate deploy` / `npm run db:migrate` without the human's explicit OK in chat**, every time.
2. **Never run `npm run db:seed` against production.** It upserts the source data and would overwrite admin edits made on the site.
3. **Never write test data to the database.** No test submissions, fake employees or "just checking" inserts.
   - Read-only queries are fine.
   - To test writes, use the local database. See "Local database" below.
   - **Uploading a file from localhost puts it in the real file store**, whatever the database is: `BLOB_READ_WRITE_TOKEN` in `.env` is the live one. Block `vercel.com/api/blob` in the browser when testing an upload. Replacing `window.fetch` does not stop it, because the library keeps its own.
4. **A migration that deletes data** (DROP, DELETE, destructive ALTER) goes in its own file, with separate approval.
5. **Deploy order when the schema changes:**
   1. Write the code and the migration.
   2. Commit locally.
   3. The human approves, then migrate.
   4. Then `git push`.

   Pushing first breaks the live site, because the code expects the new schema.

   **Dropping a column is the other way round:** push the code that no longer reads it, wait for the deploy, then migrate.

**In both modes:**

6. **Never print secrets:**
   - DB password, `AUTH_SECRET`, `CRON_SECRET`, `BLOB_READ_WRITE_TOKEN`, `TYPHOON_API_KEY`, Supabase keys
   - account passwords

   Never commit `.env` or `.env.local`.
7. **Don't sign in on the production site to test.** Test on localhost.

## Local database (safe playground)

```bash
npm run db:dev          # PGlite (real Postgres in WASM) on 127.0.0.1:5433; leave it running
```

Then, in another shell, point both URLs at it. Shell variables win over `.env`, because dotenv never overrides them.

```bash
export DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5433/postgres
export DIRECT_URL=$DATABASE_URL
npx prisma migrate deploy && npx prisma db seed && npm run dev
```

- Always check that Prisma prints `at "127.0.0.1:5433"` before you trust that a command is local.
- The local data is the seed only. Courses an admin created on the site, and uploaded videos and PDFs, exist only in production.

## Commands

- `npm run dev` — dev server on :3000. On Windows PowerShell use `npm.cmd`.
- `npx tsc --noEmit -p .` — type-check. Run before every commit.
- `npx next build` — full build. Run before pushing anything big.
- `npx prisma generate` — after editing `prisma/schema.prisma`.
- `npm run db:check` — read-only health check.
- `node --conditions react-server --import tsx scripts/demo-data.ts` — sample staff, courses, cycles and activity that look like real use (every id starts with `demo-`). Without a flag it only checks; `--write` adds them, `--undo` removes them all. On the live database both need the human's OK.
- `npx tsx scripts/course-slides.ts` — makes the slide PDFs of every chapter from `scripts/slides/*.txt` (needs Chrome and the internet for the fonts). `--attach-local` puts them in the local database; `--publish` uploads to the real file store and writes to the database in `.env`, so it needs the human's OK.
- **Do not run prettier.** There is no config, so it reformats whole files. There is no eslint config either.

## Conventions

- **Every user-facing string is bilingual:**
  - Client: `const { tt } = useT(); tt("English", "ไทย")`.
  - Server actions return `{ en, th }` messages.
- **Server code:**
  - Server logic lives in `src/server/*`.
  - Guards and permissions are in `src/lib/permissions.ts` and `src/server/session.ts`.
  - Validate input with zod on the server.
  - Never trust the client for scores. Tests are graded on the server in `src/server/course-test.ts`.
- **Migrations are hand-written SQL:**
  - Location: `prisma/migrations/00NN_name/migration.sql`. The latest is `0040_video_watch`. `0024_drop_score_weights` waits on the branch `drop-score-weights`: it drops columns the old live code reads, so merge and run it only after the code without weights is live.
  - Keep `schema.prisma` in sync.
  - New tables need `ENABLE ROW LEVEL SECURITY`.
  - Add CHECK constraints the way existing files do.
  - If a migration adds seed rows, add the same rows to `prisma/seed.ts`. On a fresh DB the migration runs before any course exists.
- **UI primitives** live in `src/components/ui`; motion helpers in `src/lib/motion.ts`.
  - **Keep the existing layout when asked to "polish" or "improve".** Change details, not structure, unless the owner asks for a new look.
- **Commits:**
  - One topic per commit.
  - The message explains *why*.
- **Bash gotcha:** heredocs can turn `\n` and `\uXXXX` in code into real characters. Edit code that contains escapes with the Edit/Write tools.
- **Temporary DB scripts:**
  - Put them in `scripts-tmp-*.ts` (gitignored).
  - Run with `node --env-file=.env --env-file=.env.local --conditions react-server --import tsx scripts-tmp-x.ts`.
  - Delete them afterwards.

## Testing the UI locally

Set `NEXT_PUBLIC_ENABLE_DEMO_LOGIN="true"` in your own `.env`. Then click the Login ID field and pick a seeded account:
- `neo.hro@1moby.com` — HROD admin
- `boss.kit@1moby.com` — manager
- `apisit.nak@1moby.com` — employee

Signing in from a script on the localhost page:
1. GET `/api/auth/csrf`.
2. POST `/api/auth/callback/test`:
   - form-urlencoded fields: `account`, `csrfToken`, `callbackUrl`
   - header: `X-Auth-Return-Redirect: 1`

## Decisions already made by the product owner (don't reopen)

- **No KPI and no weights.** The owner removed the Core / Functional / Managerial weighting from the whole system on 2026-12-15; do not bring it back.
- **Assessment scores are never averaged or added up, and never shown with a decimal.** Each competency is its own subject and keeps its own whole score 1–4; Core, Functional and Managerial are unrelated. There is no overall score.
  - To sum up, count: "3 of 4 on target", always per group (`tallyByGroup` in `src/components/profile/gap.ts`). Over several people, count people (`PeopleBars` in `/reports`).
  - One level below the expected score is ควรพัฒนา (Development); two or more below is ต้องพัฒนาเร่งด่วน (Critical). `verdictFor` exists in three files; change them together.
  - Progress percentages (IDP, courses, how much of a review is done) are not scores and stay.
- **No peer assessment. No SSO yet. No email yet.** Email channels are hidden in `src/lib/delivery.ts`.
- **No move to shadcn/antd/class-validator.** This is listed in README under "Deliberate differences from the brief".
- **Pre-test** is mandatory and taken once.
  - A pre-test shows the score only.
  - **A test under way holds the page** (owner, 2026-12-19): once its questions are in, the dialog has no X or Cancel, Escape and a click outside do nothing (`locked` on `Modal`), the browser's Back stays on it and a reload asks first; the side panel, Moby's window and the note step away while it is open. Only handing it in ends it.
  - A post-test pass reveals the answer key; a failed post-test shows right/wrong only.
- **Functional competencies depend on the employee's Position** (`PositionCompetency`). With no set, they fall back to `Competency.defaultFunctional`. Single source: `src/server/assessed-competencies.ts`.
  - **No new functional competency can be made in the system** (owner, 2026-12-20): no button, no dialog, no server action. A position only chooses among the ones there are.
- **Course assignment:**
  - A course is assigned when score < course level ≤ expected level.
  - It is due in 30 days.
  - It creates an IDP goal automatically.
  - It is withdrawn when the gap closes, unless the employee has started it.
- **A goal is a course to take** (owner, 2026-12-18): the manager's Add goal form has no "Development activity" and no "No course"; coaching and on-the-job training are not in the system (`activity` is always ONLINE_COURSE; the enum stays for old rows). The server refuses a goal without a course and the same course twice in one plan.
- **Employees cannot add, edit or delete their own IDP goals.** The system and their manager do that. Employees attach evidence.
- **Courses are taken in the order of their learning path** (see the admin bullet below), enforced on the server, **and no level is skipped** (owner, 2026-12-19): the published courses of the lower levels of the same competency come first, except the levels the person already has by their latest supervisor score. At level 1 with 3 expected: level 2, then level 3; at 2: straight to level 3. Anyone who already has progress in a course keeps access. The per-course list of "courses to finish first" was removed (owner, 2026-12-18); `CoursePrerequisite` stays, unread, until a migration drops it. A locked course's card says "Locked: see what comes first" and opens "Learning path" (`WayIn` in `CourseCard.tsx`; owner, 2026-12-18): a trail drawn top to bottom, few words. Each stop is a round mark with its path number (1.1, 1.2; a check once done, green line behind it, dashed ahead), the next one has "Start here", and the trail ends at an orange flag: "The course you want" and its name.
- **C Suite** (level 6, G11) is not assessed.
- **Org chart rules** (`src/lib/org-rules.ts`, enforced on the server, in the import, and in the admin form):
  - A position carries its career role (`Position.jobRoleId`). Picking the position sets the role, and a mismatch is refused.
  - A supervisor sits on a higher career level. The only equal-level exception: a specialist-track person (Specialist, Specialist Lead, Expertise) under a management-track one.
  - The employee form is four numbered steps: Department → Divisions → Position → Reports to. A step that cannot be used yet stays visible as a grey locked box; nothing is hidden.
  - Divisions are required: at least one of the department's divisions, no upper limit, picked from a multi-select dropdown (table `EmployeeDivision`). The first one ticked is the main one and is also kept in `Employee.divisionId`.
  - Grade is not asked in the form. An existing grade stays as it is; the import can still set it. Business unit is not asked; it is saved as the department's name.
- **Assessment cycles go by their dates** (`src/lib/cycle-phase.ts`): upcoming before `startsAt`, active through the end of `endsAt`, then ended. The stored `status` is not trusted.
  - "The current cycle" (`findCurrentCycle` in `src/server/competency.ts`) is the one running today, else the last one that started. An upcoming cycle is never current.
  - HR sets a cycle up ahead (name, dates and expected levels) and can edit or delete it only until it starts. Started and ended cycles are read-only. Cycles may not overlap.
  - **Expected levels belong to a cycle** (owner, 2026-12-19; table `CycleExpectedLevel`): "New cycle" has two steps, the dates and then the levels, copied from the latest cycle; a cycle that has not started is changed on its own page, a started one shows them locked. Read them only through `loadAssessmentRules(cycleId?)` (the current cycle when left out). `ExpectedLevel` is only what the first cycle starts from. On the first days of a cycle the daily job (`/api/keepalive`) assigns the courses its levels call for.
- **Learning streak** (`src/lib/streak.ts`, table `LoginDay`): the first page of a day, whichever it is, feeds the fire by itself and plays the scene over the page (`src/components/streak/`). Accounts without the Achievements page (administrators) have no fire. There is no button for it; the owner removed it on 2026-12-16.
  - Missing 1–3 days freezes it. It melts after as many days in a row as were missed; the number holds while frozen and the repair days are added when it melts. Missing again mid-repair re-freezes it.
  - Missing more than 3 days turns it to stone: the run is lost and starts again at 1.
  - On the dashboard and Achievements the flame then flies into the streak card (`streak-flight.ts`); on any other page the scene simply closes. There is no flame in the menu; the owner removed it on 2026-12-16.
  - Each day fed pays 1 point. Milestones on the way pay more: plain points on days 3, 14, 60 and 180 and then every 100 days from 500 (`pointMilestones`), badges on days 7, 30, 100 and 365. A milestone is paid once per run, keyed by the day the run started.
- **The page is called Achievements (ความสำเร็จ); the things on it are badges.** It lives at `/badges` and the old `/achievements` addresses redirect there for good, so do not swap them back. An administrator has no such menu item: badges and issued certificates are tabs of `/admin/reward` (`?tab=badges`, `?tab=certificates`; owner, 2026-12-16).
- **The ranking starts over with each assessment cycle**: the podium and the leaderboard count points, courses and certificates since the cycle's `startsAt`, and `CycleTimer`, on the line of the page's name, shows how long is left. Balances and the learning streak do not reset.
- **The podium is calm on purpose.** The owner found a 3.5-second rotation with quick moves rushed; it is 9 seconds with slow, soft curves.
- **The streak card stands in two places, the dashboard and Achievements** (`src/components/streak/StreakCard.tsx`). On the dashboard it replaced the Core / Functional / Goals met tiles for everyone (owner, 2026-12-16). It shows seven days with today in the middle, so only three days ahead. Today is the biggest circle; a day with a reward stands between it and an ordinary day, a grey dashed circle until it is collected and coloured after, with **no animation**; the owner had it removed on 2026-12-16 (`StreakDays.tsx`).
- **Badges are permanent or come back every assessment cycle** (`Badge.perCycle`), and an administrator chooses which.
  - `EmployeeBadge.cycleKey` is empty for a permanent badge and the cycle's key for one that recurs, so one can be earned again in each cycle.
  - **An administrator picks a badge's picture** (owner, 2026-12-19; `Badge.icon`, the Picture row in the badge dialog): a name in `BADGE_ICONS` (`components/profile/BadgeMedal.tsx`), drawn in the badge's colour. Empty keeps the picture it has by its key. Always draw a badge with `badgeIcon(badge)`, and select `icon` wherever `tone` is.
  - **An administrator can put a badge together** (owner, 2026-12-19; `Badge.design`, `BadgeDesigner` in the badge dialog, drawn by `BadgeArt`, data in `src/lib/badge-design.ts`): a base, a ribbon and an icon, each in one of twelve colours drawn in its own tone (a base darker than a ribbon of the same colour), the badge's title as text; all but the base move up or down. Shuffle never repeats another badge's look. The count of an every-cycle badge sits in the middle of the ribbon. The look is the badge's only colour setting: the old Colour field is gone, and the dialog always opens the designer (an old badge without a design starts from a fresh one; until saved it still shows the plain medal). An every-cycle badge is not stacked: Achievements shows one copy for each cycle it was earned in (`BadgeCard.cycles`), the cycle written large on its ribbon ("Q2 2026", `cycleLabel`), plus one to earn while this cycle's is not yet earned. In the designer a part is picked by pressing it on the preview and moved by dragging it; there are eleven bases and thirteen ribbons (the last of each after the owner's pictures of 2026-12-19: starburst, rosette, stars; banner, splay, flags, over, lanyard). The text has two lines (`t1`, `t2`); the first starts as the badge's title.
  - **Every badge is earned by itself; nobody grants one by hand** (owner, 2026-12-19). `Badge.rule` (`src/lib/badge-rule.ts`) holds up to 3 ways to earn it (any one will do), each of up to 4 conditions (all must hold), in the manner of Moodle's criteria; "Already holds the badge" chains tiers. Each condition is measured in `src/server/badge-facts.ts`; choices are grouped (Learning, Assessment and IDP, Activity, Badges) and include a specific course, pre-tests, first-try passes, Shorts, competencies above target, team reviews (managers), goals on time, evidence, days on the system, rewards redeemed, problem reports and badges earned. The screens say condition / เงื่อนไข, never trigger (owner, 2026-12-19). The course and badge pickers search as you type (`SearchPick`). An every-cycle badge counts within the cycle. A badge from before rules reads its `source`/`target` as a rule (`ruleOf`); `source`/`target` are still written for a one-condition rule (`legacyOf`) for the streak track. A badge with no rule says "No condition yet" and is never given. The editor shows how many people meet the rule today (read only). Withdrawing stays. The course editor's details have a Badges group (`studio/CourseBadges.tsx`): the badges whose trigger names this course, and "Create a badge for this course", which opens a short badge form locked to this course (owner, 2026-12-19): the title is the course's name, "Graduate" is the second line of text, and the only extras are about this course (a lowest post-test score, passing it on the first try); anything else is set under Rewards → Badges. Each listed badge has edit and delete buttons (delete waits 8 seconds with Undo; a badge somebody holds cannot be deleted); edit opens the same form with its values; conditions set under Badges are kept as they are and named under the form. Creating and editing there can be undone. The Badges tab filters by category, which comes from what a badge's trigger counts first (`categoryOf`: Learning, Assessment and IDP, Activity, Tiers, No condition); there is no category field.
  - **Badges and certificates are always in English** (owner, 2026-12-19): the badge form asks for one title, and names and certificate subjects never follow the app's language (`nameTh`/`titleTh` stay, unread, for now).
  - **A badge of every cycle is never taken away** (owner, 2026-12-19): once earned it stays in colour on Achievements, each cycle's copy stands on its own, and the collection counts it as earned. The collection filters by type: All, Yours for good, Every cycle.
  - Every award goes through `src/server/badges.ts`: the badge, its points and the notification are written in one transaction. `settleBadges` gives whatever is due.
- **One colour per category across the site** (owner, 2026-12-19): result charts (radar, skill bars, level ladders) use `groupColor(g)` from `components/profile/gap.ts`, which is the island's `BIOMES[g].main` (Core green, Functional blue, Managerial orange).
- **The Rewards page wears the IDP map's look** (owner, 2026-12-19): the balance on a banner drawn like the course overview's (owner, 2026-12-20: `RewardScene` in `components/reward/`, vector: the same hills and dashed way, ending at an open treasure chest full of gold; only a light white wash on the left and a thin edge, so it does not melt into the page), then the rewards (each with a real photo filling the top of its card, `public/reward/<image>.webp`, from Unsplash under its free licence (owner, 2026-12-19: real photos, not drawn); an unknown `image` is a gift; an administrator can upload a picture of their own in the reward dialog, kept in Blob storage under `rewards/pictures/`, `src/lib/reward-picture.ts`), then How to earn points.
- **What pays points is set by an administrator** under Rewards → "Edit How to earn points" (table `PointRule`; the defaults are in `src/lib/point-rules.ts`). Each has an amount and an on/off switch.
  - Read amounts only through `src/server/point-rules.ts` (`getPointRules`, `getBadgePay`), for awards and for screens alike. Something switched off reads as 0, and a screen must say nothing about points that are 0, never "+0".
  - Badges carry their own points (`Badge.points`) under one shared switch; the self assessment badge has its own. A badge is still given while its points are off.
  - A change counts from the next award. The ledger is never rewritten.
  - **Shorts pay nothing.** A self assessment pays through its badge (Self Aware, 30, every cycle).
  - Each is paid once; the unique index `PointLedger_award_once` enforces it. A new kind of point needs its `refType` added there.
- **Shorts have one big button above "Assigned to you"** (`ShortsButton` in `src/app/(app)/lms/MediaViews.tsx`), with no thumbnail and no clip. The owner replaced the small auto-playing window with it on 2026-12-15. **Shorts cannot be shared:** no copy-link button in the feed.
  - **Every short belongs to a course** (`ShortVideo.courseId`, required when an administrator saves one). It is listed beside the chapters on the course page, the Shorts tab groups by course, and `/lms/shorts?course=<slug>` plays only that course's. A short of a hidden course is hidden.
- **What concerns the person comes first** on every Learning tab (`src/server/learning-relevance.ts`): assigned and not finished (soonest due), then started, then their position's competencies, then the rest, finished last. Shorts put the unwatched ones first, then this order. A course that can be studied now always comes before one still locked (owner, 2026-12-18).
- **Learning has three tabs: Courses, Shorts, Learning history.** Training journeys were taken out of the whole system (owner, 2026-12-18): no tab, no admin screen, no points or history for them; `/lms/path/*` and `/admin/lms/journeys` redirect. Their tables stay, unread, until a migration drops them; badges already given from them stay. `src/server/journeys.ts` remains only for the walk the IDP trails are drawn from. The owner removed the Documents tab (2026-12-15); do not bring it back. `/lms/documents/[id]` stays because the study assistant's sources link to it, and so does the admin upload screen.
  - The history (`src/server/learning-history.ts`) lists a course once a chapter is finished or a test is taken, not when it is merely opened.
- **There is no Announcements page for staff; announcements are read in the bell** (owner, 2026-12-16). HR writes them at `/admin/announcement`.
  - `listMyNotifications` reads them from the `Announcement` table itself, not from the copy sent at publishing, so later joiners see them and an unpublished one disappears from every bell.
  - The bell filters by category (`NotificationList.tsx`): all, announcements, assessment and plan, learning, rewards, system.
- **Pressing a notification goes straight to the very spot it is about** (`src/lib/point-out.ts`): the page opens the right tab, scrolls there and the thing glows once. So a new notification needs an exact `href` (`/idp?goal=`, `/badges?badge=`, `/assessment#result`, `/lms/<slug>`). Only one without an `href`, such as an announcement, opens as a card.
  - **A new notification also shows in the bottom right corner for a few seconds** (`NotificationPops`), once per browser. The bell reads `/api/notifications` when the page changes, after a finished action, when the tab comes back to the front, and once a minute while it is in front.
  - One about a badge shows that badge's medal, and one about a certificate the certificate's icon (`NotificationIcon`). The server recognises them by the address (`?badge=<key>`) or, for older ones, by the English title.
- **Pinned badges** (table `BadgePin`, `setBadgePins` in `src/server/engagement.ts`): anyone but an administrator can pin up to three badges they have earned, in this cycle or an earlier one. The three round places are on the right of the dashboard banner and on Achievements, and pressing one opens the picker right there (`BadgeSlots` in `src/components/profile/BadgePins.tsx`). They show beside the name in the menu, on the leaderboard and on the podium (`BadgeMedals`). The server checks that each is earned.
  - `Employee.featuredBadgeId` is the single pin from before; nothing reads it. Drop it in a later migration, after this code is live.
- **Reports is a tab of Team Profile** for a manager (`/team-profile/reports`), not a menu item (owner, 2026-12-16). `/reports` serves an employee's own report and an administrator, who has no Team Profile and so keeps the menu item.
- **The dashboard and "Your result" on Assessment draw scores with one component** (`src/components/profile/CompetencyPanel.tsx`). A group with three or more competencies has the radar; with one or two, which cannot make a radar, the list takes the full width. The result in Reports and at the end of an assessment (`GroupResults`) and the selected employee in Team Profile follow the same rule: a small group shows plain bars only, never a level ladder (owner, 2026-12-19).
- **An administrator edits a course in one place** (`/admin/lms` → `/admin/lms/[courseId]`, `src/components/admin/studio/`), in the manner of YouTube Studio: details, chapters, test questions and Shorts are sections of the course, not pages of their own.
  - `/admin/lms` narrows from the top down in one panel of boxes (owner, 2026-12-18; `FilterBox`, `FilterRow` in `CourseList.tsx`): Side (Core, Functional, Managerial), then Competency (the side's, one line each; locked until a side is picked), then Level 1–4, each with "All" first and a count that follows what is picked above it. Pressing the box that is on turns it off. Nothing else filters: no "Show only", no sort. The status tabs stand over the table, with search and "Clear filters" on their line. The level is in the address (`?level=`); The button is always "Create course" and its dialog asks for the name only (owner, 2026-12-19); nothing is taken from the filters, everything else is set in the editor. A draft may lack a competency or a level; publishing needs both. Each row shows its number on the path (3.1 = level 3, first course); with a level picked, rows are grouped by competency in path order.
  - A new course has no category until one is picked (owner, 2026-12-18): the editor's step 1 says "Select a category" while the course has no competency, and the next steps stay locked. The database still needs one, so a course is stored as Core until then and a save without a pick keeps what is stored.
  - **The courses of one competency at one level are a learning path** (`Course.pathOrder`, owner 2026-12-18): side → competency → level → courses 3.1, 3.2, 3.3 in order → chapters → content (1.1, 1.2). It is set in the course editor, step 4 "Set learning path" under the competency and level (`LearningPath.tsx`): a scrolling playlist of that path with this course highlighted; drag a row, use its arrows, or type a number ("2" or "3.2") and the rest renumber. It is part of the draft (undo, Save). On save the server writes the order (`placeOnPath` in `admin-content.ts`); a course that moves to another path joins its end. Unplaced courses follow by name (`src/lib/course-path.ts`, the one source of the order). A course is locked until the published ones before it on its path are complete; drafts are skipped (`course-prerequisites.ts`), and courses are assigned and walked in that order.
  - Hours are not asked: saving works them out from the chapters' minutes (whole hours, at least 1).
  - The cover is a gradient or a picture: uploaded, or a frame of one of the course's clips.
  - **Files go where they are dropped** (owner, 2026-12-19): on a chapter they go into it; on the box under the list, or between chapters, it is asked once (`WhereTo`): one new chapter with all of them, a chapter for each, or into one that is there. "New empty chapter" makes one to fill. Chapters and their content are put in order by their handles or the arrow keys on them, and content moves to another chapter with "In chapter". The model is `studio/chapter-draft.ts`; the rows `ChapterRow`, `ItemRow`. **What each chapter holds is always in sight**, as plain lines on a dashed path like the learner's course overview, with no tools or boxes until the chapter is open (owner, 2026-12-20: not cluttered); a press on a chapter (or on one of its cards) drops it down to be edited and closes the one open before, and **nothing else moves** (owner, 2026-12-20): the lines keep their place and size, all there is to edit comes under them, the pressed row stays where it is on the screen (`useStay`) and the page never scrolls by itself. The whole line can be pressed, blank parts too; everything in a chapter shares one left and one right edge, with plenty of room between (owner, 2026-12-20). **A chapter nobody has named is "Chapter 3" / "บทที่ 3"** (owner, 2026-12-20: never "Part 3"; `src/lib/chapter-name.ts`): the editor keeps it empty so it follows the order, saving writes it out, and a screen that prints the number beside the name prints it once (`numberedChapter`).
  - **A document is a chapter now**; there is no Documents section and no new `LearningDocument` is made. The ones from before are listed under the chapters of the courses that have them, and learners still find them. One without a course waits at the top of `/admin/lms` until it is given one.
- **Dependent choices are a waterfall of numbered steps** (`Step` and `Locked` in `src/components/ui/steps.tsx`), like the employee form: a step that cannot be used yet is a grey locked box. Use it for any new form where one choice narrows the next.
- **Every admin action can be taken back** (`src/lib/undo.tsx`), with the button on the toast or Ctrl+Z, and a new one must follow suit:
  - It has an opposite: run it through `undoable(action, opposite)`.
  - It has none (a delete, a refund): `hold(...)` waits 8 seconds before sending it, and lists show `held` items as already changed.
  - It already reached somebody (a reminder, an access link, an import): no undo is offered.
  - The course editor has its own undo and redo over the whole draft (`useCourseHistory.ts`).
- **The test bank of a course** (`CourseQuestion`) is drawn from for the pre-test and post-test. The questions are kept out of this public repo; `scripts/load-question-banks.ts` loads them from a local file.
  - After a failed post-test the result names the chapters to watch again, whole: no minute, no page, no link (owner, 2026-12-19; the server sends the chapter only, `markSpots`).
- **The study assistant knows every course but speaks only of what the person has reached**: the current chapter and what came before, never what is still ahead.
  - It is **Moby**, a small flying whale that keeps the learner company (`src/components/learning/Moby.tsx`; owner, 2026-12-17). It wears something of the land it is in. Say "Ask Moby", and say once where it is introduced that it is an AI and can be wrong.
  - It also reads the PDFs that come with a chapter, its slides for one (`ChapterFile`; owner, 2026-12-17). A citation from one opens that page in the small note and the lesson stays where it is. After a failed test the chapters named are the lesson's, never its slides.
  - A PDF somebody uploads is read by OCR, which can take minutes for a page; the run every night queues whatever nobody has queued. The words of our own slides are written down straight away (`scripts/course-slides.ts --text`).
  - **An administrator can switch Moby off for a course** (owner, 2026-12-19; `Course.aiEnabled`, the "Ask Moby" switch in the editor's details): the tab, the ask-about-a-selection button and both AI routes (`ask`, `quiz`, 403) go.
  - **It speaks of the course only** (owner, 2026-12-19): a question the course does not cover gets one sentence naming what it does not cover and an invitation to ask about the course material, never a general answer (`refuse` in `api/learn/ask/route.ts`; the model's own answer after `[[OUTSIDE]]` is cut off unseen). "Not reached yet" is said only for this course's own chapters still ahead.
  - It answers in the language the question was typed in, and each claim links to the minute, page or line it comes from. The tab stands beside the lesson, not under it.
  - **Moby comes out large or floating, like the note** (owner, 2026-12-18): its tab has the same blue Float and outlined Large buttons (`GrowButtons`), and the large window is the note's own (`PanelWindow` in `board/PanelWindow.tsx`: beside / floating / full screen, the lesson makes room, kept as it was left under `1moby-moby-place`). Only one large window at a time. The panel is drawn once into a node of its own that moves between the tab and the window (`mobyHost` in `PlayerView.tsx`), so the conversation is never lost; the X puts it back in its tab.
- **The IDP is a map of islands** (owner, 2026-12-17; islands since 2026-12-18; `src/components/idp/`, `src/server/plan-world.ts`). Each competency group is an island with a clear theme of its own (`BIOMES`, `BiomeScene`): Core a forest island, Functional an ice island (a city island until the owner asked for ice, 2026-12-18), Managerial a desert island with pyramids and a sphinx (a mountain island until the owner gave it the desert, 2026-12-18). Each competency is a landmark on it (`KeepArt`: six different ones per island, so no two look alike, nano banana sprites in `public/idp/marks/`, owner 2026-12-19; on the ice the third is the ice arch and the lighthouse comes last, since the island picture has a lighthouse already, `ORDER`, owner 2026-12-20), entered at `/idp/<competency>`, where its courses are a trail walked up to a summit. The code still says keep, guardian and conquest; the screens never do.
  - On a computer the map is the whole page (owner, 2026-12-18): the sea from edge to edge under the top bar, the title on it, no box round the map, and it does not scroll (`.idp-full` and `.world-map` in `globals.css`). The sky map shrinks to fit whole, never cut off, with sea round it; in the island view the island is drawn a little smaller than the box (`ISLAND_FIT`) so all of it shows. Clouds are big, see-through and above everything.
  - Top right of the page is the whole plan at a glance (`PlanOverview`, owner 2026-12-18): a tab per side with how many of its competencies are done, and Overview (the ship and the beach are not in it). The overview sheet is the first thing every time the IDP is opened (owner, 2026-12-18; not when coming back with `?land`); closed, it shrinks into the Overview button, which then pulses. On a computer it covers the page but not the menu on the left, which can still be pressed (owner, 2026-12-19). It is plain on purpose: each side, its competencies with a plain status, and their courses as a dot (red not started, amber in progress, green complete), with no counts. One big button at its foot, "Start learning", only closes it (into the Overview button), leaving the person on the map (owner, 2026-12-18). There is no "View full report" on the IDP: the report is in Team Profile.
  - **No island names on screen** (owner, 2026-12-18): the islands are called by their side (`BIOMES` nameEn/nameTh are Core, Functional, Managerial). Statuses are plain words, not game words (`stateText`, `StatusFlag`): Not started, In progress, Completed, No skill gap, No course assigned, Overdue. The flags on the landmarks are big, in the Learning overview's colours (owner, 2026-12-18): green completed or no skill gap, amber in progress (an open book, not footprints), red not started, deeper red overdue, greys for waiting and no course. Every flag but a green one bounces, neighbours in turn (`.flag-bob`). Counts on the map ("2/4") are `Tally`: a ring that fills in the same colours and the number in big type.
  - Opened with no island chosen, it starts from the sky with every island in view (`SkyMap`); pressing one flies down into it (the island ends at its size in the island view, which fades in over it), and "All islands" or a press anywhere on the sea round the island flies back up from it (owner, 2026-12-19); the flight keeps its pivot to the end so it never jumps (owner, 2026-12-20).
  - It looks like a flat vector travel poster (owner, 2026-12-18, with a picture; soft gradients, clean shapes, no outlines; no grain and no lighter halo round the islands, so the sea is exactly one blue in every view (owner, 2026-12-20)): open blue sea from edge to edge in one even blue, the page's own, so it has no edge against the page (owner, 2026-12-20), with squiggle waves that roll and fade, and no sky or horizon (owner, 2026-12-19); simple half-see-through white clouds drift over it again (the first look, which the owner chose over blurred ones), only in open sea, never half under an island, and thin mist (`SeaMist`) drifts over the sky map only, not the island view (owner, 2026-12-20), never clipped, under the name tags and clear of the turtle (owner, 2026-12-20: more life; `CLOUDS` in `SkyMap.tsx`), each side an island picture drawn by nano banana (`public/idp/*.webp`, `ZoneIsland` in `WorldArt.tsx`), all in one minimal style, each with a shoreline of its own (owner, 2026-12-18: "the overall shape should just differ; keep it minimal like this"): Core green hills, trees and a cottage on a round island with a cove; Functional snow with mountains, an igloo and a lighthouse on a slab cut straight like broken ice; Managerial dunes, palms and tents on a wide bean-shaped island with a soft dip in the front (also scenery for someone without Managerial). Each island has its own landmark spots on its flat ground (`spotsOn` in `places.ts`), measured against the picture so every base stands on the top ground, never on the rim (owner, 2026-12-20); a new picture needs new spots. Landmarks have the white cut line but no shadow under them (`.keep-cut`, owner 2026-12-20). Islets, a sea turtle, a sailing boat and gulls, all moving slowly; no kraken (`WorldArt.tsx`, `.sea-swell` and friends in `globals.css`). Two small islands hold the courses outside the sides, all together and without a path (`getSideIsles` in `src/server/side-isles.ts`): top left a white cruise ship with what the manager assigned (an unfinished one keeps hopping), bottom right a small sand island with palms and beach umbrellas for what the person took up themselves. Landmarks must always stand on land, at sky and island scale alike. Every course opened from the map goes through its land's gate (`data-travel`); pressing the ship or the beach (or its name tag; on a phone, its row under the map) opens its board (`QuestBoard`; owner 2026-12-19: in the map's look): a plain card with the ship's or the beach's picture over a strip of sky and sea, its name and a `Tally`, then one plain row per course, unfinished ones first, with the map's status words (Not started, a progress bar, Completed). No parchment, seals or game words. The island map below uses the same island, so the zoom is one picture growing.
  - Where a person stands is worked out, never stored; only the points paid are written (`planChest`, `planKeep`, amounts under Rewards). "Cleared" is every stop done with its post-test; "held" is already at the expected level; a land is won when all of it is either.
  - Courses are seen inside, or by hovering (`QuickLook`), which also lists what was learned at a place already done. Nothing is hidden: one that cannot be entered is explained by Moby as the island's guide (`GuardianTalk`).
  - Going to another land is a journey across the strip the lands lie on (`WorldMap`). Nothing lies under the map: where studying stopped, the goals and the timeline are in it (`PlanHud`).
  - Inside is an outdoor trail in CSS 3D that the page's scroll walks along (`KeepWalk`): grass, a pale path, the island's trees, buildings or rocks beside it, and the summit at the end. The camera must stay calm on a fast scroll (owner, 2026-12-18: it shook and made people dizzy): no bobbing, its step to the side trails the bends slowly, and its speed is capped. The path is one flat sheet on a plain ground (`TrailSheet`, owner 2026-12-19: strips and steps tore it into bars); nothing on the trail reaches below the ground, where it would be cut off; what stands beside it keeps outside `CLEAR`, so it never covers a stop; **one stop is one course** (owner, 2026-12-19: "1 node = 1 course"), standing on a board with its name, a ring round it for how much of it is done, its chest just after it; pressing it goes into the course where the person is in it. The side card and the bar over a lesson count courses to the summit, not chapters.
  - **Every way starts at the bottom and goes up.**
- **Learning looks like a walk, not a battle** (owner, 2026-12-18: "more corporate, easy to understand"): light, flat illustration like a guidebook map (`src/components/learning/trail.tsx`, `TrailScene`). Core is a forest trail, Functional a walk across the ice, Managerial a walk across the desert to a pyramid (`TRAILS`, same `id` as the lands so Moby and the gate still work). No guardians, hearts or castles anywhere; Learning and the IDP share the islands' colours (`TRAILS` is `BIOMES`).
- **The course page is a short stretch of the walk** (`CoursePath`, `QuestBar`): round flat stops on a pale trail up to the next course or the summit flag. **A big stop is a chapter (or a test), and each video or file of a chapter is a small dot on the path right after it, before the next stop, always numbered by its place in the chapter (1, 2, 3; green once done, grey while locked)** (owner, 2026-12-19; `ContentDot`; before the chapter they read as clips outside any chapter), its name beside it when pointed at. A chapter's stop wears a big "Ch.2" tab on its mark. Moby stands where the person is: beside the dot of the video or file open now, at the stop for a test or the chest; inside one chapter it hops, one calm jump onto each dot on the way; to another chapter it flies there in one smooth arc (owner, 2026-12-19). Where it stood is kept per course for the tab (`MOBY_AT`), so a path drawn again (overview ↔ lesson) carries on from there instead of jumping. The panel has no stop counter over it and no switch under it (owner, 2026-12-19). It says of each stop whether it is cleared. Every stop has the same small sign ("Chapter 2"/"Test", its name, one round mark, the rest below), shown only when pointed at or focused (owner, 2026-12-19: always shown it was too busy). Before the pre-test the page is the course's overview (`CourseOverview`, owner 2026-12-19, after a picture they sent): a banner over the land's picture (the side, the course, its description, progress 0 / N steps), "Course content" chapter by chapter with each video and document as a card numbered 01, 02 on a dashed line, and beside it one card "Start here · Step 1" with the pre-test button (above the content on narrower screens); the trail is not shown there. Pressing the pre-test stop later opens the same overview (`?test=pre`, `started`): real progress, the chapters marked Completed, Open or Locked with open items pressable, with the trail panel beside it as on any lesson, and in place of the side card a line with the pre-test score and "Continue learning" (owner, 2026-12-19). The next chapter follows by itself once this one is over (a video played out, a text marked as read; never a PDF), always: the switch was removed (owner, 2026-12-19). Conquering a stronghold or a land plays `ConquestScene` once and leads on to the next; it shows only the summit reached, its chest and the way on, not the rest of the land, and no Moby or sleeping guardian beside the prize (owner, 2026-12-20: too busy). A whole side won is set apart (owner, 2026-12-20): the island's own map picture rises out of open sea under gold rays and the green Completed flag is planted on it.
- **Pages of this world are joined by a gate** (`TravelVeil`): put `data-travel="forest|forge|peaks|sky"` on a link, `land` on a `BackLink`, or call `travel()`. Use it for going in and out, not for the menu. The gate is the land's bright colour (owner, 2026-12-19: Managerial #f7a83a, the others as light) with the land's sign in white; no Moby in it (owner, 2026-12-19).
- **Only the company's fonts** (owner, 2026-12-18): Geometrica for Latin and MeroThai for Thai, from `@font-face` in `globals.css`. Their files sit in `public/fonts/brand/`, which git ignores: MeroThai's licence is Print/Desktop and names webfonts as needing a separate upgrade, and this repository is public. Until the owner settles the licence, the live site falls back to Geologica for Latin and Anuphan for Thai (both free; `--font-anuphan` in the root layout, Thai letters only), never to the computer's own font. `/fonts` is public in `middleware.ts`, so the sign-in page has them too. In the owner's folder the subfolder names are swapped: "[EN] Geometrica" holds MeroThai.
- **Light and dark theme** (owner, 2026-12-18): the moon/sun button beside the language switch (`ThemeToggle`) spreads the new theme as a circle from itself (View Transitions; none with reduced motion) and keeps it in the cookie `1moby-theme`, which the root layout reads into `html[data-theme]`, so nothing flashes. Dark is only token values in `globals.css` (`html[data-theme="dark"]`): white surfaces become `--color-card`, near-opaque `bg-white/70..95` too, `bg-ink` chips stay dark, the menu (`.app-side`) is a night navy. Pictures drawn for a light page wear `keep-light`; the Learning banner (`.learn-banner*`, its `TrailScene` taking `land` from the course Moby suggests; owner, 2026-12-19) and the "Learning now" card wear the land of their course (Core a forest hill, Functional ice, Managerial desert with a pyramid; `LandOf` and `.quest-<land>` vars, each with a night version); a page tinted with a pale wash wears `page-wash`. New screens: use the tokens, not `#fff`.
- **A computer that lags gets the light look by itself** (owner, 2026-12-19): `LiteWatch` (in the root layout) turns it on at once when the browser draws without the graphics card (no WebGL, or a software renderer such as SwiftShader), else when the page keeps stuttering in its first two minutes; it is kept a week in the cookie `1moby-lite2`, which the layout reads into `html[data-lite]`. A computer with 8 or more processor threads and a graphics card never gets it from stutters, and three slow 5-second looks in a row (window focused) are needed (owner, 2026-12-20: a computer that was not slow got it; the old `1moby-lite` cookie is cleared). Under it (end of `globals.css`) frosted glass, blurs and drop shadows, the map grain and the decorative loops go; loading bars, Moby thinking, the zoom and the gates stay. A new looping decoration or heavy filter belongs in that list.
- **A manager sees their reports' teams on the heat map** (owner, 2026-12-19; built after being on hold): Team Profile loads everyone under the manager (`page.tsx`, `parentId`, `under`), and a row with people under it has a small chevron that opens them, indented a little, and selects that person (`HeatMapTable` tree; leads with the most people first). Each category's tab wears its colour (full when chosen) and the "Scores given" banner fades in it; the box under the tabs is white, and each level down the rows get a little greyer; the score cells stay as they are. Someone further down can get the manager's own coaching note (`assertAboveOf`), but no plan changes and no review button (the server refuses, `assertManagerOf`). Counts, the donut and learning stay the manager's own team.
- **The team heat map moves calmly** (owner, 2026-12-18): on showing a category the ring's slices slide to their new sizes (`SweepDonut`), the numbers roll (`AnimatedNumber`), and the cells come in a wave from the top left (`.heat-cell`). Nothing in the layout moves; none of it with reduced motion.
- **Only real names, never nicknames** (owner, 2026-12-18): no screen, form, import, export or seed reads or writes `Employee.nickname`; the column stays, unread, until a migration drops it.
- **Plain words, the way a person says them** (owner, 2026-12-20: "ธรรมชาติ เข้าใจง่าย แบบมนุษย์"), and one word for one thing on every screen:
  - Thai: คอร์ส (never หลักสูตร), บท, เหรียญตรา, คะแนน (never แต้ม), ใบรับรอง, โมบี้, คำบรรยาย, รอบการประเมิน, เส้นทางการเรียนรู้, แผนก, หัวหน้า and ลูกทีม, ตัวเอง (but ประเมินตนเอง), ฝ่าย HR, แจ้งปัญหา, ฉบับร่าง, อยู่ในคลัง (archived), เลิกทำ / ทำอีกครั้ง (undo, redo), เช็กอินเทอร์เน็ต. No กรุณา, หาก, ไม่สามารถ, คลิก (กด), ปรากฏ.
  - English: British spelling, sentence case, manager (never supervisor), Sign out, chapters (never lessons), points (never pts), HR (never HROD), full stops and commas rather than long dashes, "…" and curly quotes.
  - An error says what happened and what to do next. No database, migration, module, scope or LMS on a screen.
  - Keep the English notification titles "You earned a badge — ", "Certificate issued — " and "Learning path complete — " as they are: `src/server/announcements.ts` knows old ones by them.
- **Core, Functional and Managerial are sides: ด้าน in Thai, Category in English** (owner, 2026-12-19; `label.group`, `group.*` in `i18n.tsx`: ด้านหลัก, ด้านสายงาน, ด้านการบริหาร). **The single ones inside a side are competencies: สมรรถนะ.** Never the other way round, and never หมวดหมู่ for a side; หมวดหมู่ is only for other sorts (badges, rewards, notifications).
- **Back goes to the page the person came from** (`BackLink`, `useGoBack` in `src/components/ui/BackLink.tsx`), not to a fixed parent. `href` is only for someone who came straight from outside.
- **A pair of Thai and English fields offers to write one from the other** (`twin` on `Field`). Anything the AI does that takes time shows its progress and says the person may leave meanwhile.
- **There are no article chapters.** The content of a chapter is a video or a document; text written in the editor is a document too.
- **A chapter is a box that holds its content** (owner, 2026-12-19; `ChapterItem`): any number of videos and documents (up to 30), numbered 1.1, 1.2, all alike, each with its own name, minutes, subtitles and progress (`ItemProgress`). The old columns `kind`, `body*`, `pages`, `media*` of `Chapter` and `ChapterFile.inLesson` are unread and wait for a migration to drop them.
  - A chapter is complete when everything in it is, and only that pays and counts (`ChapterProgress`, `completeItemAction`). Inside a chapter the order is free; **a chapter opens only once the ones before it are complete**, on the server too. One finished earlier stays open.
  - What is added to a chapter somebody finished does not open it again. Content moved to another chapter keeps its id and everybody's progress.
  - While a chapter holds one thing, the two share a name and the screens say "Chapter 2", never "2.1".
  - Learner: `?chapter=&item=`; the pieces are small dots on the path in `CoursePath`; there is no list of them under the lesson (owner, 2026-12-19: Next and the path are enough). Moby, the quiz and the subtitles point at the item.
  - Every chapter of a published course holds something; saving or publishing one that does not is refused.
- **A lesson's video cannot be skipped** (owner, 2026-12-20; `VideoPlayer.tsx`, `src/server/video-watch.ts`, table `VideoWatch`). The player is our own, never the browser's controls. The person moves freely (the bar, 5 seconds back or forward, a line of the transcript, a citation) up to the furthest moment they have played and never past it; one finished is open from end to end.
  - **Until it is finished it plays at its own speed only** (owner, 2026-12-20): no speed menu, no forward button, and whatever runs ahead of the clock is pulled back (`tooFar`). A finished one is an ordinary player: skip and speed as usual.
  - A video is finished only at its end, and the server checks it (`completeItemAction` → `not_watched`). There is no "Mark as done" for one: how much was watched stands in its place. It carries on where it was left, on another device too.
  - The rule is in `onSeeking`, so a phone's own full screen or a media key is held back as well. Shorts and the admin's previews are not part of this.
- **A chapter can carry files to take away** (`ChapterFile`, up to 20 of any usual kind; `ChapterFiles` in the course editor, `LessonFiles` under the lesson). The chapter's own PDF is offered there by itself.
  - Each has a Share button. It opens the system's own list, so the file goes to a person or to any note app; no app is named (owner, 2026-12-17). Where the system has no such list or refuses the kind of file, the link is copied. A web page cannot open GoodNotes by itself.
- **Everyone has a whiteboard of their own** (`src/components/learning/board/`, `src/server/whiteboard.ts`; owner, 2026-12-17). It is there so people can write while they watch. It opens with one button, **Open Slide**, on the first row of the lesson's Files card: the slides of the chapter, beside Download and Share. **Open Slide (a filled blue button) opens it large as half the page beside the lesson** (owner, 2026-12-18; `onSlides` → `openLarge`, `start` on `Whiteboard`, not stored as the way it was left). Floating stands out (owner, 2026-12-18): on the small note a blue "Float" button and an outlined "Large" one (Make it large) stand side by side, labelled, the first opening it large and floating, and in the large one's place switch it is the labelled, brand-coloured one. Everything else (a cited page, Open Doc, Write on it) opens it small, in the tab Note.
  - **It is the slides of the whole course in a row**: the PDFs of each chapter one after another, with room for blank pages after each. Notes are kept per file, so moving a chapter never moves anybody's notes. A course without a PDF has plain paper for each lesson. PowerPoint is not supported at all, not even as a file to take away (owner, 2026-12-17): slides are PDFs.
  - **Slides stop where the person has come to** (`reachOf`): up to the first unfinished chapter, the one after any finished, or the one open now. The server does not send the rest; a locked card says which chapter opens them, and they come by themselves.
  - **A small one stands in the column beside the lesson**, in the tab Note (half the width of the others), without changing the size of the lesson. It and the large one are the same board (`BoardMemory`): same page, same ink, same steps to undo. Only one is open at a time.
  - **A Word file opens there too** (`doc:<address>`, `DocPad`, "Open Doc"), as text to edit: the person's own copy, never the file of the lesson, which can be taken away as Word again. Simple formatting only; nothing but .docx.
  - A small keyboard icon in the corner lists the controls on hover (`Guide`). Keep it true when a key or gesture changes.
  - Slides | Notebook in its header turns to a plain notebook of the course (`notes:<course id>`) and back to the page it was left at.
  - While it stands beside the lesson the page is quiet: menu, way, files and goals step aside, and the summary waits behind one line. This is the one exception to "nothing is hidden".
  - It opens beside the lesson, or under it on an upright tablet or a phone, and **the lesson makes room**: the video is never covered. It can also float or fill the screen, and stays the way it was left.
  - It has the manners of GoodNotes: once a stylus is seen a finger only moves the paper, two fingers zoom, a double tap with two fingers undoes and with three redoes, holding still at the end of a stroke makes it a neat shape, a loop selects.
  - While it moves only a transform changes (`useCamera`); at rest the page is laid out at its real size, so lines are always sharp. Keep React out of the way of a moving pointer.
  - Every step can be undone and redone (Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z), also with a Thai keyboard and wherever the last press was.
  - It saves itself and only its owner can read it. Notes are not progress, so god mode leaves them alone (not in `ROOTS`).
- **After a failed post-test there is no review box** (owner, 2026-12-19: the learner finds their own way): no `ReviewList` on the page, no button per question. The test's result lists the chapters to watch again by name, and the course path marks them.
- **God mode is for debugging, and only where nothing can be harmed** (`src/server/god-gate.ts`): login `dev` / `dev` exists on a development server whose database is on this machine, never on the live site or against its database. The password is public, so do not loosen that.
  - It stands in for anybody through `getViewer`, so `god` on the viewer is the only trace. It goes forward with the learner's own actions and goes back by restoring everything the person has (`src/server/god.ts`). A new table of what a person did belongs in `ROOTS` or `KIDS` there.
- **Administrator is an admin ID, never a staff member's account** (owner, 2026-12-18): a staff account is Employee or Manager; an account without a staff record ("Admin ID" when creating) is Administrator only, and its login ID belongs to the job, not a person: `admin.<team>@1moby.com` (`isAdminLoginId` in `src/lib/login-id.ts`), so it can be handed over. `rolesFor` in `UsersScreen.tsx`, `staffRoleError` in `admin-users.ts` (create and role change).
- **No Roles & permissions screen.** The owner ruled it out of scope. Roles are seeded and given to accounts on the Accounts page.
- **Course assignment also covers:**
  - A gap with no course at those levels gets the nearest course above the score.
  - The earlier courses on an assigned course's path are assigned too, so nothing in the plan is locked.

## Map

```
prisma/schema.prisma, prisma/migrations/, prisma/seed.ts
src/app/(app)/            signed-in pages: dashboard, assessment, idp, lms, reward, badges,
                          team-profile (with reports), reports, problems, account, admin/*
src/server/               queries + server actions (assessment, course-assignment, course-test,
                          course-prerequisites, study-ai, pdf-text, typhoon, employee-import, ...)
src/components/           ui, charts, layout, profile, learning, assessment, admin
src/lib/                  db, auth, permissions, i18n, delivery, motion
src/data/                 framework + course content (the seed's source)
vercel.json               crons: /api/keepalive 02:00 UTC, /api/transcripts/run 02:30 UTC
docs/                     brief/, erd/, HANDOFF.md (design-brief.md / phase*-brief.md are historical)
```
