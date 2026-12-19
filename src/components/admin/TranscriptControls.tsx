"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Captions, Loader2, RefreshCw, Sparkles, TriangleAlert } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { useUi } from "@/lib/ui-state";
import { AiProgress } from "./AiProgress";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  getReadingStates,
  getTranscriptCues,
  getTranscriptStates,
  retranscribe,
  saveTranscriptEdits,
} from "@/server/transcript-admin";
import type { ReadingState, TranscriptAdminCue, TranscriptState } from "./transcript-types";

/**
 * Where each video's subtitles stand, refreshed every few seconds while any
 * of them is still being made.
 */
export function useTranscriptStates(urls: string[]) {
  return usePolled(urls, getTranscriptStates, transcriptBusy);
}

/** The same for how far the AI has read each PDF. */
export function useReadingStates(urls: string[]) {
  return usePolled(urls, getReadingStates, readingBusy);
}

const transcriptBusy = (s: TranscriptState) => s.enabled && s.stage !== "done" && s.stage !== "failed";
const readingBusy = (s: ReadingState) => s.status === "PENDING" || s.status === "PROCESSING";

function usePolled<S>(
  urls: string[],
  load: (input: { urls: string[] }) => Promise<Record<string, S>>,
  isBusy: (s: S) => boolean,
) {
  const [states, setStates] = useState<Record<string, S>>({});
  const key = useMemo(() => [...new Set(urls)].sort().join("|"), [urls]);
  const list = useMemo(() => (key ? key.split("|") : []), [key]);

  const refresh = useCallback(async () => {
    if (!list.length) return;
    try {
      setStates(await load({ urls: list }));
    } catch {
      /* the badges just stay as they were */
    }
  }, [list, load]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const busy = Object.values(states).some(isBusy);
  useEffect(() => {
    if (!busy) return;
    const id = window.setInterval(() => void refresh(), 5000);
    return () => window.clearInterval(id);
  }, [busy, refresh]);

  return { states, refresh };
}

/**
 * What the AI is working on for this page, as one bar. It goes on by itself on
 * the server, so the person is told they can leave.
 */
export function AiWork({
  transcripts,
  readings,
  className,
}: {
  transcripts: Record<string, TranscriptState>;
  readings: Record<string, ReadingState>;
  className?: string;
}) {
  const { tt } = useT();
  const videos = Object.values(transcripts).filter(transcriptBusy);
  const files = Object.values(readings).filter(readingBusy);
  const count = videos.length + files.length;
  if (!count) return null;
  // listening is nearly all of the work on a video; the two passes after it are short
  const shares = [
    ...videos.map((v) => (v.stage === "fix" ? 0.85 : v.stage === "summary" ? 0.95 : (v.percent / 100) * 0.8)),
    ...files.map((f) => (f.pages ? f.pagesRead / f.pages : 0)),
  ];
  const percent = Math.round((shares.reduce((a, b) => a + b, 0) / count) * 100);
  const what = [
    videos.length ? tt(`subtitles for ${videos.length} videos`, `ทำคำบรรยาย ${videos.length} คลิป`) : "",
    files.length ? tt(`reading ${files.length} documents`, `อ่านเอกสาร ${files.length} ไฟล์`) : "",
  ]
    .filter(Boolean)
    .join(tt(" and ", " และ"));
  return (
    <AiProgress
      className={className}
      percent={percent}
      title={tt(`AI at work: ${what}`, `AI กำลัง${what}`)}
      note={tt("You can leave this page. It carries on until it is finished.", "ออกจากหน้านี้ไปทำอย่างอื่นก่อนได้ ระบบทำต่อให้เองจนเสร็จ")}
    />
  );
}

/** A small chip for one video, with "view / correct" and "make again". */
export function TranscriptBadge({
  url,
  state,
  onChanged,
}: {
  url: string;
  state: TranscriptState | undefined;
  onChanged: () => void;
}) {
  const { tt } = useT();
  const { notify } = useUi();
  const [editing, setEditing] = useState(false);
  const [working, setWorking] = useState(false);

  const start = async (fresh: boolean) => {
    setWorking(true);
    try {
      await retranscribe({ url, fresh });
      notify(tt("Subtitles are being made. You can leave this page.", "เริ่มสร้างคำบรรยายแล้ว ไปทำอย่างอื่นก่อนได้"));
      onChanged();
    } finally {
      setWorking(false);
    }
  };

  const label = !state
    ? tt("No subtitles", "ยังไม่มีคำบรรยาย")
    : state.enabled && state.stage === "fix"
      ? tt("AI is fixing misheard words", "AI กำลังแก้คำที่ฟังผิด")
      : state.enabled && state.stage === "summary"
      ? tt("AI is writing the summary", "AI กำลังเขียนสรุป")
    : state.status === "READY"
      ? state.corrected
        ? tt(
            `Subtitles · ${state.cues} lines · AI fixed ${state.corrected}`,
            `คำบรรยาย · ${state.cues} บรรทัด · AI แก้คำ ${state.corrected}`,
          )
        : tt(`Subtitles · ${state.cues} lines`, `คำบรรยาย · ${state.cues} บรรทัด`)
      : state.status === "FAILED"
        ? tt("Subtitles failed", "สร้างคำบรรยายไม่สำเร็จ")
        : state.stage === "listen"
          ? tt(`Making subtitles ${state.percent}%`, `กำลังทำคำบรรยาย ${state.percent}%`)
          : tt("Queued for subtitles", "รอคิวทำคำบรรยาย");

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        title={state?.error ?? undefined}
        className={cn(
          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
          !state && "bg-surface text-muted",
          state?.status === "READY" && "bg-success/10 text-success",
          state?.status === "FAILED" && "bg-accent/10 text-accent",
          (state?.status === "PENDING" || state?.status === "PROCESSING") && "bg-brand-tint text-brand",
        )}
      >
        {state && transcriptBusy(state) ? (
          <Loader2 size={11} className="animate-spin" />
        ) : state?.status === "FAILED" ? (
          <TriangleAlert size={11} />
        ) : (
          <Captions size={11} />
        )}
        {label}
      </span>
      {state?.status === "READY" ? (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="rounded px-1 text-[11px] font-medium text-brand hover:underline"
        >
          {tt("View / correct", "ดู/แก้")}
        </button>
      ) : null}
      {!state || state.status === "FAILED" || state.status === "READY" ? (
        <button
          type="button"
          disabled={working}
          onClick={() => void start(Boolean(state))}
          className="inline-flex items-center gap-0.5 rounded px-1 text-[11px] font-medium text-muted hover:text-ink disabled:opacity-40"
        >
          <RefreshCw size={10} /> {state ? tt("Redo", "ทำใหม่") : tt("Make", "สร้าง")}
        </button>
      ) : null}
      {state && !state.enabled ? (
        <span className="text-[10px] text-amber">{tt("(the AI is not switched on)", "(ยังไม่ได้เปิดใช้ AI)")}</span>
      ) : null}
      {editing ? <TranscriptEditor url={url} onClose={() => setEditing(false)} onSaved={onChanged} /> : null}
    </span>
  );
}

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Every subtitle line, editable; an emptied line is removed. */
function TranscriptEditor({ url, onClose, onSaved }: { url: string; onClose: () => void; onSaved: () => void }) {
  const { tt } = useT();
  const { notify } = useUi();
  const [cues, setCues] = useState<TranscriptAdminCue[] | null>(null);
  const [changed, setChanged] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    void getTranscriptCues({ url }).then(setCues);
  }, [url]);

  const count = Object.keys(changed).length;

  const save = async () => {
    setSaving(true);
    try {
      const res = await saveTranscriptEdits({
        url,
        lines: Object.entries(changed).map(([id, text]) => ({ id, text })),
      });
      if (res.ok) {
        notify(tt("Corrections saved. The summary is being rewritten.", "บันทึกการแก้ไขแล้ว กำลังเขียนสรุปใหม่"));
        onSaved();
        onClose();
      } else notify(tt("Could not save.", "บันทึกไม่สำเร็จ"), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={tt("Subtitles", "คำบรรยาย")}
      subtitle={tt(
        "Correct what was misheard. Lines the AI already fixed show what was heard underneath. Your corrections are kept even if the video is transcribed again; empty a line to remove it.",
        "แก้คำที่ฟังผิดได้ที่นี่ บรรทัดที่ AI แก้ให้แล้วจะบอกไว้ข้างล่างว่าเดิมได้ยินว่าอะไร บรรทัดที่คุณแก้จะอยู่เหมือนเดิมแม้สร้างคำบรรยายใหม่ ถ้าจะเอาบรรทัดไหนออก ให้ลบข้อความทั้งบรรทัด",
      )}
      width="max-w-2xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {tt("Cancel", "ยกเลิก")}
          </Button>
          <Button onClick={() => void save()} disabled={!count || saving}>
            {count ? tt(`Save ${count} change(s)`, `บันทึก ${count} รายการ`) : tt("Save", "บันทึก")}
          </Button>
        </>
      }
    >
      {!cues ? (
        <p className="flex items-center gap-2 py-8 text-sm text-muted">
          <Loader2 size={16} className="animate-spin" /> {tt("Loading…", "กำลังโหลด…")}
        </p>
      ) : cues.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">{tt("No speech was found.", "ไม่พบเสียงพูดในวิดีโอนี้")}</p>
      ) : (
        <ol className="space-y-2">
          {cues.map((c) => (
            <li key={c.id} className="flex gap-3">
              <span className="w-12 shrink-0 pt-2 font-mono text-xs text-brand">{clock(c.startMs)}</span>
              <div className="min-w-0 flex-1">
                <textarea
                  rows={2}
                  defaultValue={c.text}
                  onChange={(e) => setChanged((m) => ({ ...m, [c.id]: e.target.value }))}
                  className={cn(
                    "min-h-[52px] w-full resize-y rounded-lg border bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20",
                    changed[c.id] !== undefined ? "border-amber" : c.edited ? "border-success/50" : "border-line",
                  )}
                />
                {c.rawText && !c.edited ? (
                  <p className="mt-1 flex items-start gap-1 text-[11px] leading-snug text-muted">
                    <Sparkles size={11} className="mt-0.5 shrink-0 text-brand" />
                    <span>
                      {tt("AI fixed · heard: ", "AI แก้แล้ว · ได้ยินว่า: ")}
                      <span className="line-through decoration-muted/60">{c.rawText}</span>
                    </span>
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}
