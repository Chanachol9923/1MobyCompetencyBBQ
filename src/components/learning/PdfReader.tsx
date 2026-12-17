"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, Download, Maximize2, Minimize2, Minus, Plus, Sparkles, X } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { AskSelection } from "./AskSelection";
import type { PlaceRequest } from "./lesson-place";
import { findQuote } from "./quote-match";

type PdfJs = typeof import("pdfjs-dist");
type PdfDoc = import("pdfjs-dist").PDFDocumentProxy;

/** pdf.js is large: load it once, and only when somebody opens a PDF. */
let pdfjsPromise: Promise<PdfJs> | null = null;
export function loadPdfjs() {
  pdfjsPromise ??= import("pdfjs-dist/legacy/build/pdf.mjs").then((mod) => {
    const pdfjs = mod as unknown as PdfJs;
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();
    return pdfjs;
  });
  return pdfjsPromise;
}

/** Read how many pages a PDF has — the admin upload form uses this. */
export async function countPdfPages(file: File): Promise<number> {
  const pdfjs = await loadPdfjs();
  const loading = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    return (await loading.promise).numPages;
  } finally {
    void loading.destroy();
  }
}

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5] as const;
/** Space around and between the pages. */
const GAP = 16;

type Size = { w: number; h: number };
/** A highlighted line, in shares of the page. */
type Box = { x: number; y: number; w: number; h: number };

/**
 * An in-app PDF reader. The pages follow each other in one long scroll, fitted
 * to the width of the reader; only those near the screen are drawn, so a long
 * document opens as fast as a short one. Words can be selected.
 *
 * `place` takes it to a page and draws a highlighter over the quoted line. A
 * page that is only a picture has no words to highlight: there the page is
 * framed and the line is written out over it.
 *
 * It reports every page it stands on through `onPage`, with whether the reader
 * got there by themselves; what that means (save the page, finish the chapter
 * at the last one) is the caller's business.
 */
export function PdfReader({
  url,
  initialPage = 1,
  place,
  onPage,
  onPageCount,
  onAsk,
  title,
  className,
}: {
  url: string;
  initialPage?: number;
  place?: PlaceRequest | null;
  onPage?: (page: number, pages: number, byHand: boolean) => void;
  onPageCount?: (pages: number) => void;
  /** ask the assistant about the words selected */
  onAsk?: (text: string) => void;
  title?: string;
  className?: string;
}) {
  const { tt } = useT();
  const shell = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [pdfjs, setPdfjs] = useState<PdfJs | null>(null);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [sizes, setSizes] = useState<Size[]>([]);
  const [page, setPage] = useState(Math.max(1, initialPage));
  const [zoom, setZoom] = useState<(typeof ZOOMS)[number]>(1);
  const [width, setWidth] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [full, setFull] = useState(false);
  const [pageDraft, setPageDraft] = useState(String(page));
  /** the line to highlight, until it is dismissed */
  const [mark, setMark] = useState<{ page: number; quote: string; n: number } | null>(null);
  /** what came of looking for it on the page */
  const [found, setFound] = useState<"yes" | "no" | null>(null);
  const pages = sizes.length;

  // callbacks change identity on every parent render; the latest one is enough
  const report = useRef(onPage);
  report.current = onPage;
  const reportCount = useRef(onPageCount);
  reportCount.current = onPageCount;
  /** whether the reader has moved by themselves since they were last taken somewhere */
  const byHand = useRef(true);

  /* ------------------------------------------------------------- load */
  useEffect(() => {
    let cancelled = false;
    let loading: ReturnType<PdfJs["getDocument"]> | null = null;
    setState("loading");
    loadPdfjs()
      .then(async (lib) => {
        loading = lib.getDocument({ url });
        const d = await loading.promise;
        const v = (await d.getPage(1)).getViewport({ scale: 1 });
        if (cancelled) return;
        setPdfjs(lib);
        setDoc(d);
        // every page is taken to be like the first until it has been opened
        setSizes(Array.from({ length: d.numPages }, () => ({ w: v.width, h: v.height })));
        setPage((p) => Math.min(Math.max(1, p), d.numPages));
        setState("ready");
        reportCount.current?.(d.numPages);
      })
      .catch(() => {
        if (!cancelled) setState("error");
      });
    return () => {
      cancelled = true;
      void (loading as { destroy(): Promise<void> } | null)?.destroy();
    };
  }, [url]);

  /* ----------------------------------------------------- fit to width */
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // on a wide screen a tall page at full width is too big to read comfortably
  const scaleOf = useCallback(
    (s: Size) => Math.min((width - GAP * 2) / s.w, s.h > s.w ? (full ? 1.9 : 1.6) : 4) * zoom,
    [width, zoom, full],
  );

  /* ------------------------------------------------- where the page is */
  const frameOf = useCallback((n: number) => stage.current?.querySelector<HTMLElement>(`[data-page="${n}"]`) ?? null, []);

  /** the page in the middle of the view and how far into it, to hold on to when sizes change */
  const anchor = useRef<{ page: number; share: number }>({ page: Math.max(1, initialPage), share: 0 });
  const moving = useRef(false);

  const read = useCallback(() => {
    const el = stage.current;
    if (!el || !pages || moving.current) return;
    const line = el.scrollTop + el.clientHeight * 0.4;
    let n = 1;
    el.querySelectorAll<HTMLElement>("[data-page]").forEach((p) => {
      if (p.offsetTop <= line) n = Number(p.dataset.page);
    });
    const here = frameOf(n);
    if (here) anchor.current = { page: n, share: (el.scrollTop - here.offsetTop) / Math.max(1, here.offsetHeight) };
    // short last pages never reach the middle: the end of the scroll counts
    setPage(el.scrollTop + el.clientHeight >= el.scrollHeight - 4 ? pages : n);
  }, [pages, frameOf]);

  // the zoom, the window or a page's real size changed: stay at the same spot
  const opened = useRef(false);
  useLayoutEffect(() => {
    const el = stage.current;
    const p = frameOf(anchor.current.page);
    if (!el || !p || !width || !pages) return;
    if (!opened.current) {
      opened.current = true;
      el.scrollTop = anchor.current.page > 1 ? p.offsetTop - GAP : 0;
      return;
    }
    moving.current = true;
    el.scrollTop = p.offsetTop + anchor.current.share * p.offsetHeight;
    moving.current = false;
  }, [width, zoom, full, sizes, pages, frameOf]);

  const go = useCallback(
    (to: number) => {
      const el = stage.current;
      const n = Math.min(pages, Math.max(1, to));
      const p = frameOf(n);
      if (!el || !p) return;
      const top = n === 1 ? 0 : p.offsetTop - GAP;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // far away it jumps: gliding past forty pages shows nothing
      const close = Math.abs(top - el.scrollTop) < el.clientHeight * 2.5;
      el.scrollTo({ top, behavior: close && !still ? "smooth" : "auto" });
    },
    [pages, frameOf],
  );

  useEffect(() => {
    setPageDraft(String(page));
    if (pages) report.current?.(page, pages, byHand.current);
  }, [page, pages]);

  /* ------------------------------------------------- taken to a place */
  const ready = state === "ready" && width > 0;
  useEffect(() => {
    if (!place || !ready || !place.page) return;
    byHand.current = false;
    setFound(null);
    setMark(place.quote ? { page: place.page, quote: place.quote, n: place.n } : null);
    go(place.page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place?.n, ready]);

  /** The line has been looked for: bring it to the upper part of the view. */
  const onFound = useCallback(
    (n: number, boxes: Box[] | null) => {
      setFound(boxes ? "yes" : "no");
      const el = stage.current;
      const p = frameOf(n);
      if (!el || !p || !boxes) return;
      const y = p.offsetTop + boxes[0]!.y * p.offsetHeight;
      el.scrollTo({ top: Math.max(0, y - el.clientHeight * 0.3), behavior: "smooth" });
    },
    [frameOf],
  );

  const onSize = useCallback((n: number, size: Size) => {
    setSizes((all) => {
      const cur = all[n - 1];
      if (!cur || (Math.abs(cur.w - size.w) < 1 && Math.abs(cur.h - size.h) < 1)) return all;
      return all.map((s, i) => (i === n - 1 ? size : s));
    });
  }, []);

  /* ------------------------------------------------------- keys, screen */
  const turn = (to: number) => {
    byHand.current = true;
    go(to);
  };

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === shell.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void shell.current?.requestFullscreen?.().catch(() => {});
  };

  const submitPage = () => {
    const n = Number.parseInt(pageDraft, 10);
    if (Number.isFinite(n)) turn(n);
    else setPageDraft(String(page));
  };
  const zoomIndex = ZOOMS.indexOf(zoom);

  return (
    <div
      ref={shell}
      className={cn(
        "flex h-[min(calc(100dvh-224px),920px)] min-h-[420px] flex-col overflow-hidden rounded-xl border border-line bg-[#e9ebef]",
        className,
        full && "h-full max-h-none rounded-none border-0",
      )}
    >
      {/* toolbar */}
      <div className="relative flex shrink-0 items-center gap-1 border-b border-line bg-white px-2 py-1.5 sm:px-3">
        <ToolButton label={tt("Previous page", "หน้าก่อนหน้า")} onClick={() => turn(page - 1)} disabled={page <= 1 || !ready}>
          <ChevronUp size={17} />
        </ToolButton>
        <ToolButton label={tt("Next page", "หน้าถัดไป")} onClick={() => turn(page + 1)} disabled={page >= pages || !ready}>
          <ChevronDown size={17} />
        </ToolButton>
        <form
          className="ml-1 flex items-center gap-1.5 whitespace-nowrap text-sm tabular-nums"
          onSubmit={(e) => {
            e.preventDefault();
            submitPage();
          }}
        >
          <input
            value={pageDraft}
            onChange={(e) => setPageDraft(e.target.value.replace(/\D/g, "").slice(0, 4))}
            onFocus={(e) => e.target.select()}
            onBlur={() => {
              if (Number(pageDraft) !== page) submitPage();
            }}
            inputMode="numeric"
            aria-label={tt("Page number", "เลขหน้า")}
            className="h-8 w-11 rounded-md border border-line bg-white text-center text-sm font-medium text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 max-lg:h-10"
          />
          <span className="text-muted">/ {pages || "–"}</span>
        </form>
        <p className="mx-2 min-w-0 flex-1 truncate text-center text-sm text-muted max-md:invisible">{title}</p>
        <div className="flex shrink-0 items-center">
          <ToolButton label={tt("Zoom out", "ย่อ")} onClick={() => setZoom(ZOOMS[Math.max(0, zoomIndex - 1)]!)} disabled={zoomIndex <= 0}>
            <Minus size={16} />
          </ToolButton>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="h-8 w-12 rounded-md text-xs font-medium tabular-nums text-muted transition-colors hover:text-ink max-lg:h-10 max-sm:hidden"
            aria-label={tt("Fit to width", "พอดีความกว้าง")}
            title={tt("Fit to width", "พอดีความกว้าง")}
          >
            {Math.round(zoom * 100)}%
          </button>
          <ToolButton
            label={tt("Zoom in", "ขยาย")}
            onClick={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, zoomIndex + 1)]!)}
            disabled={zoomIndex >= ZOOMS.length - 1}
          >
            <Plus size={16} />
          </ToolButton>
          <ToolButton label={full ? tt("Exit full screen", "ออกจากเต็มจอ") : tt("Full screen", "เต็มจอ")} onClick={toggleFull}>
            {full ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </ToolButton>
          <a
            href={`${url}${url.includes("?") ? "&" : "?"}download=1`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={tt("Download PDF", "ดาวน์โหลด PDF")}
            title={tt("Download PDF", "ดาวน์โหลด PDF")}
            className="grid size-8 place-items-center rounded-md text-muted transition-colors hover:bg-surface hover:text-ink max-lg:size-10"
          >
            <Download size={16} />
          </a>
        </div>
        {/* how far through the document */}
        <span
          aria-hidden
          className="absolute inset-x-0 -bottom-px h-0.5 origin-left bg-brand transition-transform duration-300"
          style={{ transform: `scaleX(${pages ? page / pages : 0})` }}
        />
      </div>

      {/* pages */}
      <div className="relative min-h-0 flex-1">
        <div
          ref={stage}
          tabIndex={0}
          aria-label={title ? `${title} (PDF)` : "PDF"}
          onScroll={read}
          onWheel={() => {
            byHand.current = true;
          }}
          onTouchMove={() => {
            byHand.current = true;
          }}
          onPointerDown={(e) => {
            // the scrollbar itself
            if (e.target === e.currentTarget) byHand.current = true;
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              e.preventDefault();
              turn(page + (e.key === "ArrowRight" ? 1 : -1));
            } else if (/^(Arrow|Page|Home|End| )/.test(e.key)) byHand.current = true;
          }}
          className="scroll-thin absolute inset-0 overflow-auto overscroll-contain outline-none [overflow-anchor:none] [scrollbar-gutter:stable] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/50"
        >
          {pdfjs && doc && width ? (
            <div className="relative flex w-fit min-w-full flex-col items-center" style={{ gap: GAP, padding: GAP }}>
              {sizes.map((s, i) => (
                <PdfPage
                  key={i}
                  pdfjs={pdfjs}
                  doc={doc}
                  n={i + 1}
                  width={s.w}
                  height={s.h}
                  scale={scaleOf(s)}
                  root={stage}
                  quote={mark?.page === i + 1 ? mark : null}
                  onSize={onSize}
                  onFound={onFound}
                />
              ))}
            </div>
          ) : null}
        </div>

        {state === "loading" ? (
          <div className="absolute inset-0 grid place-items-center">
            <span className="size-8 animate-spin rounded-full border-2 border-brand/25 border-t-brand" />
          </div>
        ) : null}
        {state === "error" ? (
          <div className="absolute inset-0 grid place-items-center p-6 text-center">
            <div>
              <p className="text-sm font-bold text-ink">
                {tt("This PDF could not be shown here", "ไม่สามารถแสดง PDF นี้ในหน้านี้ได้")}
              </p>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-block text-sm font-medium text-brand hover:underline"
              >
                {tt("Open it in a new tab", "เปิดในแท็บใหม่")}
              </a>
            </div>
          </div>
        ) : null}

        {mark && found ? (
          <QuoteNote
            // a page that is a picture has no words to draw on: say the line instead
            text={found === "no" ? mark.quote : null}
            onClose={() => {
              setMark(null);
              setFound(null);
            }}
          />
        ) : null}
      </div>
      {onAsk ? <AskSelection within={stage} onAsk={onAsk} /> : null}
    </div>
  );
}

/** Says that the assistant pointed here, and takes the highlight away. Stands at the foot of its container. */
export function QuoteNote({ text, onClose }: { text: string | null; onClose: () => void }) {
  const { tt } = useT();
  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex justify-center">
      <div className="animate-enter pointer-events-auto flex max-w-[560px] items-start gap-2 rounded-xl bg-ink/95 py-1.5 pl-3.5 pr-1.5 text-sm text-white shadow-lg">
        <Sparkles size={15} className="mt-1.5 shrink-0 text-amber" />
        <p className="line-clamp-3 min-w-0 py-1">
          {text ? (
            <>
              {tt("On this page", "ข้อความในหน้านี้")}: <span className="text-[#ffe27a]">“{text}”</span>
            </>
          ) : (
            tt("Highlighted: what the AI refers to", "ไฮไลต์ไว้ให้: จุดที่ AI อ้างถึง")
          )}
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label={tt("Remove the highlight", "เอาไฮไลต์ออก")}
          className="grid size-7 shrink-0 place-items-center rounded-lg text-white/70 transition-colors hover:bg-white/15 hover:text-white max-lg:size-10"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- one page */

const PdfPage = memo(function PdfPage({
  pdfjs,
  doc,
  n,
  width,
  height,
  scale,
  root,
  quote,
  onSize,
  onFound,
}: {
  pdfjs: PdfJs;
  doc: PdfDoc;
  n: number;
  width: number;
  height: number;
  scale: number;
  root: React.RefObject<HTMLDivElement | null>;
  quote: { quote: string; n: number } | null;
  onSize: (n: number, size: Size) => void;
  onFound: (n: number, boxes: Box[] | null) => void;
}) {
  const { tt } = useT();
  const frame = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [boxes, setBoxes] = useState<{ n: number; list: Box[] | null } | null>(null);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setNear(e!.isIntersecting), { root: root.current, rootMargin: "120% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [root]);

  useEffect(() => {
    if (!near) {
      // far away: give the memory back
      picture.current?.replaceChildren();
      words.current?.replaceChildren();
      setDrawn(false);
      return;
    }
    let cancelled = false;
    let stop = () => {};
    void (async () => {
      const p = await doc.getPage(n);
      if (cancelled) return;
      const base = p.getViewport({ scale: 1 });
      onSize(n, { w: base.width, h: base.height });
      const viewport = p.getViewport({ scale });
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      // drawn aside and swapped in whole, so a zoom never shows a blank page
      const c = document.createElement("canvas");
      c.width = Math.floor(viewport.width * ratio);
      c.height = Math.floor(viewport.height * ratio);
      c.className = "block size-full";
      const task = p.render({ canvas: c, viewport, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined });
      stop = () => task.cancel();
      await task.promise;
      if (cancelled || !picture.current || !words.current) return;
      picture.current.replaceChildren(c);
      setDrawn(true);
      const layer = document.createElement("div");
      layer.className = "pdf-text";
      layer.style.setProperty("--total-scale-factor", String(scale));
      const text = new pdfjs.TextLayer({ textContentSource: p.streamTextContent(), container: layer, viewport });
      stop = () => text.cancel();
      await text.render();
      if (!cancelled) words.current?.replaceChildren(layer);
    })().catch(() => {
      /* a cancelled render rejects; the next one is already on its way */
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, [near, doc, n, scale, pdfjs, onSize]);

  /* ------------------------------------------------------ the highlight */
  useEffect(() => {
    if (!quote) return setBoxes(null);
    let cancelled = false;
    void linesOf(pdfjs, doc, n, quote.quote)
      .catch(() => null)
      .then((list) => {
        if (cancelled) return;
        setBoxes({ n: quote.n, list });
        onFound(n, list);
      });
    return () => {
      cancelled = true;
    };
  }, [quote, doc, n, pdfjs, onFound]);

  return (
    <div
      ref={frame}
      data-page={n}
      aria-label={tt(`Page ${n}`, `หน้า ${n}`)}
      className={cn(
        "relative shrink-0 bg-white shadow-[0_1px_3px_rgba(16,24,40,.14),0_6px_20px_rgba(16,24,40,.08)]",
        boxes && !boxes.list && "outline-3 outline-offset-2 outline-[#ffd633]",
      )}
      style={{ width: Math.floor(width * scale), height: Math.floor(height * scale) }}
    >
      <div ref={picture} className="absolute inset-0" />
      {!drawn ? (
        <span aria-hidden className="absolute inset-0 grid place-items-center text-sm tabular-nums text-line-2">
          {n}
        </span>
      ) : null}
      {boxes?.list?.map((b, i) => (
        <span
          key={`${boxes.n}-${i}`}
          aria-hidden
          className="marker absolute"
          style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` }}
        />
      ))}
      <div ref={words} className="absolute inset-0" />
    </div>
  );
});

/** Where on the page a quoted line stands: one box for each line of print it covers. */
async function linesOf(pdfjs: PdfJs, doc: PdfDoc, n: number, quote: string): Promise<Box[] | null> {
  const p = await doc.getPage(n);
  const viewport = p.getViewport({ scale: 1 });
  const { items } = await p.getTextContent();
  let text = "";
  const runs: { from: number; to: number; box: Box }[] = [];
  for (const it of items) {
    if (!("str" in it)) continue;
    if (it.str.trim()) {
      const m = pdfjs.Util.transform(viewport.transform, it.transform) as number[];
      const tall = Math.hypot(m[2]!, m[3]!);
      runs.push({
        from: text.length,
        to: text.length + it.str.length,
        box: { x: m[4]!, y: m[5]! - tall * 0.92, w: it.width, h: tall * 1.22 },
      });
    }
    text += it.str + (it.hasEOL ? "\n" : "");
  }
  const at = findQuote(text, quote);
  if (!at) return null;

  const lines: Box[] = [];
  for (const r of runs) {
    const from = Math.max(at[0], r.from);
    const to = Math.min(at[1], r.to);
    if (from >= to) continue;
    const long = r.to - r.from;
    const x = r.box.x + (r.box.w * (from - r.from)) / long;
    const b = { x, y: r.box.y, w: (r.box.w * (to - from)) / long, h: r.box.h };
    const line = lines.at(-1);
    const middle = b.y + b.h / 2;
    // the same line of print, unless a column's width lies between
    if (line && middle > line.y && middle < line.y + line.h && b.x - (line.x + line.w) < b.h * 3) {
      const right = Math.max(line.x + line.w, b.x + b.w);
      const bottom = Math.max(line.y + line.h, b.y + b.h);
      line.x = Math.min(line.x, b.x);
      line.y = Math.min(line.y, b.y);
      line.w = right - line.x;
      line.h = bottom - line.y;
    } else lines.push(b);
  }
  if (!lines.length) return null;
  return lines.map((b) => ({
    x: (b.x - 2) / viewport.width,
    y: b.y / viewport.height,
    w: (b.w + 4) / viewport.width,
    h: b.h / viewport.height,
  }));
}

function ToolButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="grid size-8 place-items-center rounded-md text-muted transition-colors hover:bg-surface hover:text-ink active:bg-line/60 disabled:opacity-35 max-lg:size-10"
    >
      {children}
    </button>
  );
}
