"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Award, ArrowRight, Flag, Gem, Lock, Send, Users } from "lucide-react";
import { AnimatedNumber, Button, Field, Modal, Progress, Textarea } from "@/components/ui";
import { BackLink } from "@/components/ui/BackLink";
import { CertificateViewer } from "@/components/learning/Certificate";
import { CertificateScene } from "@/components/learning/CertificateScene";
import type { CertificateData } from "@/components/learning/certificate-art";
import { ChestArt } from "@/components/learning/journey/ChestArt";
import { ChestScene } from "@/components/learning/journey/ChestScene";
import { JourneyTrail } from "@/components/learning/journey/JourneyTrail";
import { coverClass, coverPicture, pick } from "@/components/learning/model";
import { badgeNotice } from "@/components/profile/badge-notice";
import { useT } from "@/lib/i18n";
import { useUi } from "@/lib/ui-state";
import { useViewer } from "@/lib/viewer";
import { cn } from "@/lib/utils";
import type { PathStepView, PathView } from "@/server/journeys";
import { openChestAction, submitPathProjectAction, type LmsError } from "../../actions";

/** Stops finished since this browser last showed the journey, in order. */
function useFresh(path: PathView) {
  const [fresh, setFresh] = useState<string[]>([]);
  useEffect(() => {
    const key = `1moby-journey:${path.id}`;
    const done = path.steps.flatMap((s) => s.stops.filter((n) => n.state === "done").map((n) => n.id));
    try {
      const seen = localStorage.getItem(key);
      if (seen) {
        const had = new Set(seen.split(","));
        // after a long absence only the last few play, so nobody waits for it
        const now = done.filter((id) => !had.has(id)).slice(-8);
        if (now.length) setFresh(now);
      }
      localStorage.setItem(key, done.join(",") || "-");
    } catch {
      // private window: nothing lights up, nothing is lost
    }
  }, [path]);
  return fresh;
}

/**
 * A training journey: the winding way on the left, and beside it how far the
 * person is, what they have collected and the next thing to do.
 *
 * Everything on it is worked out on the server from what was really finished,
 * and the server checks again before it opens a chest or takes the project.
 */
export function PathJourney({ path }: { path: PathView }) {
  const { tt, lang } = useT();
  const router = useRouter();
  const { notify } = useUi();
  const viewer = useViewer();
  const fresh = useFresh(path);
  const counter = useRef<HTMLDivElement>(null);
  const counterSmall = useRef<HTMLSpanElement>(null);
  const [chest, setChest] = useState<PathStepView | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [viewing, setViewing] = useState(false);
  /** one that was earned just now, shown with the scene */
  const [award, setAward] = useState<CertificateData | null>(null);

  const title = pick(lang, path.titleEn, path.titleTh);
  const description = path.descriptionEn ? pick(lang, path.descriptionEn, path.descriptionTh) : null;
  const chests = path.steps.filter((s) => s.chest);
  const finished = path.steps.filter((s) => s.state === "complete").length;
  const openedChests = chests.filter((s) => s.chest!.state === "opened").length;

  const problem = useCallback(
    (code: LmsError) =>
      notify(
        code === "not_authorised"
          ? tt("Your session ended. Sign in again.", "หมดเวลาการใช้งาน กรุณาเข้าสู่ระบบอีกครั้ง")
          : code === "invalid"
            ? tt("Write at least a sentence about what you delivered.", "กรุณาเขียนอย่างน้อยหนึ่งประโยคว่าส่งมอบอะไร")
            : code === "not_complete"
              ? tt("There is still something to finish before this.", "ยังมีบางอย่างที่ต้องทำให้เสร็จก่อน")
              : tt("This journey has changed. Reload the page.", "เส้นทางนี้มีการเปลี่ยนแปลง กรุณาโหลดหน้าใหม่"),
        "error",
      ),
    [notify, tt],
  );

  const certificateOf = (c: { code: string; score: number | null; issuedAt: string }): CertificateData => ({
    recipient: viewer.employeeName ?? viewer.name,
    subject: title,
    kind: "PATH",
    code: c.code,
    issuedAt: c.issuedAt,
    score: c.score,
    lang,
  });

  const finish = () => {
    if (path.finalState === "complete" && path.certificate) setViewing(true);
    else setFinishing(true);
  };

  // the next thing to do, the same one the trail points at
  const step = path.steps.find((s) => s.stops.some((n) => n.state === "current"));
  const stop = step?.stops.find((n) => n.state === "current");
  // a course from outside the journey can hold the first step back
  const blocked = stop ? undefined : path.steps.find((s) => s.missing.length && s.state === "locked")?.missing[0];
  const ready = path.steps.find((s) => s.chest?.state === "ready");
  const nextName = stop
    ? stop.kind === "PRE"
      ? tt("Pre-test", "แบบทดสอบก่อนเรียน")
      : stop.kind === "POST"
        ? tt("Post-test", "แบบทดสอบหลังเรียน")
        : pick(lang, stop.titleEn ?? "", stop.titleTh)
    : null;

  return (
    <div className="mx-auto max-w-[1080px] px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
      {award ? <CertificateScene data={award} onClose={() => setAward(null)} /> : null}
      {chest ? (
        <ChestScene
          home={() =>
            [counter.current, counterSmall.current].find((el) => el && el.getClientRects().length) ?? null
          }
          open={async () => {
            const res = await openChestAction({ slug: path.slug, courseId: chest.courseId });
            if (!res.ok) {
              problem(res.error);
              return null;
            }
            router.refresh();
            return res.data.points || chest.chest!.points;
          }}
          onClose={() => setChest(null)}
        />
      ) : null}
      {path.certificate ? (
        <CertificateViewer data={certificateOf(path.certificate)} open={viewing} onClose={() => setViewing(false)} />
      ) : null}
      <FinishModal
        path={path}
        open={finishing}
        onClose={() => setFinishing(false)}
        onProblem={problem}
        onDone={(data) => {
          setFinishing(false);
          setAward(certificateOf({ code: data.certificateCode ?? "", score: null, issuedAt: new Date().toISOString() }));
          notify(
            tt(
              `Journey complete${data.pointsAwarded ? `, +${data.pointsAwarded} points` : ""}`,
              `เรียนจบเส้นทางแล้ว${data.pointsAwarded ? ` +${data.pointsAwarded} คะแนน` : ""}`,
            ) + badgeNotice(data.badges, tt),
          );
          router.refresh();
        }}
      />

      <BackLink href="/lms?view=journey" className="mb-3" />

      <div className="grid grid-cols-1 gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* ------------------------------------------------ where they stand */}
        <aside className="lg:sticky lg:top-[76px] lg:order-2 lg:self-start">
          <div className="overflow-hidden rounded-2xl border border-line bg-white">
            <div
              className={cn("flex min-h-[104px] items-end bg-gradient-to-br p-4 text-white lg:min-h-[132px]", coverClass(path.cover))}
              style={coverPicture(path.cover)}
            >
              <h1 className="text-xl font-bold leading-snug [text-shadow:0_1px_8px_rgb(0_0_0/.35)]">{title}</h1>
            </div>
            <div className="space-y-4 p-4">
              {description ? <p className="text-sm leading-relaxed text-muted max-lg:line-clamp-2">{description}</p> : null}
              {path.audience || path.targetLevel ? (
                <p className="flex items-start gap-2 text-sm text-muted max-lg:hidden">
                  <Users size={15} className="mt-0.5 shrink-0" />
                  {[path.audience, path.targetLevel].filter(Boolean).join(" · ")}
                </p>
              ) : null}

              <div>
                <div className="mb-1.5 flex justify-between text-sm">
                  <span className="text-muted">{tt("Courses finished", "เรียนจบแล้ว")}</span>
                  <b className="tabular-nums text-ink">
                    {finished}/{path.steps.length} {tt("courses", "คอร์ส")}
                  </b>
                </div>
                <Progress value={Math.round((finished / Math.max(1, path.steps.length)) * 100)} tone={path.complete ? "success" : "brand"} />
              </div>

              <dl className="grid grid-cols-2 gap-2">
                <div ref={counter} className="rounded-xl bg-[#fff7e0] px-3 py-2.5">
                  <dt className="flex items-center gap-1.5 text-xs text-[#8a5200]">
                    <Gem size={13} /> {tt("Points here", "คะแนนที่เก็บได้")}
                  </dt>
                  <dd className="text-xl font-bold tabular-nums text-ink">
                    <AnimatedNumber value={path.collected} />
                  </dd>
                  {path.ahead ? (
                    <dd className="text-xs text-muted">{tt(`${path.ahead} still ahead`, `รออยู่อีก ${path.ahead}`)}</dd>
                  ) : null}
                </div>
                {chests.length ? (
                  <div className="rounded-xl bg-surface px-3 py-2.5">
                    <dt className="flex items-center gap-1.5 text-xs text-muted">
                      <ChestArt className="w-4" /> {tt("Chests opened", "หีบที่เปิดแล้ว")}
                    </dt>
                    <dd className="text-xl font-bold tabular-nums text-ink">
                      {openedChests}
                      <span className="text-sm font-medium text-muted">/{chests.length}</span>
                    </dd>
                  </div>
                ) : null}
              </dl>

              {ready ? (
                <Button className="w-full" onClick={() => setChest(ready)}>
                  {tt("Open your chest", "เปิดหีบของคุณ")} <span className="tabular-nums">+{ready.chest!.points}</span>
                </Button>
              ) : (step && stop) || blocked ? (
                <Link
                  href={
                    blocked
                      ? `/lms/${blocked.slug}`
                      : stop!.kind === "PRE" || stop!.kind === "POST"
                        ? `/lms/${step!.slug}?test=1`
                        : `/lms/${step!.slug}?chapter=${stop!.id}`
                  }
                  className="flex min-h-12 items-center justify-between gap-3 rounded-lg bg-brand px-4 py-2 text-white transition-colors hover:bg-brand-dark"
                >
                  <span className="min-w-0">
                    <span className="line-clamp-1 text-xs text-white/85">{blocked ? tt("First finish", "ต้องเรียนให้จบก่อน") : `${tt("Next", "ต่อไป")} · ${pick(lang, step!.titleEn, step!.titleTh)}`}</span>
                    <span className="line-clamp-1 text-sm font-bold">
                      {blocked ? pick(lang, blocked.titleEn, blocked.titleTh) : nextName}
                    </span>
                  </span>
                  <ArrowRight size={18} className="shrink-0" />
                </Link>
              ) : path.finalState === "available" || path.complete ? (
                <Button className="w-full" variant={path.complete ? "outline" : "primary"} onClick={finish}>
                  {path.complete ? <Award size={16} /> : <Flag size={16} />}
                  {path.complete
                    ? tt("View certificate", "ดูใบรับรอง")
                    : path.project
                      ? tt("Submit the project", "ส่งโปรเจกต์")
                      : tt("Receive the certificate", "รับใบรับรอง")}
                </Button>
              ) : null}
            </div>
          </div>
        </aside>

        {/* ------------------------------------------------------- the way */}
        <div className="min-w-0 lg:order-1">
          <JourneyTrail
            steps={path.steps}
            final={path}
            fresh={fresh}
            onChest={setChest}
            onFinish={finish}
          />
        </div>
      </div>
    </div>
  );
}

/** The project, or the one press that closes a journey without a project. */
function FinishModal({
  path,
  open,
  onClose,
  onProblem,
  onDone,
}: {
  path: PathView;
  open: boolean;
  onClose: () => void;
  onProblem: (code: LmsError) => void;
  onDone: (data: Extract<Awaited<ReturnType<typeof submitPathProjectAction>>, { ok: true }>["data"]) => void;
}) {
  const { t, tt, lang } = useT();
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();
  const { project } = path;
  const locked = path.finalState === "locked";
  const brief = project?.briefEn ? pick(lang, project.briefEn, project.briefTh) : null;
  const deliverable = project?.deliverableEn ? pick(lang, project.deliverableEn, project.deliverableTh) : null;
  const left = path.steps.filter((s) => s.state !== "complete").length;

  const submit = () =>
    startTransition(async () => {
      const res = await submitPathProjectAction({ slug: path.slug, deliverable: note }).catch(() => null);
      if (res?.ok) onDone(res.data);
      else onProblem(res ? res.error : "not_found");
    });

  return (
    <Modal
      open={open}
      onClose={onClose}
      width="max-w-lg"
      title={project ? pick(lang, project.titleEn, project.titleTh) : tt("The end of the journey", "ปลายทาง")}
      subtitle={project ? tt("The final project of this journey", "โปรเจกต์ปิดท้ายเส้นทาง") : undefined}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t("action.close")}
          </Button>
          {locked ? null : (
            <Button onClick={submit} disabled={pending || (Boolean(project) && note.trim().length < 10)}>
              {project ? <Send size={15} /> : <Award size={16} />}
              {pending
                ? tt("Sending…", "กำลังส่ง…")
                : project
                  ? tt("Submit the project", "ส่งโปรเจกต์")
                  : tt("Receive the certificate", "รับใบรับรอง")}
              {path.finalPoints ? <span className="tabular-nums">+{path.finalPoints}</span> : null}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4 text-sm leading-relaxed">
        {brief ? <p className="text-ink">{brief}</p> : null}
        {deliverable ? (
          <p className="rounded-xl bg-surface p-3.5 text-muted">
            <b className="text-ink">{tt("What to hand in", "สิ่งที่ต้องส่ง")}:</b> {deliverable}
          </p>
        ) : null}
        {locked ? (
          <p className="flex items-center gap-2 text-muted">
            <Lock size={14} className="shrink-0" />
            {tt(`Opens when you finish the ${left} courses that are left.`, `จะเปิดเมื่อเรียนอีก ${left} คอร์สที่เหลือจบ`)}
          </p>
        ) : project ? (
          <Field
            label={tt("What you delivered", "สิ่งที่คุณส่งมอบ")}
            hint={tt("A few sentences are enough.", "เขียนสั้น ๆ ไม่กี่ประโยคก็พอ")}
          >
            <Textarea rows={5} value={note} maxLength={4000} onChange={(e) => setNote(e.target.value)} />
          </Field>
        ) : (
          <p className="text-ink">
            {tt("You finished every course on this journey.", "คุณเรียนจบครบทุกคอร์สในเส้นทางนี้แล้ว")}
          </p>
        )}
      </div>
    </Modal>
  );
}
