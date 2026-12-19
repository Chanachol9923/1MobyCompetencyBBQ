"use client";

import { useEffect, useRef, useState } from "react";
import { Move } from "lucide-react";
import { Button } from "@/components/ui";
import { useT } from "@/lib/i18n";

/**
 * Place a picture before it is uploaded (owner, 2026-12-19: "simple"): it
 * fills a frame of the shape it will be shown in, is dragged to move and
 * zoomed with a slider, and what is in the frame is what gets uploaded.
 * It stands in place of the preview, so it never opens a dialog on a dialog.
 */
export function ImageFramer({
  file,
  aspect,
  width,
  onDone,
  onCancel,
}: {
  file: File;
  /** width over height of the frame, as the picture is shown */
  aspect: number;
  /** width in pixels of the picture uploaded */
  width: number;
  onDone: (picture: Blob) => void;
  onCancel: () => void;
}) {
  const { tt } = useT();
  const frame = useRef<HTMLDivElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [fw, setFw] = useState(0);
  const [zoom, setZoom] = useState(1);
  // the point of the picture at the middle of the frame, 0..1 each way
  const [mid, setMid] = useState({ x: 0.5, y: 0.5 });
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const el = new Image();
    el.onload = () => setImg(el);
    el.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFw(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** where the picture sits in a frame `w` wide: its size and top-left corner */
  const place = (w: number) => {
    if (!img) return null;
    const h = w / aspect;
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight) * zoom;
    const dw = img.naturalWidth * s;
    const dh = img.naturalHeight * s;
    const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    const x = clamp(w / 2 - mid.x * dw, w - dw, 0);
    const y = clamp(h / 2 - mid.y * dh, h - dh, 0);
    return { x, y, dw, dh, h };
  };

  // keep the middle inside the picture when zooming out
  useEffect(() => {
    const p = place(fw || 1);
    if (!p) return;
    const x = (fw / 2 - p.x) / p.dw;
    const y = (p.h / 2 - p.y) / p.dh;
    if (Math.abs(x - mid.x) > 1e-4 || Math.abs(y - mid.y) > 1e-4) setMid({ x, y });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, img, fw]);

  function finish() {
    const p = place(width);
    if (!img || !p) return;
    const c = document.createElement("canvas");
    c.width = width;
    c.height = Math.round(p.h);
    c.getContext("2d")!.drawImage(img, p.x, p.y, p.dw, p.dh);
    c.toBlob((b) => b && onDone(b), "image/jpeg", 0.86);
  }

  const p = fw ? place(fw) : null;
  return (
    <div>
      <div
        ref={frame}
        className="relative w-full cursor-grab touch-none select-none overflow-hidden rounded-xl bg-surface active:cursor-grabbing"
        style={{ aspectRatio: String(aspect) }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !p) return;
          drag.current = { x: e.clientX, y: e.clientY };
          // the middle may go only as far as keeps the frame full
          const hx = fw / 2 / p.dw;
          const hy = p.h / 2 / p.dh;
          setMid((m) => ({
            x: Math.min(1 - hx, Math.max(hx, m.x - (e.clientX - d.x) / p.dw)),
            y: Math.min(1 - hy, Math.max(hy, m.y - (e.clientY - d.y) / p.dh)),
          }));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        {img && p ? (
          <img
            src={img.src}
            alt=""
            draggable={false}
            className="pointer-events-none absolute left-0 top-0 max-w-none origin-top-left"
            style={{ width: p.dw, height: p.dh, transform: `translate(${p.x}px, ${p.y}px)` }}
          />
        ) : null}
        <span className="pointer-events-none absolute left-2 top-2 flex items-center gap-1 rounded-full bg-ink/70 px-2 py-0.5 text-[11px] font-bold text-white">
          <Move size={12} />
          {tt("Drag to move", "ลากเพื่อเลื่อน")}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <label className="flex min-w-40 flex-1 items-center gap-2 text-xs font-bold text-muted">
          {tt("Zoom", "ซูม")}
          <input
            type="range"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="flex-1 accent-[var(--color-brand)]"
          />
        </label>
        <Button size="sm" variant="outline" onClick={onCancel}>
          {tt("Cancel", "ยกเลิก")}
        </Button>
        <Button size="sm" onClick={finish} disabled={!img}>
          {tt("Use this picture", "ใช้รูปนี้")}
        </Button>
      </div>
    </div>
  );
}
