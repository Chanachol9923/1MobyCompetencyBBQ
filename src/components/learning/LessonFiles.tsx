"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Download, Loader2, PencilLine, Share } from "lucide-react";
import { Button } from "@/components/ui";
import { formatDateLocale } from "@/lib/datetime";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { formatBytes } from "./media-types";
import { fileType, type LessonFile } from "./model";
import { asFileName, handsOver, save, share } from "./take-away";

/** A sheet of paper with the kind of file written on it. */
export function FileTile({ name, small }: { name: string; small?: boolean }) {
  const type = fileType(name);
  return (
    <span
      aria-hidden
      className={cn(
        "relative grid shrink-0 place-items-end justify-items-center overflow-hidden rounded-[5px] rounded-tr-[12px] font-bold text-white",
        small ? "h-9 w-[30px] pb-1 text-[9px]" : "h-12 w-10 pb-1.5 text-[11px]",
      )}
      style={{ background: type?.tone ?? "#566072" }}
    >
      <span className={cn("absolute right-0 top-0 rounded-bl-[5px] bg-white/40", small ? "size-2.5" : "size-3.5")} />
      {type?.label ?? "FILE"}
    </span>
  );
}

type Work = { what: "download" | "share"; percent: number } | null;

/** Fetch a file whole, saying how far it has come. */
async function read(file: LessonFile, onPercent: (p: number) => void): Promise<File> {
  const res = await fetch(file.url);
  if (!res.ok || !res.body) throw new Error("not reachable");
  const total = Number(res.headers.get("content-length")) || file.bytes;
  const parts: BlobPart[] = [];
  const reader = res.body.getReader();
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value as BlobPart);
    got += value.length;
    if (total) onPercent(Math.min(99, Math.round((got / total) * 100)));
  }
  return new File(parts, file.name, { type: fileType(file.name)?.mime ?? "application/octet-stream" });
}

/** Where the board of a lesson is opened from, with a few strokes on it. */
function BoardTile() {
  return (
    <svg viewBox="0 0 40 48" className="h-12 w-10 shrink-0" aria-hidden>
      <path d="M11 35 7 47M29 35l4 12" stroke="#b8c0cc" strokeWidth="3" strokeLinecap="round" />
      <rect x="1.5" y="4" width="37" height="31" rx="4" fill="#fff" stroke="#c3cad6" strokeWidth="2" />
      <path d="M8 25c3-9 6-9 7-3s4 5 6-2 4-6 6-1" fill="none" stroke="#006bff" strokeWidth="2.600" strokeLinecap="round" />
      <path d="M9 12h12" stroke="#f2711c" strokeWidth="2.600" strokeLinecap="round" />
    </svg>
  );
}

/**
 * What goes with a lesson: the person's own whiteboard, and the files to take
 * away. A PDF or a picture can be written on right here. A tablet also has the
 * system's share button, which reaches people and note apps alike.
 */
export function LessonFiles({
  title,
  own,
  files,
  board,
  boards,
  onBoard,
}: {
  title: string;
  /** the document being read, when the lesson is one */
  own: { url: string; bytes: number } | null;
  files: LessonFile[];
  /** the lesson's own empty board; none for a document on its own */
  board?: string;
  /** when each board was last written on */
  boards: Record<string, string>;
  onBoard: (key: string) => void;
}) {
  const { tt, lang } = useT();
  const [sharing, setSharing] = useState(false);
  useEffect(() => setSharing(handsOver()), []);
  const since = (key: string) => {
    const at = boards[key];
    if (!at) return null;
    const day = formatDateLocale(at, lang === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short" });
    return tt(`Last written ${day}`, `เขียนล่าสุด ${day}`);
  };

  const all = [...(own ? [{ ...own, name: `${asFileName(title)}.pdf` }] : []), ...files];
  if (!all.length && !board) return null;
  return (
    <section aria-labelledby="lesson-files" className="rounded-xl border border-line bg-white">
      <h2 id="lesson-files" className="px-4 pb-1 pt-4 text-base font-bold text-ink sm:px-5">
        {all.length ? tt("Files and notes", "ไฟล์และโน้ต") : tt("Notes", "โน้ต")}
      </h2>
      <ul className="divide-y divide-line/60">
        {board ? (
          <li className={rowClass}>
            <BoardTile />
            <div className="min-w-0 flex-1 basis-40">
              <p className="text-sm font-bold text-ink">{tt("My whiteboard", "กระดานของฉัน")}</p>
              <p className="mt-0.5 text-xs text-muted">
                {since(board) ?? tt("Draw or type while you learn. It saves itself, and only you see it.", "วาดหรือพิมพ์ระหว่างเรียน บันทึกให้เอง เห็นคนเดียว")}
              </p>
            </div>
            <div className={actionsClass}>
              <Button variant="outline" onClick={() => onBoard(board)}>
                <PencilLine size={16} /> {since(board) ? tt("Open", "เปิดกระดาน") : tt("Start writing", "เริ่มเขียน")}
              </Button>
            </div>
          </li>
        ) : null}
        {all.map((f, i) => {
          const mime = fileType(f.name)?.mime ?? "";
          const key = `file:${f.url}`;
          return (
            <FileRow
              key={f.url}
              file={f}
              sharing={sharing}
              about={since(key) ?? (own && i === 0 ? tt("The document of this lesson", "เอกสารของบทนี้") : null)}
              onWrite={mime === "application/pdf" || mime.startsWith("image/") ? () => onBoard(key) : null}
            />
          );
        })}
      </ul>
    </section>
  );
}

const rowClass = "flex flex-wrap items-center gap-x-3.5 gap-y-2.5 px-4 py-3 sm:px-5";
const actionsClass = "flex shrink-0 gap-2 max-sm:w-full max-sm:[&>.grow-me]:flex-1";

function FileRow({
  file,
  sharing,
  about,
  onWrite,
}: {
  file: LessonFile;
  sharing: boolean;
  about: string | null;
  /** open it on a whiteboard; null for a kind that cannot be shown here */
  onWrite: (() => void) | null;
}) {
  const { tt } = useT();
  const kept = useRef<File | null>(null);
  const [work, setWork] = useState<Work>(null);
  const [done, setDone] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!done) return;
    const id = setTimeout(() => setDone(false), 2600);
    return () => clearTimeout(id);
  }, [done]);

  const get = async (what: "download" | "share") => {
    if (kept.current) return kept.current;
    setWork({ what, percent: 0 });
    try {
      return (kept.current = await read(file, (percent) => setWork({ what, percent })));
    } finally {
      setWork(null);
    }
  };

  async function download() {
    if (work) return;
    setNote(null);
    try {
      save(await get("download"), file.name);
      setDone(true);
    } catch {
      // the store can send it as a download itself, under its own name
      save(`${file.url}?download=1`, file.name);
    }
  }

  async function pass() {
    if (work) return;
    setNote(null);
    try {
      const how = await share(await get("share"));
      if (how === "again") setNote(tt("The file is ready. Press share once more.", "ไฟล์พร้อมแล้ว กดแชร์อีกครั้ง"));
      if (how === "refused") setNote(tt("This device cannot share this kind of file. Download it instead.", "อุปกรณ์นี้แชร์ไฟล์ชนิดนี้ไม่ได้ กดดาวน์โหลดแทน"));
    } catch {
      setNote(tt("Could not get the file. Check the connection and try again.", "โหลดไฟล์ไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง"));
    }
  }

  const busy = (what: "download" | "share") => (work?.what === what ? <Loader2 size={16} className="animate-spin" /> : null);
  return (
    <li className={rowClass}>
      <FileTile name={file.name} />
      <div className="min-w-0 flex-1 basis-40">
        <p className="line-clamp-2 break-words text-sm font-bold text-ink">{file.name}</p>
        <p className="mt-0.5 text-xs text-muted" aria-live="polite">
          {note ? (
            <span className="font-medium text-brand">{note}</span>
          ) : work ? (
            tt(`Getting the file, ${work.percent}%`, `กำลังโหลด ${work.percent}%`)
          ) : (
            [about, file.bytes ? formatBytes(file.bytes) : null].filter(Boolean).join(" · ")
          )}
        </p>
      </div>
      <div className={actionsClass}>
        {onWrite ? (
          <Button variant="outline" className="grow-me" onClick={onWrite} aria-label={tt(`Write on ${file.name}`, `เขียนบน ${file.name}`)}>
            <PencilLine size={16} /> {tt("Write on it", "เขียนบนไฟล์")}
          </Button>
        ) : null}
        <Button variant="outline" className="grow-me" onClick={() => void download()} aria-label={tt(`Download ${file.name}`, `ดาวน์โหลด ${file.name}`)}>
          {busy("download") ?? (done ? <Check size={16} className="text-success" /> : <Download size={16} />)}
          {tt("Download", "ดาวน์โหลด")}
        </Button>
        {sharing ? (
          <Button variant="outline" className="px-3" onClick={() => void pass()} aria-label={tt(`Share ${file.name}`, `แชร์ ${file.name}`)} title={tt("Share", "แชร์")}>
            {busy("share") ?? <Share size={17} />}
          </Button>
        ) : null}
      </div>
    </li>
  );
}
