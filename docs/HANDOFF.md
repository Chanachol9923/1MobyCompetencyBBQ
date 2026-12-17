# Handoff: current status (updated 2026-12-17)

Read this together with `CLAUDE.md` (rules) and `docs/brief/README.md` (brief → system).

## Overall status

- **Migrations 0001–0023 have been applied to production.**
- **Live since 2026-12-16:** migrations 0025 to 0027, the question banks (203 questions, 40 courses) and all code up to `2a0a2d1`.
- **Committed, not live yet:** everything after `fd86471` on `main`, with migrations `0028_journey_chests`, `0029_plan_chests`, `0030_chapter_files` and `0031_whiteboards`. All only add. Migrate first (owner's approval), then push.
- **Pending:** `0024_drop_score_weights` (branch `drop-score-weights`) deletes columns. The code without weights is live, so it can run once the owner approves it separately.
- Almost every item in the brief is done. The exceptions are the ones the owner decided not to do: KPI, Peer, Email, SSO, and moving to shadcn/antd.
- The repo is **public** on GitHub. Never commit a secret.

## Work by phase (summary, most recent first)

| Topic | Main files |
|---|---|
| A whiteboard of one's own beside each lesson and on top of its files | `src/components/learning/board/`, `src/server/whiteboard.ts`, migration 0031 |
| Files to download with a chapter, a share icon on a tablet; a clearer list of what to review | `LessonFiles.tsx`, `ReviewList.tsx`, `studio/ChapterFiles.tsx`, migration 0030 |
| The IDP as a world: lands, strongholds, guardians, the way inside in 3D, travelling between lands | `src/components/idp/`, `src/app/(app)/idp/`, `src/server/plan-world.ts`, migration 0029 |
| The course page as a stretch of that way; going on by itself; the conquest scene | `src/components/learning/CoursePath.tsx`, `QuestBar.tsx`, `src/components/idp/ConquestScene.tsx` |
| Moby, the study assistant; the gate between pages; Learning in the same theme | `Moby.tsx`, `src/components/layout/TravelVeil.tsx`, `LearningBanner.tsx` |
| Training journeys as a path with chests, and their editor | `src/components/learning/journey/`, `src/components/admin/studio/JourneyEditor.tsx`, migration 0028 |
| Thai and English fields written from each other by the AI, with progress | `src/components/ui/index.tsx` (`twin`) |
| One-page course editor with cover pictures, test bank, Shorts and documents | `src/components/admin/studio/`, `CourseCascade.tsx` |
| Undo (toast button and Ctrl+Z) for admin actions; undo and redo in the course editor | `src/lib/undo.tsx`, `studio/useCourseHistory.ts` |
| Badges and issued certificates under Rewards; each way of earning points has an amount and a switch | `RewardAdminScreen.tsx`, `PointRulesPanel.tsx`, `src/server/point-rules.ts`, migrations 0026, 0027 |
| Question banks for 40 courses; wrong answers point to the part to review; certificate redrawn | `scripts/load-question-banks.ts`, `src/components/learning/Certificate.tsx` |
| Points, badges and the learning fire:<br>• badges permanent or per cycle<br>• daily point and milestones<br>• podium and streak card | `src/server/badges.ts`, `streak-actions.ts`, `src/lib/streak.ts`, `src/app/(app)/badges/`, migration 0023 |
| Learning history tab (the Documents tab is gone) | `src/app/(app)/lms/HistoryView.tsx`, `src/server/learning-history.ts` |
| Big Shorts button above the assigned courses (the small auto-playing window is gone) | `ShortsButton` in `src/app/(app)/lms/MediaViews.tsx` |
| Three pinned badges, chosen on the dashboard | `src/components/profile/BadgePins.tsx`, `setBadgePins`, migration 0025 |
| Reports as a tab of Team Profile | `src/app/(app)/team-profile/`, `src/app/(app)/reports/ReportScreen.tsx` |
| Announcements in the bell, filtered by category; a notification goes to its exact spot | `NotificationList.tsx`, `Topbar.tsx`, `src/lib/point-out.ts`, `src/server/announcements.ts` |
| Motion/UX pass:<br>• pulse on success<br>• expand in place<br>• icon cross-fade<br>• rubber-band<br>• skeleton/spinner<br>• lesson buttons within reach | `src/lib/motion.ts`, `src/components/ui/index.tsx` (IconSwap, Expand), `globals.css` |
| Employees cannot add/edit/delete goals; the system creates them from assigned courses | `src/server/course-assignment.ts` (`syncAssignedGoals`) |
| Courses must be taken in sequence (prerequisites) | `src/server/course-prerequisites.ts`, migration 0018 |
| Brand image on the login page | `src/components/auth/AuthFrame.tsx`, `public/login-brand.webp` |
| In-app deadline reminders at 7 days and 1 day (via the keepalive cron) | `src/server/deadline-reminders.ts` |
| Functional competencies by position | `src/server/assessed-competencies.ts`, `functional-sets.ts`, migration 0017 |
| Real Pre/Post-tests, graded on the server; question bank | `src/server/course-test.ts`, `course-questions-admin.ts`, migration 0015 |
| C Suite (level 6), grades/career path per the brief | migrations 0011, 0013 |
| Rating labels per brief 1.2 | migration 0012 |
| Demo data cleanup | migration 0014 |
| Employee import/export (Excel + Google Sheet) with the brief's column names | `src/server/employee-import*.ts`, `src/components/admin/EmployeeImport.tsx` |
| Course assignment from the assessment score (due in 30 days) | `src/server/course-assignment.ts`, migrations 0010, 0016 |
| KPI removed | migration 0009 |
| AI:<br>• reads PDFs (OCR)<br>• corrects loanwords in subtitles<br>• answers questions outside the course with an HR fallback reply<br>• real quiz | `src/server/study-ai.ts`, `pdf-text.ts`, `typhoon.ts`, `transcribe.ts` |
| Subtitles: small text, on/off switch for viewers | `useCaptionsPref` (localStorage `1moby-captions`) |

## Not done yet / possible next work

1. **Question banks for each course.** No course has one yet; the system falls back to papers generated from the chapters. Work: Admin → LMS → the course → questions.
2. **Functional sets for HR / PMO positions.** None yet; these positions fall back to `defaultFunctional`. Set them in Admin.
3. **Click-test the save flows** that are not tested yet. They write to the database, so test on a local DB or with the owner's approval:
   - submitting a test
   - saving the question bank
   - the AI draft
   - the supervisor reminder button
   - setting a position's functional set
   - deadline reminders
4. **Before real use:** set `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=false` on Vercel.
5. **Later, if the owner asks:**
   - email (mailer)
   - SSO (OIDC; there is a slot in `.env.example`)
   - assigning courses before the assessment
   - auto-raising the expected level
6. If the owner wants the lesson "Mark complete / Next" buttons back in their old place, they are in `src/app/(app)/lms/[courseId]/PlayerView.tsx`.

## Gotchas found during development

- **pdf.js** detaches the ArrayBuffer. Pass `bytes.slice()`.
  - `@napi-rs/canvas` and `unpdf` must stay in `serverExternalPackages`.
  - The canvas Linux binary is pulled in through `outputFileTracingIncludes` in `next.config.ts`.
- **Typhoon OCR** (`typhoon-ocr-v1.5`) needs its own fixed prompt and settings: repetition_penalty 1.1, temperature 0.1, top_p 0.6.
- **Vercel cron** routes check `CRON_SECRET`.
- **A free Supabase project pauses after 7 days without use.** The keepalive cron prevents this.
- **`git push` from Windows** sometimes fails once on the credential prompt. Retrying works.
