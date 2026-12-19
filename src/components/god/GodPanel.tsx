"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { X, Zap } from "lucide-react";
import { ConquestScene } from "@/components/idp/ConquestScene";
import { CertificateScene } from "@/components/learning/CertificateScene";
import { ChestScene } from "@/components/learning/journey/ChestScene";
import { pick } from "@/components/learning/model";
import { travel } from "@/components/layout/TravelVeil";
import { StreakMoment } from "@/components/streak/StreakCheckIn";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useViewer } from "@/lib/viewer";
import type { Quest } from "@/server/plan-world";
import type { FedFire } from "@/server/streak-actions";
import {
  godAssess,
  godBadge,
  godCourse,
  godFire,
  godGoTo,
  godKeep,
  godLook,
  godPoints,
  godQuest,
  godState,
  godStreak,
  type GodCourse,
  type GodHistory,
  type GodKeep,
  type GodResult,
  type GodState,
} from "@/server/god-actions";
import { forgetSeen, godStore, useGodSettings, type GodSettings } from "./god-store";
import { HAZARD } from "./GodSwitch";

type Scene =
  | { kind: "certificate" }
  | { kind: "chest" }
  | { kind: "conquest"; quest: Quest }
  | { kind: "fire"; event: FedFire };

const GROUPS: GodKeep["group"][] = ["CORE", "FUNCTIONAL", "MANAGERIAL"];
/** how often what happened to the person is written down, so it can be undone */
const WATCH_MS = 4000;

/**
 * The tools of god mode, beside the menu, and a frame around the page so that
 * nobody forgets it is on. It exists only for the dev account, and that only on
 * a development server with its own database (`src/server/god-gate.ts`).
 */
export function GodPanel() {
  const s = useGodSettings();
  const viewer = useViewer();
  const { tt, lang } = useT();
  const router = useRouter();
  const path = usePathname();
  const [state, setState] = useState<GodState | null>(null);
  const [history, setHistory] = useState<GodHistory | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const staff = viewer.employeeId !== null;

  const load = useCallback(async () => {
    const [st, h] = await Promise.all([godState(), godLook()]);
    setState(st);
    setHistory(h);
  }, []);

  // everything the person does is written down while this is on, wherever it is done
  useEffect(() => {
    if (!s.on || !staff) return;
    let live = true;
    const look = async () => {
      if (document.hidden) return;
      const h = await godLook().catch(() => null);
      if (live && h) setHistory((was) => (was && was.cursor === h.cursor && was.moments.at(-1)?.at === h.moments.at(-1)?.at ? was : h));
    };
    void look();
    const id = window.setInterval(look, WATCH_MS);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, [s.on, staff, path]);

  const latest = history?.moments.at(-1)?.at;
  useEffect(() => {
    if (s.on && s.panel && staff) void load().catch(() => {});
  }, [s.on, s.panel, staff, load, latest]);

  /** `back` loads the page afresh; going forward lets the page move on by itself, with its animations. */
  const run = async (id: string, what: () => Promise<GodResult>, back = false) => {
    if (busy) return;
    setBusy(id);
    setSaid(null);
    const res = await what().catch((): GodResult => ({ ok: false, error: "failed" }));
    if (res.ok && back) {
      forgetSeen();
      window.location.reload();
      return;
    }
    router.refresh();
    await load().catch(() => {});
    setBusy(null);
    setSaid(res.ok ? { ok: true, text: res.note || tt("Done", "เรียบร้อย") } : { ok: false, text: REASON[res.error]?.[lang] ?? res.error });
  };

  // on a wide screen the page moves aside instead of lying under the tools
  const out = s.on && s.panel;
  useEffect(() => {
    document.documentElement.classList.toggle("god-out", out);
    return () => document.documentElement.classList.remove("god-out");
  }, [out]);

  if (!s.on) return null;
  const closeScene = () => setScene(null);

  return createPortal(
    <>
      <div aria-hidden className="pointer-events-none fixed inset-0 z-[140] border-[5px] border-[#ffd400]" />
      <div aria-hidden className="pointer-events-none fixed left-1/2 top-0 z-[140] flex -translate-x-1/2 items-center gap-1.5 rounded-b-xl bg-[#ffd400] px-4 pb-1.5 pt-1 text-xs font-black text-[#161616] shadow-lg">
        <Zap size={13} fill="currentColor" /> GOD MODE · {viewer.name}
      </div>

      {s.panel ? (
        <aside aria-label={tt("God mode tools", "เครื่องมือ God mode")} className="fixed inset-y-0 left-0 z-[85] flex w-full flex-col bg-[#161616] text-white shadow-[14px_0_40px_rgb(0_0_0/.45)] sm:w-[390px] lg:left-[250px]">
          <div aria-hidden className="h-3 shrink-0" style={{ background: HAZARD }} />
          <header className="flex shrink-0 items-center gap-2 px-4 py-3">
            <Zap size={20} fill="#ffd400" color="#ffd400" />
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-black leading-tight text-[#ffd400]">{tt("God mode tools", "เครื่องมือ God mode")}</h2>
              <p className="truncate text-xs text-white/75">{viewer.name}</p>
            </div>
            <button type="button" aria-label={tt("Close", "ปิด")} onClick={() => godStore.set({ panel: false })} className="grid size-10 place-items-center rounded-lg hover:bg-white/15">
              <X size={20} />
            </button>
          </header>
          <div role="tablist" className="flex shrink-0 gap-1 px-3">
            {(
              [
                ["learn", tt("Courses", "คอร์ส")],
                ["person", tt("Person", "ตัวบุคคล")],
                ["scenes", tt("Scenes", "อนิเมชั่น")],
                ["history", tt("Go back", "ย้อนเวลา")],
              ] as [GodSettings["tab"], string][]
            ).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={s.tab === id} onClick={() => godStore.set({ tab: id })} className={cn("min-h-10 flex-1 rounded-t-lg text-sm font-bold", s.tab === id ? "bg-[#2b2b2b] text-[#ffd400]" : "text-white/75 hover:text-white")}>
                {label}
              </button>
            ))}
          </div>
          <div className="scroll-thin min-h-0 flex-1 space-y-5 overflow-y-auto bg-[#2b2b2b] p-3 [scrollbar-color:#777_transparent]">
            {!staff && s.tab !== "scenes" ? (
              <p className="rounded-xl bg-[#ffd400] p-4 text-sm font-bold text-[#161616]">{tt("Choose a member of staff in the menu first. This account has no courses or points of its own.", "เลือกพนักงานในเมนูซ้ายก่อน บัญชีนี้ไม่มีคอร์สหรือคะแนนของตัวเอง")}</p>
            ) : s.tab === "learn" ? (
              <Learn state={state} busy={busy} run={run} autoPass={s.autoPass} path={path} />
            ) : s.tab === "person" ? (
              <Person state={state} busy={busy} run={run} />
            ) : s.tab === "scenes" ? (
              <Scenes staff={staff} play={setScene} say={(text) => setSaid({ ok: false, text })} />
            ) : (
              <History history={history} busy={busy} go={(i) => run(`go${i}`, () => godGoTo(i), true)} />
            )}
          </div>
          <p aria-live="polite" className={cn("min-h-10 shrink-0 px-4 py-2.5 text-sm font-bold", said ? (said.ok ? "bg-[#1d7a3c]" : "bg-[#c2281d]") : "bg-[#161616] text-white/60")}>
            {busy ? tt("Working…", "กำลังทำ…") : (said?.text ?? tt("Every change here can be undone.", "ทุกอย่างที่กดในนี้ย้อนกลับได้"))}
          </p>
        </aside>
      ) : null}

      {scene?.kind === "certificate" ? (
        <CertificateScene data={{ recipient: viewer.name, subject: "God Mode 101", kind: "COURSE", code: "1M-TEST-0000", issuedAt: new Date().toISOString(), score: 100, lang }} onClose={closeScene} />
      ) : scene?.kind === "chest" ? (
        <ChestScene home={() => null} open={async () => 10} onClose={closeScene} />
      ) : scene?.kind === "conquest" ? (
        <ConquestScene demo quest={scene.quest} onClose={closeScene} />
      ) : scene?.kind === "fire" && scene.event.kind ? (
        <StreakMoment event={scene.event} kind={scene.event.kind} onDone={closeScene} />
      ) : null}
    </>,
    document.body,
  );
}

const REASON: Record<string, { en: string; th: string }> = {
  prerequisites: { en: "An earlier course has to be passed first.", th: "ต้องผ่านคอร์สก่อนหน้าก่อน" },
  not_found: { en: "Not found, or the course is hidden.", th: "ไม่พบ หรือคอร์สถูกซ่อนอยู่" },
  no_cycle: { en: "There is no assessment cycle.", th: "ยังไม่มีรอบการประเมิน" },
  no_person: { en: "Choose a member of staff first.", th: "เลือกพนักงานก่อน" },
};

type Run = (id: string, what: () => Promise<GodResult>, back?: boolean) => Promise<void>;

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-black text-[#ffd400]">{title}</h3>
      {children}
    </section>
  );
}

function Key({ on, off, red, onPress, children }: { on?: boolean; off?: boolean; red?: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={off}
      aria-pressed={on}
      onClick={onPress}
      className={cn(
        "min-h-9 rounded-lg px-2.5 text-xs font-bold transition-transform active:scale-[.97] disabled:opacity-40",
        on ? "bg-[#ffd400] text-[#161616]" : red ? "bg-[#c2281d] text-white hover:bg-[#dc3326]" : "bg-[#454545] text-white hover:bg-[#5a5a5a]",
      )}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------- courses */

function Learn({ state, busy, run, autoPass, path }: { state: GodState | null; busy: string | null; run: Run; autoPass: boolean; path: string }) {
  const { tt, lang } = useT();
  const [q, setQ] = useState("");
  if (!state) return <p className="text-sm text-white/75">{tt("Loading…", "กำลังโหลด…")}</p>;
  const open = path.match(/^\/lms\/([^/]+)$/)?.[1];
  const inKeep = path.match(/^\/idp\/([^/]+)$/)?.[1];
  const seen = state.courses.filter((c) => !q || `${c.titleEn} ${c.titleTh ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  const current = state.courses.find((c) => c.slug === open);
  const keeps = [...state.keeps].filter((k) => state.courses.some((c) => c.keep === k.key)).sort((a, b) => Number(b.key === inKeep) - Number(a.key === inKeep));
  const loose = seen.filter((c) => !c.keep);
  const row = (c: GodCourse) => <CourseRow key={c.slug} c={c} busy={busy} run={run} />;
  return (
    <>
      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl bg-[#ffd400] px-3 text-sm font-black text-[#161616]">
        <input type="checkbox" checked={autoPass} onChange={(e) => godStore.set({ autoPass: e.target.checked })} className="size-5 accent-[#161616]" />
        {tt("Tests open with every answer right", "เปิดข้อสอบแล้วเลือกคำตอบถูกให้ทุกข้อ")}
      </label>
      {current ? <Part title={tt("The course on this page", "คอร์สที่เปิดอยู่")}>{row(current)}</Part> : null}
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tt("Find a course", "ค้นหาคอร์ส")} aria-label={tt("Find a course", "ค้นหาคอร์ส")} className="h-10 w-full rounded-lg border-2 border-[#5a5a5a] bg-[#161616] px-3 text-sm text-white placeholder:text-white/60" />
      {keeps.map((k) => {
        const inside = seen.filter((c) => c.keep === k.key);
        if (!inside.length) return null;
        return (
          <Part key={k.key} title={`${k.group} · ${pick(lang, k.nameEn, k.nameTh)} (${k.done}/${k.total})`}>
            <div className="mb-2 flex flex-wrap gap-1.5">
              <Key off={!!busy} onPress={() => void run(`k${k.key}`, () => godKeep(k.key, "last"), true)}>{tt("Up to the last test", "ถึงก่อนสอบสุดท้าย")}</Key>
              <Key off={!!busy || k.done >= k.total} onPress={() => void run(`k${k.key}`, () => godKeep(k.key, "pass"))}>{tt("Finish it", "เรียนจบเส้นทางนี้")}</Key>
              <Key red off={!!busy} onPress={() => void run(`k${k.key}`, () => godKeep(k.key, "reset"), true)}>{tt("Start over", "เริ่มใหม่ทั้งเส้นทาง")}</Key>
            </div>
            <div className="space-y-2">{inside.map(row)}</div>
          </Part>
        );
      })}
      {loose.length ? (
        <Part title={tt("Other courses", "คอร์สอื่น")}>
          <div className="space-y-2">{loose.map(row)}</div>
        </Part>
      ) : null}
    </>
  );
}

function CourseRow({ c, busy, run }: { c: GodCourse; busy: string | null; run: Run }) {
  const { tt, lang } = useT();
  const go = (how: Parameters<typeof godCourse>[1]) => void run(c.slug, () => godCourse(c.slug, how), how === "reset");
  const fresh = c.pre === null && c.done === 0 && c.post === null;
  return (
    <div className={cn("rounded-xl bg-[#161616] p-2.5", busy === c.slug && "opacity-60")}>
      <a href={`/lms/${c.slug}`} className="block text-sm font-bold leading-snug hover:underline">
        {pick(lang, c.titleEn, c.titleTh)}
      </a>
      <p className="mb-2 mt-0.5 text-xs tabular-nums text-white/75">
        Pre {c.pre === null ? "–" : `${c.pre}%`} · {tt("chapters", "บท")} {c.done}/{c.total} · Post {c.post === null ? "–" : `${c.post}%`}
        {c.certificate ? ` · ${tt("certificate", "มีใบรับรอง")}` : ""}
      </p>
      <div className="flex flex-wrap gap-1.5">
        <Key off={!!busy || c.certificate} onPress={() => go("step")}>{tt("+1 stop", "+1 จุด")}</Key>
        <Key off={!!busy || c.done >= c.total} onPress={() => go("chapters")}>{tt("All chapters", "จบทุกบท")}</Key>
        <Key off={!!busy || c.certificate} onPress={() => go("pass")}>{tt("Pass it", "ผ่านทั้งคอร์ส")}</Key>
        <Key red off={!!busy || fresh} onPress={() => go("reset")}>{tt("Undo course", "ล้างคอร์ส")}</Key>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- person */

function Person({ state, busy, run }: { state: GodState | null; busy: string | null; run: Run }) {
  const { tt, lang } = useT();
  if (!state) return <p className="text-sm text-white/75">{tt("Loading…", "กำลังโหลด…")}</p>;
  const off = !!busy;
  // the fire's scene plays on a fresh page, so these load it again
  const fire = (run_: number, missed: number) => void run("fire", () => godStreak(run_, missed), true);
  return (
    <>
      <Part title={`${tt("Points", "คะแนน")} · ${state.points.toLocaleString()}`}>
        <div className="flex flex-wrap gap-1.5">
          {[10, 100, 1000, -100].map((n) => (
            <Key key={n} off={off} red={n < 0} onPress={() => void run("points", () => godPoints(n))}>{n > 0 ? `+${n}` : n}</Key>
          ))}
          <Key red off={off || state.points === 0} onPress={() => void run("points", () => godPoints(-state.points))}>{tt("Set to 0", "ให้เหลือ 0")}</Key>
        </div>
      </Part>
      <Part title={`${tt("Learning fire", "ไฟการเรียนรู้")} · ${state.streak.days} (${state.streak.phase})`}>
        <p className="mb-2 text-xs text-white/75">{tt("Today is fed as the page loads, with its scene.", "หน้าเว็บจะโหลดใหม่ เติมไฟของวันนี้ แล้วเล่นฉากให้ดู")}</p>
        <div className="flex flex-wrap gap-1.5">
          <Key off={off} onPress={() => fire(0, 0)}>{tt("First day", "วันแรก")}</Key>
          <Key off={off} onPress={() => fire(2, 0)}>{tt("Day 3", "ครบ 3 วัน")}</Key>
          <Key off={off} onPress={() => fire(6, 0)}>{tt("Day 7", "ครบ 7 วัน")}</Key>
          <Key off={off} onPress={() => fire(29, 0)}>{tt("Day 30", "ครบ 30 วัน")}</Key>
          <Key off={off} onPress={() => fire(99, 0)}>{tt("Day 100", "ครบ 100 วัน")}</Key>
          <Key off={off} onPress={() => fire(12, 1)}>{tt("Missed 1", "ขาด 1 วัน")}</Key>
          <Key off={off} onPress={() => fire(12, 3)}>{tt("Missed 3", "ขาด 3 วัน")}</Key>
          <Key off={off} onPress={() => fire(12, 5)}>{tt("Missed 5 (stone)", "ขาด 5 วัน (หิน)")}</Key>
        </div>
      </Part>
      <Part title={tt("Assessment of this cycle", "ผลประเมินรอบนี้")}>
        <p className="mb-2 text-xs text-white/75">{tt("Gives every competency one score from both sides, and assigns courses from it.", "ให้คะแนนเท่ากันทุกสมรรถนะทั้งสองฝั่ง แล้วมอบหมายคอร์สตามผลให้")}</p>
        <div className="flex flex-wrap gap-1.5">
          {([1, 2, 3, 4] as const).map((n) => (
            <Key key={n} off={off} onPress={() => void run("assess", () => godAssess(n), true)}>{tt(`All ${n}`, `ได้ ${n} ทุกสมรรถนะ`)}</Key>
          ))}
          <Key red off={off} onPress={() => void run("assess", () => godAssess(null), true)}>{tt("Not assessed", "ยังไม่ประเมิน")}</Key>
        </div>
      </Part>
      <Part title={tt("Badges: press to give or take", "เหรียญตรา กดเพื่อให้หรือเอาคืน")}>
        <div className="flex flex-wrap gap-1.5">
          {state.badges.map((b) => (
            <Key key={b.key} on={b.held} off={off} onPress={() => void run("badge", () => godBadge(b.key, !b.held))}>{pick(lang, b.nameEn, b.nameTh)}</Key>
          ))}
        </div>
      </Part>
    </>
  );
}

/* -------------------------------------------------------------------- scenes */

function Scenes({ staff, play, say }: { staff: boolean; play: (s: Scene) => void; say: (text: string) => void }) {
  const { tt } = useT();
  const none = () => say(tt("Nothing to show here for this person.", "คนนี้ไม่มีข้อมูลสำหรับฉากนี้"));
  const conquer = async (g: GodKeep["group"], whole: boolean) => {
    const quest = await godQuest(g, whole).catch(() => null);
    if (quest) play({ kind: "conquest", quest });
    else none();
  };
  const fire = async (kind: NonNullable<FedFire["kind"]>) => {
    const event = await godFire(kind).catch(() => null);
    if (event) play({ kind: "fire", event });
    else none();
  };
  return (
    <>
      <p className="text-xs text-white/75">{tt("These only play. Nothing is changed.", "กดดูได้เลย ไม่มีผลกับข้อมูล")}</p>
      <Part title={tt("Learning", "การเรียน")}>
        <div className="flex flex-wrap gap-1.5">
          <Key onPress={() => play({ kind: "certificate" })}>{tt("Certificate", "ได้ใบรับรอง")}</Key>
          <Key onPress={() => play({ kind: "chest" })}>{tt("Chest", "เปิดหีบ")}</Key>
        </div>
      </Part>
      {staff ? (
        <>
          <Part title={tt("A trail is finished", "เรียนจบเส้นทาง")}>
            <div className="flex flex-wrap gap-1.5">{GROUPS.map((g) => <Key key={g} onPress={() => void conquer(g, false)}>{g}</Key>)}</div>
          </Part>
          <Part title={tt("A whole side is finished", "เรียนจบทั้งด้าน")}>
            <div className="flex flex-wrap gap-1.5">{GROUPS.map((g) => <Key key={g} onPress={() => void conquer(g, true)}>{g}</Key>)}</div>
          </Part>
          <Part title={tt("Journey between lands", "เดินทางข้ามเกาะ")}>
            <div className="flex flex-wrap gap-1.5">
              {[["core", "functional"], ["functional", "managerial"], ["functional", "core"]].map(([a, b]) => (
                <Key key={a! + b} onPress={() => window.location.assign(`/idp?land=${a}&to=${b}`)}>{a} → {b}</Key>
              ))}
            </div>
          </Part>
        </>
      ) : null}
      <Part title={tt("The fire", "ไฟการเรียนรู้")}>
        <div className="flex flex-wrap gap-1.5">
          <Key onPress={() => void fire("first")}>{tt("First day", "วันแรก")}</Key>
          <Key onPress={() => void fire("continue")}>{tt("One more day", "ต่อเนื่อง")}</Key>
          <Key onPress={() => void fire("thaw-step")}>{tt("Melting", "น้ำแข็งละลายบางส่วน")}</Key>
          <Key onPress={() => void fire("thaw")}>{tt("Thawed", "ละลายหมด")}</Key>
          <Key onPress={() => void fire("stone")}>{tt("Stone", "กลายเป็นหิน")}</Key>
        </div>
      </Part>
      <Part title={tt("The gate between pages", "ประตูระหว่างหน้า")}>
        <div className="flex flex-wrap gap-1.5">
          {(["forest", "forge", "peaks", "sky"] as const).map((l) => <Key key={l} onPress={() => travel(l === "sky" ? "/lms" : "/idp", l)}>{l}</Key>)}
        </div>
      </Part>
      <Part title={tt("Play again what this browser has shown", "ให้ฉากที่เคยดูแล้วเล่นใหม่")}>
        <Key
          onPress={() => {
            forgetSeen();
            window.location.reload();
          }}
        >
          {tt("Forget what was shown", "ลืมฉากที่เคยดูทั้งหมด")}
        </Key>
      </Part>
    </>
  );
}

/* ------------------------------------------------------------------- history */

const WHAT: Record<string, { en: string; th: string }> = {
  CourseAssignment: { en: "courses assigned", th: "คอร์สที่มอบหมาย" },
  IdpGoal: { en: "goals", th: "เป้าหมาย" },
  Enrollment: { en: "courses started", th: "คอร์สที่เริ่ม" },
  ChapterProgress: { en: "chapters", th: "บทที่จบ" },
  ItemProgress: { en: "videos and documents", th: "เนื้อหาที่จบ" },
  TestResult: { en: "tests", th: "แบบทดสอบ" },
  Certificate: { en: "certificates", th: "ใบรับรอง" },
  PathCompletion: { en: "journeys", th: "เส้นทางที่จบ" },
  EmployeeBadge: { en: "badges", th: "เหรียญตรา" },
  BadgePin: { en: "pins", th: "เหรียญตราที่ปัก" },
  PointLedger: { en: "point entries", th: "รายการคะแนน" },
  LoginDay: { en: "fire days", th: "วันเติมไฟ" },
  Redemption: { en: "rewards", th: "ของรางวัล" },
  ShortView: { en: "Shorts", th: "Shorts" },
  DocumentRead: { en: "documents", th: "เอกสาร" },
  VideoWatch: { en: "videos opened", th: "วิดีโอที่เปิดดู" },
  Assessment: { en: "assessments", th: "การประเมิน" },
  AssessmentScore: { en: "scores", th: "คะแนนประเมิน" },
  GoalEvidence: { en: "evidence", th: "หลักฐาน" },
};

function History({ history, busy, go }: { history: GodHistory | null; busy: string | null; go: (i: number) => void }) {
  const { tt, lang } = useT();
  if (!history) return <p className="text-sm text-white/75">{tt("Loading…", "กำลังโหลด…")}</p>;
  return (
    <>
      <p className="text-xs text-white/75">
        {tt(
          "Everything this person does is written down here while god mode is on, in god mode or by hand. Press a moment to go back to it. Restarting the server clears the list.",
          "ทุกอย่างที่คนนี้ทำจะถูกจดไว้ระหว่างเปิด God mode ทั้งที่กดจากเครื่องมือและที่ทำเองบนหน้าเว็บ กดจุดไหนก็ย้อนไปจุดนั้น รายการจะหายเมื่อปิดเซิร์ฟเวอร์",
        )}
      </p>
      <ol className="space-y-1.5">
        {history.moments
          .map((m, i) => ({ m, i }))
          .reverse()
          .map(({ m, i }) => {
            const here = i === history.cursor;
            const words = m.change.map((c) => `${WHAT[c.table]?.[lang] ?? c.table} ${c.delta > 0 ? "+" : ""}${c.delta}`).join(" · ");
            return (
              <li key={m.at}>
                <button
                  type="button"
                  disabled={here || !!busy}
                  onClick={() => go(i)}
                  className={cn("w-full rounded-xl p-2.5 text-left", here ? "bg-[#ffd400] text-[#161616]" : i > history.cursor ? "bg-[#161616]/50 hover:bg-black" : "bg-[#161616] hover:bg-black")}
                >
                  <span className="flex items-baseline gap-2 text-sm font-bold">
                    <span className="tabular-nums">{new Date(m.at).toLocaleTimeString(lang === "th" ? "th-TH" : "en-GB")}</span>
                    <span className="min-w-0 truncate">{m.note ?? (i === 0 ? tt("Where it began", "จุดเริ่มต้น") : tt("On the page", "ทำบนหน้าเว็บ"))}</span>
                    {here ? <span className="ml-auto shrink-0">{tt("Now", "ตอนนี้")}</span> : null}
                  </span>
                  <span className={cn("mt-0.5 block text-xs", here ? "" : "text-white/75")}>{words || (i === 0 ? "" : tt("details changed", "แก้รายละเอียด"))}</span>
                </button>
              </li>
            );
          })}
      </ol>
    </>
  );
}
