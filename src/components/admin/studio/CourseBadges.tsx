"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Award, Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { Button, Field, Input, Modal } from "@/components/ui";
import { BadgeArt } from "@/components/profile/BadgeArt";
import { BadgeDesigner } from "@/components/admin/BadgeDesigner";
import { BADGE_ICONS } from "@/components/profile/BadgeMedal";
import { randomDesign, readDesign, type BadgeDesign } from "@/lib/badge-design";
import { legacyOf, readRule, ruleOf, sayRule, type BadgeRule, type Condition } from "@/lib/badge-rule";
import { createBadge, deleteBadge, updateBadge, type BadgeLinkData } from "@/server/admin-content";

type Linked = BadgeLinkData["badges"][number];
import { useT } from "@/lib/i18n";
import { undoable, useUndo } from "@/lib/undo";

/**
 * The badges this course earns, in the course editor (owner, 2026-12-19): the
 * ones whose trigger names this course, and one button to make a new one with
 * that trigger already set. The same rule shows under Rewards → Badges.
 */
export function CourseBadges({
  courseId,
  courseTitle,
  links,
}: {
  courseId: string;
  courseTitle: string;
  links: BadgeLinkData;
}) {
  const { tt, lang } = useT();
  const { report, hold, held } = useUndo();
  const router = useRouter();
  const [busy, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const linked = useMemo(
    () => links.badges.filter((b) => !held.has(b.id) && ruleOf(b)?.any.some((w) => w.some((c) => c.m === "course" && c.course === courseId))),
    [links.badges, courseId, held],
  );
  const taken = useMemo(() => links.badges.map((b) => readDesign(b.design)).filter((x): x is BadgeDesign => !!x), [links.badges]);
  const badgeName = (key: string) => links.badges.find((b) => b.key === key)?.nameEn ?? key;
  const courseName = (id: string) => links.courses.find((c) => c.id === id)?.titleEn ?? courseTitle;

  const [name, setName] = useState("");
  const [points, setPoints] = useState("50");
  const [design, setDesign] = useState<BadgeDesign | null>(null);
  // the condition is this course, locked; only things about it can be added
  const [minScore, setMinScore] = useState<number | null>(null);
  const [firstTry, setFirstTry] = useState(false);
  /** the badge being edited; null makes a new one */
  const [editing, setEditing] = useState<Linked | null>(null);
  /** conditions set under Rewards → Badges, kept as they are */
  const [kept, setKept] = useState<{ same: Condition[]; ways: Condition[][] }>({ same: [], ways: [] });
  const rule: BadgeRule = {
    any: [
      [
        { m: "course", n: 1, course: courseId },
        ...kept.same,
        ...(minScore !== null ? [{ m: "postTest" as const, n: 1, score: minScore, course: courseId }] : []),
        ...(firstTry ? [{ m: "firstTry" as const, n: 1, course: courseId }] : []),
      ],
      ...kept.ways,
    ],
  };

  function openNew() {
    // the course's name is the title; "Graduate" goes on the badge's second line
    setName(courseTitle.slice(0, 80));
    setPoints("50");
    setDesign({ ...randomDesign(Object.keys(BADGE_ICONS), taken), t2: "Graduate" });
    setMinScore(null);
    setFirstTry(false);
    setKept({ same: [], ways: [] });
    setEditing(null);
    setError(null);
    setOpen(true);
  }

  /** the same form, for a badge already made (owner, 2026-12-19) */
  function openEdit(b: Linked) {
    const all = ruleOf(b)?.any ?? [];
    const mine = (c: Condition) => c.m === "course" && c.course === courseId;
    const at = Math.max(0, all.findIndex((w) => w.some(mine)));
    const way = all[at] ?? [];
    const about = (m: string) => way.find((c) => c.m === m && c.course === courseId);
    setName(b.nameEn);
    setPoints(String(b.points));
    setDesign(readDesign(b.design) ?? randomDesign(Object.keys(BADGE_ICONS), taken));
    setMinScore(about("postTest")?.score ?? null);
    setFirstTry(!!about("firstTry"));
    setKept({
      same: way.filter((c) => !mine(c) && !((c.m === "postTest" || c.m === "firstTry") && c.course === courseId)),
      ways: all.filter((_, i) => i !== at),
    });
    setEditing(b);
    setError(null);
    setOpen(true);
  }

  function save() {
    const usable = readRule(rule);
    if (!name.trim() || !usable) {
      setError(tt("Give the badge a name and a condition.", "ตั้งชื่อเหรียญตราและเงื่อนไขก่อน"));
      return;
    }
    const was = editing;
    const payload = {
      nameEn: name.trim(),
      nameTh: was?.nameTh ?? "",
      requirementEn: was?.requirementEn || `Complete ${courseTitle}`.slice(0, 200),
      requirementTh: was?.requirementTh ?? "",
      points,
      tone: was?.tone ?? "",
      icon: was?.icon ?? "",
      design,
      rule: usable,
      ...legacyOf(usable),
      perCycle: was?.perCycle ?? false,
    };
    start(async () => {
      const res = await (was
        ? undoable(
            () => updateBadge({ ...payload, badgeId: was.id }),
            () =>
              updateBadge({
                badgeId: was.id,
                nameEn: was.nameEn,
                nameTh: was.nameTh ?? "",
                requirementEn: was.requirementEn ?? "",
                requirementTh: was.requirementTh ?? "",
                points: was.points,
                tone: was.tone ?? "",
                icon: was.icon ?? "",
                design: was.design,
                rule: was.rule,
                source: was.source as ReturnType<typeof legacyOf>["source"],
                target: was.target ?? undefined,
                perCycle: was.perCycle,
              }).then((r) => (router.refresh(), r)),
          )
        : undoable(() => createBadge(payload), (badgeId) => deleteBadge({ badgeId }).then((r) => (router.refresh(), r))))();
      if (!res.ok) return setError(tt(res.error.en, res.error.th));
      setOpen(false);
      report(res);
      router.refresh();
    });
  }

  return (
    <div>
      {linked.length ? (
        <ul className="mb-3 divide-y divide-line/60 rounded-xl border border-line/70">
          {linked.map((b) => {
            const d = readDesign(b.design);
            return (
              <li key={b.id} className="flex items-center gap-3 px-3 py-2.5">
                {d ? <BadgeArt design={d} title={b.nameEn} size={40} className="shrink-0" /> : <Award size={22} className="shrink-0 text-muted" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-ink">
                    {b.nameEn}
                    {!b.active ? <span className="ml-2 text-xs font-medium text-muted">{tt("(off)", "(ปิดอยู่)")}</span> : null}
                  </span>
                  <span className="block truncate text-xs text-muted">{sayRule(ruleOf(b), lang === "th", badgeName, courseName)}</span>
                </span>
                <button
                  type="button"
                  onClick={() => openEdit(b)}
                  aria-label={`${tt("Edit", "แก้ไข")} ${b.nameEn}`}
                  className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface hover:text-brand"
                >
                  <Pencil size={15} />
                </button>
                {/* no opposite for a delete: it waits a moment, with Undo on the toast */}
                <button
                  type="button"
                  onClick={() =>
                    hold({
                      id: b.id,
                      saying: { en: `“${b.nameEn}” deleted.`, th: `ลบ “${b.nameEn}” แล้ว` },
                      commit: async () => {
                        const res = await deleteBadge({ badgeId: b.id });
                        router.refresh();
                        return res;
                      },
                    })
                  }
                  aria-label={`${tt("Delete", "ลบ")} ${b.nameEn}`}
                  className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-accent/10 hover:text-accent"
                >
                  <Trash2 size={15} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" variant="outline" onClick={openNew}>
          <Plus size={15} />
          {tt("Create a badge for this course", "สร้างเหรียญตราของคอร์สนี้")}
        </Button>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? tt("Edit badge", "แก้ไขเหรียญตรา") : tt("New badge for this course", "เหรียญตราใหม่ของคอร์สนี้")}
        width="max-w-2xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {tt("Cancel", "ยกเลิก")}
            </Button>
            <Button onClick={save} disabled={busy}>
              {editing
                ? busy ? tt("Saving…", "กำลังบันทึก…") : tt("Save changes", "บันทึก")
                : busy ? tt("Creating…", "กำลังสร้าง…") : tt("Create badge", "สร้างเหรียญตรา")}
            </Button>
          </>
        }
      >
        {error ? (
          <p role="alert" className="mb-4 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-xs text-ink">
            {error}
          </p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <Field label={`${tt("Title", "ชื่อ")} *`}>
            <Input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={tt("Points", "คะแนน")}>
            <Input type="number" min={0} value={points} onChange={(e) => setPoints(e.target.value)} />
          </Field>
        </div>
        <p className="mb-2 mt-5 text-sm font-medium text-ink">{tt("Earn it when", "ได้รับเมื่อ")}</p>
        <div className="rounded-xl border border-line/80 bg-surface/60 p-3 text-sm">
          <p className="flex items-center gap-2 font-semibold text-ink">
            <Lock size={14} className="shrink-0 text-muted" />
            {tt("Completes", "เรียนจบ")} {courseTitle || tt("this course", "คอร์สนี้")}
          </p>
          <label className="mt-3 flex flex-wrap items-center gap-2 text-ink">
            <input type="checkbox" checked={minScore !== null} onChange={(e) => setMinScore(e.target.checked ? 80 : null)} className="size-4 accent-[var(--color-brand)]" />
            {tt("and scores at least", "และสอบหลังเรียนได้อย่างน้อย")}
            <input
              type="number"
              min={1}
              max={100}
              disabled={minScore === null}
              aria-label={tt("Lowest post-test score", "คะแนนสอบหลังเรียนขั้นต่ำ")}
              value={minScore ?? 80}
              onChange={(e) => setMinScore(Math.min(100, Math.max(1, Number(e.target.value) || 1)))}
              className="h-8 w-16 rounded-lg border border-line bg-[var(--color-card)] px-2 tabular-nums disabled:opacity-50"
            />
            {tt("% on its post-test", "%")}
          </label>
          <label className="mt-2 flex items-center gap-2 text-ink">
            <input type="checkbox" checked={firstTry} onChange={(e) => setFirstTry(e.target.checked)} className="size-4 accent-[var(--color-brand)]" />
            {tt("and passes its post-test on the first try", "และสอบหลังเรียนผ่านตั้งแต่ครั้งแรก")}
          </label>
        </div>
        <p className="mt-2 text-xs text-muted">
          {kept.same.length || kept.ways.length
            ? `${tt("Also kept, set under Rewards → Badges: ", "เงื่อนไขอื่นที่ตั้งไว้ในหน้าของรางวัล → เหรียญตรา ยังอยู่ครบ: ")}${sayRule({ any: [...(kept.same.length ? [kept.same] : []), ...kept.ways] }, lang === "th", badgeName, courseName)}`
            : tt("Other conditions are set under Rewards → Badges.", "ตั้งเงื่อนไขแบบอื่นได้ที่หน้าของรางวัล → เหรียญตรา")}
        </p>
        {design ? (
          <>
            <p className="mb-2 mt-5 text-sm font-medium text-ink">{tt("Look", "หน้าตาเหรียญตรา")}</p>
            <BadgeDesigner design={design} title={name} taken={taken} onChange={setDesign} />
          </>
        ) : null}
      </Modal>
    </div>
  );
}
