"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Film, ImageUp, Loader2 } from "lucide-react";
import { Button, Modal, Select } from "@/components/ui";
import { coverStyle } from "@/components/admin/shared";
import { uploadMedia } from "@/components/admin/media-upload";
import { MEDIA_LIMITS, isPicture } from "@/components/learning/model";
import { COVERS } from "@/components/admin/studio/course-draft";
import { ImageFramer } from "@/components/admin/ImageFramer";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** A video of the course a frame can be taken from. */
export type Clip = { url: string; title: string };

const WIDTH = 1280;

/** Draws a picture or a video frame as a 16:9 JPEG, cropped to the middle. */
function toCover(source: CanvasImageSource, w: number, h: number, width = WIDTH) {
  const c = document.createElement("canvas");
  c.width = Math.min(width, Math.round(Math.max(w, (h * 16) / 9)));
  c.height = Math.round((c.width * 9) / 16);
  const scale = Math.max(c.width / w, c.height / h);
  c.getContext("2d")?.drawImage(
    source,
    (c.width - w * scale) / 2,
    (c.height - h * scale) / 2,
    w * scale,
    h * scale,
  );
  return c;
}
const jpeg = (c: HTMLCanvasElement) =>
  new Promise<Blob | null>((done) => c.toBlob(done, "image/jpeg", 0.86));

/**
 * The cover of a course or a journey: a picture of one's own, a frame out of one of its videos
 * (as YouTube Studio offers for a thumbnail), or one of the plain colours.
 */
export function CoverPicker({
  value,
  clips,
  onChange,
  remember,
}: {
  value: string;
  /** left out where there are no clips at all, as on a journey */
  clips?: Clip[];
  onChange: (cover: string) => void;
  /** an uploaded picture, to be cleaned up if the course is never saved with it */
  remember: (url: string) => void;
}) {
  const { tt } = useT();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [framing, setFraming] = useState(false);
  const [over, setOver] = useState(false);
  const [placing, setPlacing] = useState<File | null>(null);
  /** the last picture, still there to go back to after trying a colour */
  const [picture, setPicture] = useState<string | null>(isPicture(value) ? value : null);
  useEffect(() => {
    if (isPicture(value)) setPicture(value);
  }, [value]);

  async function keep(blob: Blob | null) {
    if (!blob) throw new Error("no picture");
    const url = await uploadMedia(blob, "image", "posters", undefined, "course-cover.jpg");
    remember(url);
    onChange(url);
  }

  async function take(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!(MEDIA_LIMITS.image.types as readonly string[]).includes(file.type)) {
      setError(tt("Use a JPG, PNG or WebP picture.", "กรุณาใช้รูป JPG, PNG หรือ WebP"));
      return;
    }
    // placed in a 16:9 frame first (owner, 2026-12-19), then uploaded
    setPlacing(file);
  }

  async function place(picture: Blob) {
    setPlacing(null);
    setBusy(true);
    try {
      await keep(picture);
    } catch {
      setError(tt("That picture did not upload. Please try again.", "อัปโหลดรูปไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"));
    } finally {
      setBusy(false);
    }
  }

  // a seeded course may have a colour that is not one of the five
  const plain = !isPicture(value) && value && !COVERS.includes(value) ? [value, ...COVERS.slice(0, 4)] : COVERS;
  const swatches = picture ? [picture, ...plain] : plain;

  return (
    <div>
      <p className="text-sm font-medium text-ink">{tt("Cover", "ภาพหน้าปก")}</p>
      {placing ? (
        <div className="mt-2 max-w-md">
          <ImageFramer file={placing} aspect={16 / 9} width={WIDTH} onDone={(b) => void place(b)} onCancel={() => setPlacing(null)} />
        </div>
      ) : null}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void take(e.dataTransfer.files?.[0]);
        }}
        className={cn("mt-2 flex flex-wrap gap-2 rounded-lg", over && "outline-2 outline-dashed outline-offset-4 outline-brand")}
      >
        <input
          ref={input}
          type="file"
          accept={MEDIA_LIMITS.image.types.join(",")}
          className="hidden"
          onChange={(e) => {
            void take(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Button variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <ImageUp size={16} />}
          {busy ? tt("Uploading…", "กำลังอัปโหลด…") : tt("Upload a picture", "อัปโหลดรูป")}
        </Button>
        {clips ? (
          <Button variant="secondary" disabled={busy || !clips.length} onClick={() => setFraming(true)}>
            <Film size={16} />
            {tt("Take it from a clip", "เลือกจากในคลิป")}
          </Button>
        ) : null}
      </div>
      <p className="mt-2 text-xs text-muted">
        {!clips || clips.length
          ? tt("After picking a picture, drag it to choose what shows in the 16:9 cover.", "เลือกรูปแล้วลากเพื่อจัดส่วนที่จะแสดงในปกสัดส่วน 16:9")
          : tt("Add a video to this course to take a frame from it.", "เพิ่มวิดีโอในคอร์สนี้ก่อน จึงจะเลือกภาพจากคลิปได้")}
      </p>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-accent">
          {error}
        </p>
      ) : null}

      <div
        role="radiogroup"
        aria-label={tt("Cover", "ภาพหน้าปก")}
        className="mt-3 grid max-w-xl grid-cols-[repeat(auto-fill,minmax(80px,1fr))] gap-2.5"
      >
        {swatches.map((c) => {
          const on = value === c;
          return (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={
                isPicture(c) ? tt("Your picture", "รูปที่เลือกไว้") : tt(`Colour ${plain.indexOf(c) + 1}`, `สีแบบที่ ${plain.indexOf(c) + 1}`)
              }
              onClick={() => onChange(c)}
              style={coverStyle(c)}
              className={cn(
                "grid aspect-video w-full place-items-center rounded-lg text-white ring-offset-2 transition-shadow focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand",
                on ? "ring-2 ring-ink" : "hover:ring-2 hover:ring-line-2",
              )}
            >
              {on ? <Check size={18} strokeWidth={3} className="drop-shadow-md" /> : null}
            </button>
          );
        })}
      </div>

      {framing && clips ? <FramePicker clips={clips} onClose={() => setFraming(false)} onPick={keep} /> : null}
    </div>
  );
}

/* --------------------------------------------------------- frame of a clip */

/** Where in the clip the ready-made suggestions are taken. */
const MARKS = [0.08, 0.3, 0.55, 0.8];

function FramePicker({
  clips,
  onClose,
  onPick,
}: {
  clips: Clip[];
  onClose: () => void;
  onPick: (blob: Blob | null) => Promise<void>;
}) {
  const { t, tt } = useT();
  const [url, setUrl] = useState(clips[0]!.url);
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [length, setLength] = useState(0);
  const [at, setAt] = useState(0);
  const [shots, setShots] = useState<(string | null)[]>(MARKS.map(() => null));

  // the suggestions come from a second copy, so the one on screen stays put
  useEffect(() => {
    let live = true;
    setReady(false);
    setError(null);
    setAt(0);
    setLength(0);
    setShots(MARKS.map(() => null));
    const v = document.createElement("video");
    v.crossOrigin = "anonymous";
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.src = url;
    let i = 0;
    const next = () => {
      if (live && i < MARKS.length) v.currentTime = v.duration * MARKS[i]!;
    };
    v.onloadeddata = next;
    v.onseeked = () => {
      if (!live) return;
      try {
        const shot = toCover(v, v.videoWidth, v.videoHeight, 240).toDataURL("image/jpeg", 0.7);
        const n = i++;
        setShots((s) => s.map((x, j) => (j === n ? shot : x)));
        next();
      } catch {
        // the clip still plays and can be used; only the suggestions are missing
      }
    };
    return () => {
      live = false;
      v.removeAttribute("src");
      v.load();
    };
  }, [url]);

  const seek = (time: number) => {
    setAt(time);
    if (video.current) video.current.currentTime = time;
  };

  async function use() {
    const v = video.current;
    if (!v) return;
    setBusy(true);
    setError(null);
    try {
      await onPick(await jpeg(toCover(v, v.videoWidth, v.videoHeight)));
      onClose();
    } catch {
      setBusy(false);
      setError(tt("That frame could not be saved. Please try again.", "บันทึกภาพนี้ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"));
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={tt("Choose a frame", "เลือกภาพจากคลิป")}
      width="max-w-2xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t("action.cancel")}
          </Button>
          <Button disabled={!ready || busy} onClick={() => void use()}>
            {busy ? tt("Saving…", "กำลังบันทึก…") : tt("Use this frame", "ใช้ภาพนี้")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {clips.length > 1 ? (
          <Select aria-label={tt("Clip", "คลิป")} value={url} disabled={busy} onChange={(e) => setUrl(e.target.value)}>
            {clips.map((c) => (
              <option key={c.url} value={c.url}>
                {c.title}
              </option>
            ))}
          </Select>
        ) : null}
        <div className="relative aspect-video overflow-hidden rounded-xl bg-ink">
          <video
            key={url}
            ref={video}
            src={url}
            crossOrigin="anonymous"
            muted
            playsInline
            preload="auto"
            className="size-full object-cover"
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              setLength(v.duration || 0);
              // the very first frame is often black
              seek((v.duration || 0) * MARKS[0]!);
            }}
            onSeeked={() => setReady(true)}
            onError={() => setError(tt("This clip could not be opened.", "เปิดคลิปนี้ไม่ได้"))}
          />
          {!ready && !error ? (
            <span className="absolute inset-0 grid place-items-center text-white/80">
              <Loader2 size={26} className="animate-spin" />
            </span>
          ) : null}
        </div>
        <input
          type="range"
          min={0}
          max={length || 1}
          step={0.1}
          value={at}
          disabled={!length || busy}
          aria-label={tt("Moment in the clip", "ช่วงเวลาในคลิป")}
          onChange={(e) => seek(Number(e.target.value))}
          className="h-6 w-full accent-brand"
        />
        <div className="grid grid-cols-4 gap-2.5">
          {MARKS.map((m, i) => (
            <button
              key={m}
              type="button"
              disabled={!length || busy}
              aria-label={tt(`Suggested frame ${i + 1}`, `ภาพแนะนำ ${i + 1}`)}
              onClick={() => seek(length * m)}
              className={cn(
                "aspect-video overflow-hidden rounded-lg bg-surface ring-offset-2 transition-shadow focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand",
                length && Math.abs(at - length * m) < 0.15 ? "ring-2 ring-brand" : "hover:ring-2 hover:ring-line-2",
              )}
            >
              {shots[i] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={shots[i]} alt="" className="size-full object-cover" />
              ) : null}
            </button>
          ))}
        </div>
        {error ? (
          <p role="alert" className="text-sm text-accent">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
