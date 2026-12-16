"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import { Button, Card, Field, IconSwap, Input, Modal, PageHeading, Pill } from "@/components/ui";
import { twin } from "@/components/ui/TranslateOffer";
import { IconAction, TableWrap, Td, Th, coverStyle } from "@/components/admin/shared";
import { ResultBanner } from "@/components/admin/rbac-shared";
import type { ActionResult } from "@/components/admin/content-types";
import { COVERS, hasThai } from "@/components/admin/studio/course-draft";
import type { AdminJourneyRow } from "@/components/admin/studio/journey-types";
import { LearningTabs } from "@/components/admin/studio/LearningTabs";
import { ChestArt } from "@/components/learning/journey/ChestArt";
import { createJourney, deleteJourney, setJourneyStatus } from "@/server/journey-admin";
import { undoable, useUndo } from "@/lib/undo";
import { useT } from "@/lib/i18n";

export const journeyHref = (id: string) => `/admin/lms/journeys/${id}`;

/** Every training journey, the way YouTube Studio lists playlists. */
export function JourneyTable({ journeys }: { journeys: AdminJourneyRow[] }) {
  const { t, tt, lang } = useT();
  const { hold, held } = useUndo();
  const [result, setResult] = useState<ActionResult | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirm, setConfirm] = useState<AdminJourneyRow | null>(null);
  const [busy, startTransition] = useTransition();
  const name = (p: { titleEn: string; titleTh: string | null }) => (lang === "th" ? (p.titleTh ?? p.titleEn) : p.titleEn);

  const setStatus = (p: AdminJourneyRow, live: boolean) =>
    startTransition(async () =>
      setResult(
        await undoable(
          () => setJourneyStatus({ id: p.id, status: live ? "PUBLISHED" : "DRAFT" }),
          () => setJourneyStatus({ id: p.id, status: live ? "DRAFT" : "PUBLISHED" }),
        )(),
      ),
    );

  const shown = journeys.filter((p) => !held.has(p.id));
  return (
    <div className="mx-auto max-w-[1280px] p-6 lg:p-10">
      <LearningTabs on="journeys" />
      <div className="flex flex-wrap items-start justify-between gap-4 max-sm:mb-5 max-sm:gap-0">
        <PageHeading
          title={tt("Training journeys", "เส้นทางการฝึกอบรม")}
          subtitle={tt(
            "Put courses in order, like a playlist, with chests of points on the way.",
            "เรียงคอร์สต่อกันเหมือนเพลย์ลิสต์ และวางหีบคะแนนไว้ระหว่างทาง",
          )}
        />
        <Button onClick={() => setCreating(true)}>
          <Plus size={17} />
          {tt("Create journey", "สร้างเส้นทาง")}
        </Button>
      </div>

      <ResultBanner result={result} onDismiss={() => setResult(null)} />

      <Card className="overflow-hidden">
        <TableWrap>
          <table className="w-full min-w-[820px] border-collapse xl:min-w-0">
            <thead>
              <tr className="border-b border-line/70 bg-surface/60">
                <Th>{tt("Journey", "เส้นทาง")}</Th>
                <Th>{tt("Who can see it", "การมองเห็น")}</Th>
                <Th>{tt("On the way", "บนเส้นทาง")}</Th>
                <Th>{tt("Finished by", "เรียนจบแล้ว")}</Th>
                <Th className="text-right">{t("label.actions")}</Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => {
                const live = p.status === "PUBLISHED";
                const skipped = p.courses.filter((c) => !c.usable).length;
                return (
                  <tr key={p.id} className="group border-b border-line/60 transition-colors last:border-0 hover:bg-surface/50">
                    <Td className="xl:max-w-[440px]">
                      <Link
                        href={journeyHref(p.id)}
                        className="flex items-center gap-4 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                      >
                        {/* a pile of covers, so it reads as several courses */}
                        <span className="relative mt-2 block w-28 shrink-0">
                          <i aria-hidden className="absolute inset-x-3 -top-2 h-3 rounded-t-lg bg-line" />
                          <i aria-hidden className="absolute inset-x-1.5 -top-1 h-3 rounded-t-lg bg-line-2/70" />
                          <span
                            className="relative grid aspect-video w-full place-items-center overflow-hidden rounded-lg text-white"
                            style={coverStyle(p.cover ?? "")}
                          >
                            <Pencil size={18} className="opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100" />
                            <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1.5 py-1 text-[11px] font-medium leading-none">
                              {tt(`${p.courses.length} ${p.courses.length === 1 ? "course" : "courses"}`, `${p.courses.length} คอร์ส`)}
                            </span>
                          </span>
                        </span>
                        <span className="min-w-0">
                          <span className="line-clamp-2 text-sm font-bold leading-snug text-ink transition-colors group-hover:text-brand">
                            {name(p)}
                          </span>
                          <span className="mt-1 line-clamp-1 text-xs text-muted">
                            {p.courses.length
                              ? p.courses.map(name).join(" → ")
                              : tt("No courses yet", "ยังไม่มีคอร์ส")}
                          </span>
                        </span>
                      </Link>
                    </Td>
                    <Td>
                      <Pill tone={live ? "success" : "warn"} className="whitespace-nowrap">
                        {live ? t("status.published") : t("status.draft")}
                      </Pill>
                    </Td>
                    <Td>
                      <span className="flex items-center gap-1.5 whitespace-nowrap text-sm tabular-nums text-ink">
                        <ChestArt dull={!p.chests} className="w-5" />
                        {tt(`${p.chests} ${p.chests === 1 ? "chest" : "chests"}`, `${p.chests} หีบ`)}
                        {p.points ? <span className="text-muted">· {tt(`${p.points} points`, `${p.points} คะแนน`)}</span> : null}
                      </span>
                      {skipped ? (
                        <span className="mt-0.5 block text-xs text-[#a35b00]">
                          {tt(`${skipped} hidden from learners`, `ผู้เรียนยังไม่เห็น ${skipped} คอร์ส`)}
                        </span>
                      ) : null}
                    </Td>
                    <Td className="whitespace-nowrap tabular-nums text-muted">{tt(`${p.finished} ${p.finished === 1 ? "person" : "people"}`, `${p.finished} คน`)}</Td>
                    <Td>
                      <div className="flex justify-end gap-2">
                        <IconAction
                          disabled={busy}
                          aria-label={live ? tt(`Hide ${name(p)}`, `ซ่อน ${name(p)}`) : tt(`Publish ${name(p)}`, `เผยแพร่ ${name(p)}`)}
                          title={live ? tt("Unpublish", "ยกเลิกการเผยแพร่") : tt("Publish", "เผยแพร่")}
                          onClick={() => setStatus(p, !live)}
                        >
                          <IconSwap on={live} whenOn={<EyeOff size={14} />} whenOff={<Eye size={14} />} />
                        </IconAction>
                        <IconAction
                          tone="danger"
                          aria-label={`${t("action.delete")} ${name(p)}`}
                          title={t("action.delete")}
                          onClick={() => setConfirm(p)}
                        >
                          <Trash2 size={14} />
                        </IconAction>
                      </div>
                    </Td>
                  </tr>
                );
              })}
              {shown.length === 0 ? (
                <tr>
                  <Td colSpan={5} className="py-12 text-center text-muted">
                    {tt("No journeys yet. Create the first one above.", "ยังไม่มีเส้นทาง กดสร้างเส้นทางด้านบนเพื่อเริ่ม")}
                  </Td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </TableWrap>
      </Card>

      <CreateJourney open={creating} onClose={() => setCreating(false)} coverIndex={journeys.length} />

      <Modal
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        title={confirm?.finished ? tt("This journey cannot be deleted", "ลบเส้นทางนี้ไม่ได้") : tt("Delete this journey?", "ลบเส้นทางนี้ใช่ไหม")}
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirm(null)}>
              {t("action.cancel")}
            </Button>
            {confirm?.finished ? (
              <Button
                disabled={busy || confirm.status !== "PUBLISHED"}
                onClick={() => {
                  const target = confirm;
                  setConfirm(null);
                  setStatus(target, false);
                }}
              >
                {confirm.status === "PUBLISHED" ? tt("Hide it instead", "ซ่อนแทน") : tt("Already hidden", "ซ่อนอยู่แล้ว")}
              </Button>
            ) : (
              <Button
                variant="danger"
                onClick={() => {
                  const target = confirm!;
                  setConfirm(null);
                  hold({
                    id: target.id,
                    saying: { en: `Deleted "${target.titleEn}".`, th: `ลบ "${target.titleTh ?? target.titleEn}" แล้ว` },
                    commit: () => deleteJourney({ id: target.id }),
                  });
                }}
              >
                {t("action.delete")}
              </Button>
            )}
          </>
        }
      >
        <p className="text-sm leading-relaxed text-muted">
          {confirm?.finished
            ? tt(
                `${confirm.finished} ${confirm.finished === 1 ? "person has" : "people have"} finished "${confirm.titleEn}", so it stays on record. Hide it and new learners will not see it.`,
                `มีพนักงานเรียนจบ "${confirm.titleTh ?? confirm.titleEn}" แล้ว ${confirm.finished} คน จึงต้องเก็บไว้เป็นหลักฐาน ซ่อนแล้วผู้เรียนจะไม่เห็นเส้นทางนี้`,
              )
            : tt(
                "Only the journey goes. Its courses, and what people have learned in them, stay.",
                "ลบเฉพาะเส้นทาง คอร์สข้างในและความคืบหน้าของผู้เรียนยังอยู่ครบ",
              )}
        </p>
      </Modal>
    </div>
  );
}

/** Just a name; the editor opens on the empty list, ready for courses. */
function CreateJourney({ open, onClose, coverIndex }: { open: boolean; onClose: () => void; coverIndex: number }) {
  const { t, tt } = useT();
  const router = useRouter();
  const [th, setTh] = useState("");
  const [en, setEn] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  const create = () => {
    if (busy) return;
    const title = en.trim() || th.trim();
    if (!title) return setError(tt("Give the journey a name first.", "กรุณาตั้งชื่อเส้นทางก่อน"));
    setError(null);
    startTransition(async () => {
      const res = await createJourney({
        titleEn: title,
        titleTh: th.trim() || (hasThai(title) ? title : ""),
        cover: COVERS[coverIndex % COVERS.length]!,
      }).catch(() => null);
      if (res?.ok) router.push(journeyHref(res.id));
      else
        setError(
          res
            ? tt(res.error.en, res.error.th)
            : tt("Could not create it. Please try again.", "สร้างไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"),
        );
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tt("Create journey", "สร้างเส้นทาง")}
      subtitle={tt(
        "It starts as a draft. Staff see nothing until you publish.",
        "เริ่มเป็นฉบับร่าง พนักงานจะยังไม่เห็นจนกว่าจะเผยแพร่",
      )}
      width="max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t("action.cancel")}
          </Button>
          <Button onClick={create} disabled={busy}>
            {busy ? tt("Creating…", "กำลังสร้าง…") : tt("Create and add courses", "สร้างและเลือกคอร์ส")}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          create();
        }}
        className="space-y-4 pb-10"
      >
        <Field label={tt("Name in Thai", "ชื่อภาษาไทย")} twin={twin(en, th, "th", "name of a training journey", setTh)}>
          <Input
            autoFocus
            value={th}
            maxLength={160}
            placeholder={tt("e.g. เส้นทางหัวหน้าทีมมือใหม่", "เช่น เส้นทางหัวหน้าทีมมือใหม่")}
            onChange={(e) => {
              setTh(e.target.value);
              setError(null);
            }}
          />
        </Field>
        <Field label={tt("Name in English", "ชื่อภาษาอังกฤษ")} twin={twin(th, en, "en", "name of a training journey", setEn)}>
          <Input
            value={en}
            maxLength={160}
            onChange={(e) => {
              setEn(e.target.value);
              setError(null);
            }}
          />
        </Field>
        {error ? (
          <p role="alert" className="text-sm text-accent">
            {error}
          </p>
        ) : null}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
