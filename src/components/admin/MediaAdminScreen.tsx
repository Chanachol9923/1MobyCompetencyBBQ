"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import {
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { Button, Card, Field, IconSwap, Input, Modal, Pill, Select, Textarea } from "@/components/ui";
import {
  IconAction,
  TableWrap,
  Td,
  Th,
} from "@/components/admin/shared";
import { CourseCascade } from "@/components/admin/CourseCascade";
import { ResultBanner } from "@/components/admin/rbac-shared";
import {
  FileField,
  checkFile,
  readVideo,
  uploadMedia,
  type PickedFile,
} from "@/components/admin/media-upload";
import { countPdfPages } from "@/components/learning/PdfReader";
import { MEDIA_LIMITS } from "@/components/learning/model";
import {
  formatBytes,
  formatDuration,
  type AdminDocumentRow,
  type AdminShortRow,
  type MediaAdminData,
  type MediaOption,
  type MediaResult,
  type MediaStatus,
} from "@/components/learning/media-types";
import {
  deleteDocument,
  deleteShort,
  discardUpload,
  saveDocument,
  saveShort,
  setDocumentPublished,
  setShortPublished,
} from "@/server/learning-media";
import { undoable, useUndo } from "@/lib/undo";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { AiWork, TranscriptBadge, useReadingStates, useTranscriptStates } from "@/components/admin/TranscriptControls";
import { twin } from "@/components/ui/TranslateOffer";

/* ------------------------------------------------------------- plumbing */

const fileName = (url: string) => decodeURIComponent(url.split("/").pop() ?? "file");

/**
 * Shared bits of both editors: the banner, the pending flag, and the files
 * uploaded while a form is open — those are deleted again if the form is
 * cancelled, so abandoned uploads do not pile up in storage.
 */
function useEditor() {
  const [result, setResult] = useState<MediaResult | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const fresh = useRef(new Set<string>());

  const forget = (url: string | null | undefined) => {
    if (url && fresh.current.delete(url)) void discardUpload({ url }).catch(() => {});
  };
  const remember = (url: string | null | undefined) => {
    if (url) fresh.current.add(url);
  };
  const discardAll = () => {
    for (const url of fresh.current) void discardUpload({ url }).catch(() => {});
    fresh.current.clear();
  };

  return {
    result,
    setResult,
    formError,
    setFormError,
    busy,
    startTransition,
    forget,
    remember,
    discardAll,
    keepAll: () => fresh.current.clear(),
  };
}

function StatusPill({ status }: { status: MediaStatus }) {
  const { t } = useT();
  return status === "PUBLISHED" ? (
    <Pill tone="success" className="whitespace-nowrap">{t("status.published")}</Pill>
  ) : (
    <Pill tone="warn" className="whitespace-nowrap">{t("status.draft")}</Pill>
  );
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="mb-4 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-xs text-ink"
    >
      {message}
    </p>
  );
}

/**
 * Which course a file is in. Almost always the one that is open, so that is
 * all it says until somebody wants to move the file elsewhere.
 */
function CourseHomeField({
  data,
  draft,
  home,
  onChange,
}: {
  data: MediaAdminData;
  draft: { courseId: string };
  home: CourseHome;
  onChange: (patch: { courseId: string; competencyId: string }) => void;
}) {
  const { tt } = useT();
  const [moving, setMoving] = useState(false);
  return (
    <fieldset className="rounded-xl border border-line p-4 sm:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">
          {tt("In the course", "อยู่ในคอร์ส")}{" "}
          <b className="text-ink">{home.title}</b>
        </p>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setMoving((m) => !m);
            onChange({ courseId: home.id, competencyId: home.competencyId ?? "" });
          }}
        >
          {moving ? tt("Keep it here", "ไว้ที่คอร์สนี้") : tt("Move to another course", "ย้ายไปคอร์สอื่น")}
        </Button>
      </div>
      {moving ? (
        <div className="mt-3 border-t border-line pt-4">
          <CourseCascade
            data={data}
            value={draft.courseId === home.id ? "" : draft.courseId}
            onChange={(courseId, competencyId) => onChange({ courseId, competencyId })}
          />
        </div>
      ) : null}
    </fieldset>
  );
}

/** The course a list belongs to: new files start in it, with its competency. */
export type CourseHome = { id: string; title: string; competencyId: string | null };

/* ================================================================ shorts */

type ShortDraft = {
  id: string;
  titleEn: string;
  titleTh: string;
  captionEn: string;
  captionTh: string;
  video: PickedFile | null;
  durationSec: number;
  landscape: boolean;
  posterUrl: string | null;
  competencyId: string;
  courseId: string;
};

const emptyShort = (home: CourseHome): ShortDraft => ({
  id: "",
  titleEn: "",
  titleTh: "",
  captionEn: "",
  captionTh: "",
  video: null,
  durationSec: 0,
  landscape: false,
  posterUrl: null,
  competencyId: home.competencyId ?? "",
  courseId: home.id,
});

const fromShort = (s: AdminShortRow): ShortDraft => ({
  id: s.id,
  titleEn: s.titleEn,
  titleTh: s.titleTh ?? "",
  captionEn: s.captionEn ?? "",
  captionTh: s.captionTh ?? "",
  video: { url: s.videoUrl, bytes: s.videoBytes, name: fileName(s.videoUrl) },
  durationSec: s.durationSec,
  landscape: false,
  posterUrl: s.posterUrl,
  competencyId: s.competencyId ?? "",
  courseId: s.courseId ?? "",
});

const deleted = (x: { titleEn: string; titleTh: string | null }) => ({
  en: `"${x.titleEn}" deleted.`,
  th: `ลบ "${x.titleTh ?? x.titleEn}" แล้ว`,
});

/** Upload, tag and publish the Reels-style shorts. */
const NO_STATES = {};

export function ShortsAdmin({ data, course }: { data: MediaAdminData; course: CourseHome }) {
  const { t, tt, lang } = useT();
  const { hold, held } = useUndo();
  const ed = useEditor();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ShortDraft>(() => emptyShort(course));
  const [confirm, setConfirm] = useState<AdminShortRow | null>(null);
  const [posterBusy, setPosterBusy] = useState(false);
  const meta = useRef<{ durationSec: number; landscape: boolean; poster: Blob | null } | null>(null);
  const posterInput = useRef<HTMLInputElement>(null);

  const shorts = useMemo(() => data.shorts.filter((s) => s.courseId === course.id && !held.has(s.id)),
    [data.shorts, course.id, held],
  );
  const { states: subtitles, refresh: refreshSubtitles } = useTranscriptStates(shorts.map((s) => s.videoUrl));
  const title = (s: { titleEn: string; titleTh: string | null }) =>
    lang === "th" ? (s.titleTh ?? s.titleEn) : s.titleEn;
  const set = <K extends keyof ShortDraft>(k: K, v: ShortDraft[K]) =>
    setDraft((d) => ({ ...d, [k]: v }));

  function openEditor(row?: AdminShortRow) {
    setDraft(row ? fromShort(row) : emptyShort(course));
    ed.setFormError(null);
    setOpen(true);
  }
  function close() {
    ed.discardAll();
    setOpen(false);
  }

  async function setPoster(blob: Blob, name: string) {
    setPosterBusy(true);
    try {
      const url = await uploadMedia(blob, "image", "posters", undefined, name);
      ed.remember(url);
      setDraft((d) => {
        ed.forget(d.posterUrl);
        return { ...d, posterUrl: url };
      });
    } catch {
      ed.setFormError(tt("The cover image could not be uploaded.", "อัปโหลดภาพปกไม่สำเร็จ"));
    } finally {
      setPosterBusy(false);
    }
  }

  function save(publish: boolean) {
    if (!draft.video) {
      ed.setFormError(tt("Upload a video first.", "กรุณาอัปโหลดวิดีโอก่อน"));
      return;
    }
    if (!draft.courseId) {
      ed.setFormError(tt("Choose the course this short belongs to.", "กรุณาเลือกหลักสูตรที่คลิปนี้สังกัด"));
      return;
    }
    const payload = {
      id: draft.id,
      titleEn: draft.titleEn,
      titleTh: draft.titleTh,
      captionEn: draft.captionEn,
      captionTh: draft.captionTh,
      videoUrl: draft.video.url,
      posterUrl: draft.posterUrl,
      videoBytes: draft.video.bytes,
      durationSec: draft.durationSec,
      competencyId: draft.competencyId,
      courseId: draft.courseId,
      publish,
    };
    ed.setFormError(null);
    ed.startTransition(async () => {
      const was = data.shorts.find((s) => s.id === payload.id);
      const res = await undoable(
        () => saveShort(payload),
        (id) =>
          was
            ? saveShort({
                id: was.id,
                titleEn: was.titleEn,
                titleTh: was.titleTh ?? "",
                captionEn: was.captionEn ?? "",
                captionTh: was.captionTh ?? "",
                videoUrl: was.videoUrl,
                posterUrl: was.posterUrl,
                videoBytes: was.videoBytes,
                durationSec: was.durationSec,
                competencyId: was.competencyId ?? "",
                courseId: was.courseId ?? "",
                publish: was.status === "PUBLISHED",
              })
            : deleteShort({ id }),
      )();
      // a file that was replaced is gone for good, so there is no way back
      if (res.ok && was && (was.videoUrl !== payload.videoUrl || was.posterUrl !== payload.posterUrl)) {
        delete res.undo;
      }
      if (res.ok) {
        ed.keepAll();
        setOpen(false);
        ed.setResult(res);
      } else {
        ed.setFormError(tt(res.error.en, res.error.th));
      }
    });
  }

  const run = (fn: () => Promise<MediaResult>) =>
    ed.startTransition(async () => ed.setResult(await fn()));

  return (
    <div>
      <ResultBanner result={ed.result} onDismiss={() => ed.setResult(null)} />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-[52ch] text-sm leading-relaxed text-muted">
          {tt(
            "Vertical clips of up to 3 minutes. They play in the Shorts feed and beside this course's chapters.",
            "คลิปแนวตั้งไม่เกิน 3 นาที แสดงในฟีด Shorts และข้างบทเรียนของคอร์สนี้",
          )}
        </p>
        <Button size="sm" onClick={() => openEditor()}>
          <Plus size={15} />
          {tt("Upload short", "อัปโหลดคลิปสั้น")}
        </Button>
      </div>

      <AiWork className="mt-4" transcripts={subtitles} readings={NO_STATES} />

      <Card className="mt-4 overflow-hidden">
        <TableWrap>
          <table className="w-full min-w-[640px] border-collapse xl:min-w-0">
            <thead>
              <tr className="border-y border-line/70 bg-surface/60">
                <Th>{tt("Short", "คลิปสั้น")}</Th>
                <Th>{tt("Viewers", "ผู้ชม")}</Th>
                <Th>{tt("Watched to end", "ดูจนจบ")}</Th>
                <Th>{tt("Likes", "ถูกใจ")}</Th>
                <Th>{t("label.status")}</Th>
                <Th className="text-right">{t("label.actions")}</Th>
              </tr>
            </thead>
            <tbody>
              {shorts.map((s) => (
                <tr key={s.id} className="border-b border-line/60 last:border-0">
                  <Td>
                    <div className="flex items-center gap-3">
                      <span className="relative h-14 w-8 shrink-0 overflow-hidden rounded-md bg-ink">
                        {s.posterUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={s.posterUrl} alt="" className="h-full w-full object-cover" />
                        ) : null}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-bold">{title(s)}</span>
                        <span className="block text-[11px] text-muted">
                          {formatDuration(s.durationSec)} · {formatBytes(s.videoBytes)}
                        </span>
                        <span className="mt-1 block">
                          <TranscriptBadge
                            url={s.videoUrl}
                            state={subtitles[s.videoUrl]}
                            onChanged={() => void refreshSubtitles()}
                          />
                        </span>
                      </span>
                    </div>
                  </Td>
                  <Td className="text-muted">{s.views}</Td>
                  <Td className="text-muted">
                    {s.completions}
                    {s.views ? (
                      <span className="ml-1 text-[11px] text-line-2">
                        ({Math.round((s.completions / s.views) * 100)}%)
                      </span>
                    ) : null}
                  </Td>
                  <Td className="text-muted">{s.likes}</Td>
                  <Td>
                    <StatusPill status={s.status} />
                  </Td>
                  <Td>
                    <div className="flex justify-end gap-2">
                      <IconAction
                        disabled={ed.busy}
                        aria-label={
                          s.status === "PUBLISHED"
                            ? tt("Unpublish", "ยกเลิกการเผยแพร่")
                            : tt("Publish", "เผยแพร่")
                        }
                        title={
                          s.status === "PUBLISHED"
                            ? tt("Unpublish", "ยกเลิกการเผยแพร่")
                            : tt("Publish", "เผยแพร่")
                        }
                        onClick={() =>
                          run(
                              undoable(
                                () => setShortPublished({ id: s.id, publish: s.status !== "PUBLISHED" }),
                                () => setShortPublished({ id: s.id, publish: s.status === "PUBLISHED" }),
                              ),
                            )
                        }
                      >
                        <IconSwap on={s.status === "PUBLISHED"} whenOn={<EyeOff size={14} />} whenOff={<Eye size={14} />} />
                      </IconAction>
                      <IconAction
                        tone="brand"
                        aria-label={`${t("action.edit")} ${s.titleEn}`}
                        onClick={() => openEditor(s)}
                      >
                        <Pencil size={14} />
                      </IconAction>
                      <IconAction
                        tone="danger"
                        aria-label={`${t("action.delete")} ${s.titleEn}`}
                        onClick={() => setConfirm(s)}
                      >
                        <Trash2 size={14} />
                      </IconAction>
                    </div>
                  </Td>
                </tr>
              ))}
              {shorts.length === 0 ? (
                <tr>
                  <Td colSpan={6} className="py-10 text-center text-muted">
                    {tt(
                          "No shorts yet. Upload a vertical video of up to 3 minutes.",
                          "ยังไม่มีคลิปสั้น อัปโหลดวิดีโอแนวตั้งความยาวไม่เกิน 3 นาทีได้เลย",
                    )}
                  </Td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </TableWrap>
      </Card>

      <Modal
        open={open}
        onClose={close}
        title={draft.id ? tt("Edit short", "แก้ไขคลิปสั้น") : tt("Upload short", "อัปโหลดคลิปสั้น")}
        subtitle={tt(
          `A vertical (9:16) video of up to ${MEDIA_LIMITS.shortMaxSeconds / 60} minutes. Shorts earn no points.`,
          `วิดีโอแนวตั้ง (9:16) ยาวไม่เกิน ${MEDIA_LIMITS.shortMaxSeconds / 60} นาที คลิปสั้นไม่ได้คะแนน`,
        )}
        width="max-w-3xl"
        footer={
          <>
            <Button variant="outline" onClick={close}>
              {t("action.cancel")}
            </Button>
            <Button variant="secondary" onClick={() => save(false)} disabled={ed.busy || posterBusy}>
              {tt("Save as draft", "บันทึกฉบับร่าง")}
            </Button>
            <Button onClick={() => save(true)} disabled={ed.busy || posterBusy}>
              {tt("Publish", "เผยแพร่")}
            </Button>
          </>
        }
      >
        <FormError message={ed.formError} />
        <div className="grid gap-5 sm:grid-cols-[160px_minmax(0,1fr)]">
          {/* cover */}
          <div>
            <div className="relative mx-auto aspect-[9/16] w-32 overflow-hidden rounded-xl bg-ink sm:w-full">
              {draft.posterUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={draft.posterUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="grid h-full place-items-center p-3 text-center text-[11px] text-white/60">
                  {posterBusy
                    ? tt("Making the cover…", "กำลังสร้างภาพปก…")
                    : tt("The cover is taken from the video", "ระบบจะใช้ภาพจากวิดีโอเป็นปก")}
                </div>
              )}
            </div>
            <input
              ref={posterInput}
              type="file"
              accept={MEDIA_LIMITS.image.types.join(",")}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                const problem = checkFile(f, "image");
                if (problem) return ed.setFormError(tt(problem.en, problem.th));
                void setPoster(f, f.name);
              }}
            />
            <Button
              variant="outline"
              size="sm"
              className="mt-2 w-full"
              disabled={posterBusy}
              onClick={() => posterInput.current?.click()}
            >
              <ImagePlus size={14} /> {tt("Change cover", "เปลี่ยนภาพปก")}
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <p className="mb-1.5 text-sm font-medium text-ink">{tt("Video", "วิดีโอ")} *</p>
              <FileField
                kind="video"
                folder="shorts"
                value={draft.video}
                hint={tt(
                  `Vertical MP4 works best · up to ${MEDIA_LIMITS.shortMaxSeconds / 60} min · ${MEDIA_LIMITS.video.maxMB} MB`,
                  `แนะนำ MP4 แนวตั้ง · ไม่เกิน ${MEDIA_LIMITS.shortMaxSeconds / 60} นาที · ${MEDIA_LIMITS.video.maxMB} MB`,
                )}
                prepare={async (file) => {
                  const m = await readVideo(file);
                  if (m.durationSec > MEDIA_LIMITS.shortMaxSeconds) {
                    return {
                      en: `This video is ${formatDuration(m.durationSec)} long; a short can be at most ${MEDIA_LIMITS.shortMaxSeconds / 60} minutes. Add longer videos as a course chapter.`,
                      th: `วิดีโอนี้ยาว ${formatDuration(m.durationSec)} คลิปสั้นยาวได้ไม่เกิน ${MEDIA_LIMITS.shortMaxSeconds / 60} นาที วิดีโอที่ยาวกว่านี้ให้เพิ่มเป็นบทเรียนในหลักสูตร`,
                    };
                  }
                  meta.current = { durationSec: m.durationSec, landscape: m.width > m.height, poster: m.poster };
                  return null;
                }}
                onChange={(video) => {
                  ed.forget(draft.video?.url);
                  if (!video) {
                    setDraft((d) => ({ ...d, video: null, durationSec: 0, landscape: false }));
                    return;
                  }
                  ed.remember(video.url);
                  const m = meta.current;
                  setDraft((d) => ({
                    ...d,
                    video,
                    durationSec: m?.durationSec ?? d.durationSec,
                    landscape: m?.landscape ?? false,
                    // a title to start from, which the admin will usually rewrite
                    titleEn: d.titleEn || video.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " "),
                  }));
                  if (m?.poster) void setPoster(m.poster, "cover.jpg");
                }}
              />
              {draft.video ? (
                <p className="mt-1.5 text-xs text-muted">
                  {tt("Length", "ความยาว")} {formatDuration(draft.durationSec)}
                  {draft.landscape ? (
                    <span className="ml-2 text-amber">
                      {tt(
                        "· This video is landscape; it will be cropped to fill a phone screen.",
                        "· วิดีโอนี้เป็นแนวนอน ภาพจะถูกครอปให้เต็มจอมือถือ",
                      )}
                    </span>
                  ) : null}
                </p>
              ) : null}
            </div>

            <Field twin={twin(draft.titleTh, draft.titleEn, "en", "title", (v) => set("titleEn", v))} label={`${tt("Title (English)", "ชื่อ (อังกฤษ)")} *`}>
              <Input value={draft.titleEn} maxLength={120} onChange={(e) => set("titleEn", e.target.value)} />
            </Field>
            <Field twin={twin(draft.titleEn, draft.titleTh, "th", "title", (v) => set("titleTh", v))} label={tt("Title (Thai)", "ชื่อ (ไทย)")}>
              <Input
                value={draft.titleTh}
                maxLength={120}
                placeholder={tt("Optional", "ไม่บังคับ")}
                onChange={(e) => set("titleTh", e.target.value)}
              />
            </Field>
            <Field twin={twin(draft.captionTh, draft.captionEn, "en", "caption of a short video", (v) => set("captionEn", v))} label={tt("Caption (English)", "คำบรรยาย (อังกฤษ)")}>
              <Textarea
                value={draft.captionEn}
                maxLength={500}
                placeholder={tt("One or two lines on the key point", "สรุปประเด็นสำคัญ 1-2 บรรทัด")}
                onChange={(e) => set("captionEn", e.target.value)}
              />
            </Field>
            <Field twin={twin(draft.captionEn, draft.captionTh, "th", "caption of a short video", (v) => set("captionTh", v))} label={tt("Caption (Thai)", "คำบรรยาย (ไทย)")}>
              <Textarea
                value={draft.captionTh}
                maxLength={500}
                placeholder={tt("Optional", "ไม่บังคับ")}
                onChange={(e) => set("captionTh", e.target.value)}
              />
            </Field>
            <CourseHomeField key={draft.id || "new"} data={data} draft={draft} home={course} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} />
          </div>
        </div>
      </Modal>

      <DeleteConfirm
        open={Boolean(confirm)}
        title={tt("Delete short", "ลบคลิปสั้น")}
        name={confirm ? title(confirm) : ""}
        detail={tt(
          "The video file is deleted too, along with its views and likes.",
          "ไฟล์วิดีโอ ยอดชม และยอดถูกใจจะถูกลบไปด้วย",
        )}
        busy={ed.busy}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          const target = confirm;
          setConfirm(null);
          if (target) hold({ id: target.id, saying: deleted(target), commit: () => deleteShort({ id: target.id }) });
        }}
      />
    </div>
  );
}

/* ============================================================= documents */

type DocDraft = {
  id: string;
  titleEn: string;
  titleTh: string;
  descriptionEn: string;
  descriptionTh: string;
  file: PickedFile | null;
  pages: number;
  competencyId: string;
  courseId: string;
};

const emptyDoc = (home: CourseHome): DocDraft => ({
  id: "",
  titleEn: "",
  titleTh: "",
  descriptionEn: "",
  descriptionTh: "",
  file: null,
  pages: 0,
  competencyId: home.competencyId ?? "",
  courseId: home.id,
});

const fromDoc = (d: AdminDocumentRow): DocDraft => ({
  id: d.id,
  titleEn: d.titleEn,
  titleTh: d.titleTh ?? "",
  descriptionEn: d.descriptionEn ?? "",
  descriptionTh: d.descriptionTh ?? "",
  file: { url: d.fileUrl, bytes: d.fileBytes, name: fileName(d.fileUrl) },
  pages: d.pages,
  competencyId: d.competencyId ?? "",
  courseId: d.courseId ?? "",
});

/** Upload and publish PDF handbooks, guides and slide decks. */
export function DocumentsAdmin({ data, course }: { data: MediaAdminData; course: CourseHome }) {
  const { t, tt, lang } = useT();
  const { hold, held } = useUndo();
  const ed = useEditor();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DocDraft>(() => emptyDoc(course));
  const [confirm, setConfirm] = useState<AdminDocumentRow | null>(null);
  const pagesRead = useRef(0);

  const documents = useMemo(
    () => data.documents.filter((d) => d.courseId === course.id && !held.has(d.id)),
    [data.documents, course.id, held],
  );
  const { states: readings } = useReadingStates(documents.map((d) => d.fileUrl));
  // how far the reading is now, rather than when the page was opened
  const readOf = (d: AdminDocumentRow) => readings[d.fileUrl] ?? d.aiRead;
  const title = (d: { titleEn: string; titleTh: string | null }) =>
    lang === "th" ? (d.titleTh ?? d.titleEn) : d.titleEn;
  const set = <K extends keyof DocDraft>(k: K, v: DocDraft[K]) =>
    setDraft((d) => ({ ...d, [k]: v }));

  function openEditor(row?: AdminDocumentRow) {
    setDraft(row ? fromDoc(row) : emptyDoc(course));
    ed.setFormError(null);
    setOpen(true);
  }
  function close() {
    ed.discardAll();
    setOpen(false);
  }

  function save(publish: boolean) {
    if (!draft.file) {
      ed.setFormError(tt("Upload a PDF first.", "กรุณาอัปโหลดไฟล์ PDF ก่อน"));
      return;
    }
    if (!draft.courseId) {
      ed.setFormError(tt("Choose the course this document belongs to.", "กรุณาเลือกหลักสูตรที่เอกสารนี้สังกัด"));
      return;
    }
    const payload = {
      id: draft.id,
      titleEn: draft.titleEn,
      titleTh: draft.titleTh,
      descriptionEn: draft.descriptionEn,
      descriptionTh: draft.descriptionTh,
      fileUrl: draft.file.url,
      fileBytes: draft.file.bytes,
      pages: draft.pages,
      competencyId: draft.competencyId,
      courseId: draft.courseId,
      publish,
    };
    ed.setFormError(null);
    ed.startTransition(async () => {
      const was = data.documents.find((d) => d.id === payload.id);
      const res = await undoable(
        () => saveDocument(payload),
        (id) =>
          was
            ? saveDocument({
                id: was.id,
                titleEn: was.titleEn,
                titleTh: was.titleTh ?? "",
                descriptionEn: was.descriptionEn ?? "",
                descriptionTh: was.descriptionTh ?? "",
                fileUrl: was.fileUrl,
                fileBytes: was.fileBytes,
                pages: was.pages,
                competencyId: was.competencyId ?? "",
                courseId: was.courseId ?? "",
                publish: was.status === "PUBLISHED",
              })
            : deleteDocument({ id }),
      )();
      // a file that was replaced is gone for good, so there is no way back
      if (res.ok && was && was.fileUrl !== payload.fileUrl) delete res.undo;
      if (res.ok) {
        ed.keepAll();
        setOpen(false);
        ed.setResult(res);
      } else {
        ed.setFormError(tt(res.error.en, res.error.th));
      }
    });
  }

  const run = (fn: () => Promise<MediaResult>) =>
    ed.startTransition(async () => ed.setResult(await fn()));

  return (
    <div>
      <ResultBanner result={ed.result} onDismiss={() => ed.setResult(null)} />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-[52ch] text-sm leading-relaxed text-muted">
          {tt(
            "PDFs to read alongside the chapters: a handbook, a checklist, slides. The study assistant reads them too.",
            "ไฟล์ PDF อ่านประกอบบทเรียน เช่น คู่มือ เช็กลิสต์ สไลด์ ผู้ช่วย AI จะอ่านไว้ใช้ตอบคำถามด้วย",
          )}
        </p>
        <Button size="sm" onClick={() => openEditor()}>
          <Plus size={15} />
          {tt("Upload PDF", "อัปโหลด PDF")}
        </Button>
      </div>

      <AiWork className="mt-4" transcripts={NO_STATES} readings={readings} />

      <Card className="mt-4 overflow-hidden">
        <TableWrap>
          <table className="w-full min-w-[640px] border-collapse xl:min-w-0">
            <thead>
              <tr className="border-y border-line/70 bg-surface/60">
                <Th>{tt("Document", "เอกสาร")}</Th>
                <Th>{tt("Readers", "ผู้อ่าน")}</Th>
                <Th>{tt("Read to end", "อ่านจนจบ")}</Th>
                <Th>{t("label.status")}</Th>
                <Th className="text-right">{t("label.actions")}</Th>
              </tr>
            </thead>
            <tbody>
              {documents.map((d) => (
                <tr key={d.id} className="border-b border-line/60 last:border-0">
                  <Td>
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-tint text-brand">
                        <FileText size={17} />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-bold">{title(d)}</span>
                        <span className="block text-[11px] text-muted">
                          {d.pages} {tt("pages", "หน้า")} · {formatBytes(d.fileBytes)}
                        </span>
                        <span
                          className={cn(
                            "mt-0.5 block text-[11px]",
                            readOf(d)?.status === "READY" ? "text-success" : readOf(d)?.status === "FAILED" ? "text-accent" : "text-muted",
                          )}
                        >
                          {!readOf(d)
                            ? tt("AI has not read it yet", "AI ยังไม่ได้อ่านเอกสารนี้")
                            : readOf(d)!.status === "READY"
                              ? tt("AI has read it — used in answers and quizzes", "AI อ่านแล้ว — ใช้ตอบคำถามและออกข้อสอบ")
                              : readOf(d)!.status === "FAILED"
                                ? tt("AI could not read it", "AI อ่านเอกสารนี้ไม่สำเร็จ")
                                : tt(`AI is reading… ${readOf(d)!.pagesRead}/${d.pages} pages`, `AI กำลังอ่าน… ${readOf(d)!.pagesRead}/${d.pages} หน้า`)}
                        </span>
                      </span>
                    </div>
                  </Td>
                  <Td className="text-muted">{d.readers}</Td>
                  <Td className="text-muted">{d.completions}</Td>
                  <Td>
                    <StatusPill status={d.status} />
                  </Td>
                  <Td>
                    <div className="flex justify-end gap-2">
                      <a
                        href={d.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={tt("Open the PDF", "เปิดไฟล์ PDF")}
                        title={tt("Open the PDF", "เปิดไฟล์ PDF")}
                        className="grid size-8 place-items-center rounded-lg border border-line bg-white text-muted transition hover:bg-surface hover:text-ink max-lg:size-11"
                      >
                        <ExternalLink size={14} />
                      </a>
                      <IconAction
                        disabled={ed.busy}
                        aria-label={
                          d.status === "PUBLISHED"
                            ? tt("Unpublish", "ยกเลิกการเผยแพร่")
                            : tt("Publish", "เผยแพร่")
                        }
                        title={
                          d.status === "PUBLISHED"
                            ? tt("Unpublish", "ยกเลิกการเผยแพร่")
                            : tt("Publish", "เผยแพร่")
                        }
                        onClick={() =>
                          run(
                            undoable(
                              () => setDocumentPublished({ id: d.id, publish: d.status !== "PUBLISHED" }),
                              () => setDocumentPublished({ id: d.id, publish: d.status === "PUBLISHED" }),
                            ),
                          )
                        }
                      >
                        <IconSwap on={d.status === "PUBLISHED"} whenOn={<EyeOff size={14} />} whenOff={<Eye size={14} />} />
                      </IconAction>
                      <IconAction
                        tone="brand"
                        aria-label={`${t("action.edit")} ${d.titleEn}`}
                        onClick={() => openEditor(d)}
                      >
                        <Pencil size={14} />
                      </IconAction>
                      <IconAction
                        tone="danger"
                        aria-label={`${t("action.delete")} ${d.titleEn}`}
                        onClick={() => setConfirm(d)}
                      >
                        <Trash2 size={14} />
                      </IconAction>
                    </div>
                  </Td>
                </tr>
              ))}
              {documents.length === 0 ? (
                <tr>
                  <Td colSpan={5} className="py-10 text-center text-muted">
                    {tt(
                          "No documents yet. Upload a handbook, guide or slide deck as a PDF.",
                          "ยังไม่มีเอกสาร อัปโหลดคู่มือ เอกสารแนะนำ หรือสไลด์เป็นไฟล์ PDF",
                    )}
                  </Td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </TableWrap>
      </Card>

      <Modal
        open={open}
        onClose={close}
        title={draft.id ? tt("Edit document", "แก้ไขเอกสาร") : tt("Upload document", "อัปโหลดเอกสาร")}
        subtitle={tt(
          `Employees read it in the app and earn ${data.documentPoints} points for reaching the last page.`,
          `พนักงานอ่านได้ในแอป และได้ ${data.documentPoints} คะแนนเมื่ออ่านถึงหน้าสุดท้าย`,
        )}
        width="max-w-2xl"
        footer={
          <>
            <Button variant="outline" onClick={close}>
              {t("action.cancel")}
            </Button>
            <Button variant="secondary" onClick={() => save(false)} disabled={ed.busy}>
              {tt("Save as draft", "บันทึกฉบับร่าง")}
            </Button>
            <Button onClick={() => save(true)} disabled={ed.busy}>
              {tt("Publish", "เผยแพร่")}
            </Button>
          </>
        }
      >
        <FormError message={ed.formError} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-sm font-medium text-ink">PDF *</p>
            <FileField
              kind="pdf"
              folder="documents"
              value={draft.file}
              prepare={async (file) => {
                pagesRead.current = await countPdfPages(file);
                return null;
              }}
              onChange={(file) => {
                ed.forget(draft.file?.url);
                if (!file) {
                  setDraft((d) => ({ ...d, file: null, pages: 0 }));
                  return;
                }
                ed.remember(file.url);
                setDraft((d) => ({
                  ...d,
                  file,
                  pages: pagesRead.current || d.pages,
                  titleEn: d.titleEn || file.name.replace(/\.pdf$/i, "").replace(/[-_]+/g, " "),
                }));
              }}
            />
            {draft.file ? (
              <p className="mt-1.5 text-xs text-muted">
                {draft.pages} {tt("pages", "หน้า")}
                {draft.id ? (
                  <span className="ml-2">
                    {tt(
                      "· Replacing the file starts everyone from page 1 again.",
                      "· หากเปลี่ยนไฟล์ ผู้อ่านทุกคนจะเริ่มจากหน้า 1 ใหม่",
                    )}
                  </span>
                ) : null}
              </p>
            ) : null}
          </div>
          <Field twin={twin(draft.titleTh, draft.titleEn, "en", "title", (v) => set("titleEn", v))} label={`${tt("Title (English)", "ชื่อ (อังกฤษ)")} *`}>
            <Input value={draft.titleEn} maxLength={160} onChange={(e) => set("titleEn", e.target.value)} />
          </Field>
          <Field twin={twin(draft.titleEn, draft.titleTh, "th", "title", (v) => set("titleTh", v))} label={tt("Title (Thai)", "ชื่อ (ไทย)")}>
            <Input
              value={draft.titleTh}
              maxLength={160}
              placeholder={tt("Optional", "ไม่บังคับ")}
              onChange={(e) => set("titleTh", e.target.value)}
            />
          </Field>
          <Field twin={twin(draft.descriptionTh, draft.descriptionEn, "en", "description of a document", (v) => set("descriptionEn", v))} label={tt("Description (English)", "คำอธิบาย (อังกฤษ)")}>
            <Textarea
              value={draft.descriptionEn}
              maxLength={800}
              placeholder={tt("What's inside and who it's for", "มีเนื้อหาอะไร และเหมาะกับใคร")}
              onChange={(e) => set("descriptionEn", e.target.value)}
            />
          </Field>
          <Field twin={twin(draft.descriptionEn, draft.descriptionTh, "th", "description of a document", (v) => set("descriptionTh", v))} label={tt("Description (Thai)", "คำอธิบาย (ไทย)")}>
            <Textarea
              value={draft.descriptionTh}
              maxLength={800}
              placeholder={tt("Optional", "ไม่บังคับ")}
              onChange={(e) => set("descriptionTh", e.target.value)}
            />
          </Field>
          <CourseHomeField key={draft.id || "new"} data={data} draft={draft} home={course} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} />
        </div>
      </Modal>

      <DeleteConfirm
        open={Boolean(confirm)}
        title={tt("Delete document", "ลบเอกสาร")}
        name={confirm ? title(confirm) : ""}
        detail={tt(
          "The PDF is deleted too, along with everyone's reading progress.",
          "ไฟล์ PDF และความคืบหน้าการอ่านของทุกคนจะถูกลบไปด้วย",
        )}
        busy={ed.busy}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          const target = confirm;
          setConfirm(null);
          if (target) hold({ id: target.id, saying: deleted(target), commit: () => deleteDocument({ id: target.id }) });
        }}
      />
    </div>
  );
}

/* ---------------------------------------------------------------- delete */

function DeleteConfirm({
  open,
  title,
  name,
  detail,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  name: string;
  detail: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { t, tt } = useT();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t("action.cancel")}
          </Button>
          <Button variant="danger" disabled={busy} onClick={onConfirm}>
            {t("action.delete")}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-muted">
        {tt("Delete", "ลบ")} <span className="font-medium text-ink">{name}</span>?{" "}
        {detail} {tt("This can't be undone. To hide it for now, unpublish it instead.", "การลบย้อนกลับไม่ได้ หากต้องการซ่อนชั่วคราว ให้ยกเลิกการเผยแพร่แทน")}
      </p>
    </Modal>
  );
}
