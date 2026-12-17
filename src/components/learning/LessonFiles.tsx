"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Download, Loader2, NotebookPen } from "lucide-react";
import { Button } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { formatBytes } from "./media-types";
import { fileType, type LessonFile } from "./model";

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

/** A tablet or phone that can hand a file to another app. */
const handsOver = () =>
  typeof navigator.canShare === "function" && navigator.maxTouchPoints > 0 && matchMedia("(pointer: coarse)").matches;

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

function save(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
}

/** A title made safe to be the name of a file on any computer. */
const asFileName = (title: string) =>
  title
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120) || "document";

/**
 * What can be taken away from a lesson. On a computer a file is saved under the
 * name it has here. On a tablet it can also go straight into a note app to be
 * written on: the page hands the file to the system, which lists the apps that
 * can take it, and the person picks the one they use.
 */
export function LessonFiles({
  title,
  own,
  files,
}: {
  title: string;
  /** the document being read, when the lesson is one */
  own: { url: string; bytes: number } | null;
  files: LessonFile[];
}) {
  const { tt } = useT();
  const [sharing, setSharing] = useState(false);
  useEffect(() => setSharing(handsOver()), []);

  const all = [...(own ? [{ ...own, name: `${asFileName(title)}.pdf` }] : []), ...files];
  if (!all.length) return null;
  return (
    <section aria-labelledby="lesson-files" className="rounded-xl border border-line bg-white">
      <header className="px-4 pb-1 pt-4 sm:px-5">
        <h2 id="lesson-files" className="text-base font-bold text-ink">
          {tt("Files for this lesson", "ไฟล์ประกอบบทเรียน")}
        </h2>
        {sharing ? (
          <p className="mt-0.5 text-sm text-muted">
            {tt(
              "To write on a file, press Note app and pick the one you use, such as GoodNotes.",
              "อยากจดบนเอกสาร กด “แอปจดโน้ต” แล้วเลือกแอปที่คุณใช้ เช่น GoodNotes",
            )}
          </p>
        ) : null}
      </header>
      <ul className="divide-y divide-line/60">
        {all.map((f, i) => (
          <FileRow key={f.url} file={f} sharing={sharing} about={own && i === 0 ? tt("The document of this lesson", "เอกสารของบทนี้") : null} />
        ))}
      </ul>
    </section>
  );
}

function FileRow({ file, sharing, about }: { file: LessonFile; sharing: boolean; about: string | null }) {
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
      const href = URL.createObjectURL(await get("download"));
      save(href, file.name);
      setTimeout(() => URL.revokeObjectURL(href), 60_000);
      setDone(true);
    } catch {
      // the store can send it as a download itself, under its own name
      save(`${file.url}?download=1`, file.name);
    }
  }

  async function share() {
    if (work) return;
    setNote(null);
    try {
      const f = await get("share");
      if (!navigator.canShare({ files: [f] })) {
        setNote(tt("This device cannot pass on this kind of file. Download it instead.", "อุปกรณ์นี้ส่งไฟล์ชนิดนี้ต่อไม่ได้ กดดาวน์โหลดแทน"));
        return;
      }
      await navigator.share({ files: [f] });
    } catch (err) {
      const why = err instanceof DOMException ? err.name : "";
      if (why === "AbortError") return; // closed without choosing
      setNote(
        why === "NotAllowedError"
          ? // a long fetch outlives the press that allowed it; the file is here now
            tt("The file is ready. Press once more.", "ไฟล์พร้อมแล้ว กดอีกครั้ง")
          : tt("Could not get the file. Check the connection and try again.", "โหลดไฟล์ไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง"),
      );
    }
  }

  const busy = (what: "download" | "share") => (work?.what === what ? <Loader2 size={16} className="animate-spin" /> : null);
  return (
    <li className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 px-4 py-3 sm:px-5">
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
      <div className="flex shrink-0 gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
        {sharing ? (
          <Button onClick={() => void share()} aria-label={tt(`Open ${file.name} in a note app`, `เปิด ${file.name} ในแอปจดโน้ต`)}>
            {busy("share") ?? <NotebookPen size={16} />} {tt("Note app", "แอปจดโน้ต")}
          </Button>
        ) : null}
        <Button variant="outline" onClick={() => void download()} aria-label={tt(`Download ${file.name}`, `ดาวน์โหลด ${file.name}`)}>
          {busy("download") ?? (done ? <Check size={16} className="text-success" /> : <Download size={16} />)}
          {tt("Download", "ดาวน์โหลด")}
        </Button>
      </div>
    </li>
  );
}
