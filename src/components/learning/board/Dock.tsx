"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Circle, Lasso, MoveUpRight, Redo2, Slash, Square, Sticker, Type, Undo2 } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { StickerArt } from "./Drawn";
import type { ShapeKind } from "./model";
import { STICKERS } from "./stickers";

export type Tool = "select" | "pen" | "brush" | "mark" | "eraser" | "text" | "shape";

/** Every size of every tool, thin to thick, in units of the page. */
export const SIZES: Record<Exclude<Tool, "select">, readonly [number, number, number, number]> = {
  pen: [3, 5, 9, 16],
  brush: [8, 14, 26, 44],
  mark: [18, 30, 48, 72],
  eraser: [18, 40, 80, 150],
  text: [26, 38, 58, 90],
  shape: [3, 5, 9, 16],
};

export const COLORS = [
  ["#1a2233", "Black", "ดำ"],
  ["#006bff", "Blue", "น้ำเงิน"],
  ["#e0342b", "Red", "แดง"],
  ["#12874a", "Green", "เขียว"],
  ["#f2711c", "Orange", "ส้ม"],
  ["#7a3fb5", "Purple", "ม่วง"],
  ["#ffcc00", "Yellow", "เหลือง"],
  ["#ff6fae", "Pink", "ชมพู"],
] as const;

/** The tools as they were last used; each remembers its own colour and size. */
export type Kit = {
  tool: Tool;
  shape: ShapeKind;
  color: Record<Tool, string>;
  step: Record<Tool, number>;
};
export const FIRST_KIT: Kit = {
  tool: "pen",
  shape: "rect",
  color: { select: "#1a2233", pen: "#1a2233", brush: "#006bff", mark: "#ffcc00", eraser: "#1a2233", text: "#1a2233", shape: "#e0342b" },
  step: { select: 1, pen: 1, brush: 1, mark: 1, eraser: 1, text: 1, shape: 1 },
};

/** What is in the hand right now. */
export type Hold = { tool: Tool; shape: ShapeKind; color: string; size: number };
export const holdOf = (kit: Kit): Hold => ({
  tool: kit.tool,
  shape: kit.shape,
  color: kit.color[kit.tool],
  size: kit.tool === "select" ? 0 : SIZES[kit.tool][kit.step[kit.tool]]!,
});

const SHAPES: { k: ShapeKind; icon: typeof Square; en: string; th: string }[] = [
  { k: "line", icon: Slash, en: "Line", th: "เส้นตรง" },
  { k: "arrow", icon: MoveUpRight, en: "Arrow", th: "ลูกศร" },
  { k: "rect", icon: Square, en: "Rectangle", th: "สี่เหลี่ยม" },
  { k: "oval", icon: Circle, en: "Circle", th: "วงกลม" },
];

/* ------------------------------------------------------ the tools, drawn */

function Barrel({ kind, color }: { kind: "pen" | "brush" | "mark" | "eraser"; color: string }) {
  return (
    <svg viewBox="0 0 30 76" className="h-[76px] w-[30px]" aria-hidden>
      {kind === "pen" ? (
        <>
          <path d="M15 2 L18.4 13 H11.6Z" fill={color} />
          <path d="M11.6 13 H18.4 L22 27 H8Z" fill="#dfe4ec" />
          <path d="M11.6 13 H15 V27 H8Z" fill="#fff" />
          <rect x="8" y="27" width="14" height="49" fill="#2b3446" />
          <rect x="8" y="27" width="4.5" height="49" fill="#4a566d" />
          <rect x="8" y="33" width="14" height="4" fill={color} />
        </>
      ) : kind === "brush" ? (
        <>
          <path d="M15 1C18 8 20.500 12 20 19 C19.600 23 18 25 15 25 S10.400 23 10 19 C9.500 12 13.500 9 15 1Z" fill={color} />
          <path d="M15 1C13.500 9 9.500 12 10 19c.2 2 .8 3.600 1.800 4.600C11.500 16 14 10 15 1Z" fill="#fff" opacity=".35" />
          <path d="M10 24h10l1.500 12h-13Z" fill="#c9a227" />
          <path d="M10 24h3.500l-.8 12H8.500Z" fill="#f0d067" />
          <path d="M8.500 36h13L20 76H10Z" fill="#8a4b23" />
          <path d="M8.500 36h4L13 76H10Z" fill="#b06a38" />
        </>
      ) : kind === "mark" ? (
        <>
          <path d="M10.500 9 19.500 4 V17 H10.500Z" fill={color} />
          <path d="M8.500 17h13l3 9h-19Z" fill="#dfe4ec" />
          <path d="M8.500 17H13l-1 9H5.500Z" fill="#fff" />
          <rect x="5.500" y="26" width="19" height="50" fill={color} />
          <rect x="5.500" y="26" width="6" height="50" fill="#fff" opacity=".38" />
          <rect x="18.500" y="26" width="6" height="50" fill="#000" opacity=".08" />
        </>
      ) : (
        <>
          <path d="M6 14a9 9 0 0 1 18 0v14H6Z" fill="#f58aa6" />
          <path d="M6 14a9 9 0 0 1 7-8.800V28H6Z" fill="#ffc0cf" />
          <rect x="5" y="27" width="20" height="49" fill="#f4f6fa" />
          <rect x="5" y="27" width="6" height="49" fill="#fff" />
          <rect x="5" y="33" width="20" height="9" fill="#006bff" />
        </>
      )}
    </svg>
  );
}

const flat =
  "grid size-9 shrink-0 place-items-center rounded-lg text-ink transition-colors hover:bg-surface disabled:pointer-events-none disabled:opacity-30 pointer-coarse:size-11 @max-[640px]:w-auto @max-[640px]:min-w-0 @max-[640px]:flex-1 @max-[640px]:pointer-coarse:w-auto";

/**
 * The tray under the paper: the tools stand in it like pens in a cup, and the
 * one in the hand stands out of it wearing its colour. Sizes and colours are
 * always in the same place; where a tool has no use for them they go pale
 * instead of making everything move.
 */
export function Dock({
  kit,
  onTool,
  onShape,
  onSticker,
  onColor,
  onStep,
  styling,
  undo,
  redo,
}: {
  kit: Kit;
  onTool: (t: Tool) => void;
  onShape: (s: ShapeKind) => void;
  onSticker: (id: string) => void;
  onColor: (c: string) => void;
  onStep: (n: number) => void;
  /** something is selected, so colour and size have something to change */
  styling: boolean;
  undo: (() => void) | null;
  redo: (() => void) | null;
}) {
  const { tt } = useT();
  const [tray, setTray] = useState<"shapes" | "stickers" | null>(null);
  const shapes = tray === "shapes";
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!tray) return;
    const away = (e: Event) => !menu.current?.contains(e.target as Node) && setTray(null);
    addEventListener("pointerdown", away, true);
    return () => removeEventListener("pointerdown", away, true);
  }, [tray]);

  const color = kit.color[kit.tool];
  const sizes = kit.tool !== "select" || styling;
  const colors = (kit.tool !== "select" && kit.tool !== "eraser") || styling;
  const shape = SHAPES.find((s) => s.k === kit.shape)!;
  const custom = !COLORS.some(([c]) => c === color);

  const standing = (k: "pen" | "brush" | "mark" | "eraser", name: string, hint: string): ReactNode => {
    const on = kit.tool === k;
    return (
      <button
        key={k}
        type="button"
        aria-pressed={on}
        aria-label={name}
        title={`${name} (${hint})`}
        onClick={() => onTool(k)}
        className="group relative h-[58px] w-9 shrink-0 overflow-hidden pointer-coarse:w-11 @max-[640px]:w-auto @max-[640px]:min-w-0 @max-[640px]:flex-1 @max-[640px]:pointer-coarse:w-auto"
      >
        <span
          className={cn(
            "absolute inset-x-0 top-0 flex justify-center transition-transform duration-[420ms] ease-[cubic-bezier(.3,1.5,.5,1)]",
            on ? "translate-y-[3px]" : "translate-y-[22px] group-hover:translate-y-[17px]",
          )}
        >
          <Barrel kind={k} color={kit.color[k]} />
        </span>
      </button>
    );
  };

  return (
    <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-center gap-x-5 border-t border-line bg-white px-3 @max-[640px]:px-1.5">
      {/* ------------------------------------------------------- the tools */}
      <div className="flex items-center gap-0.5 @max-[640px]:w-full @max-[640px]:gap-0">
        <button type="button" className={flat} disabled={!undo} onClick={() => undo?.()} aria-label={tt("Undo", "เลิกทำ")} title={`${tt("Undo", "เลิกทำ")} (Ctrl+Z)`}>
          <Undo2 size={18} />
        </button>
        <button type="button" className={flat} disabled={!redo} onClick={() => redo?.()} aria-label={tt("Redo", "ทำอีกครั้ง")} title={`${tt("Redo", "ทำอีกครั้ง")} (Ctrl+Y)`}>
          <Redo2 size={18} />
        </button>
        <span className="mx-1 h-7 w-px bg-line" aria-hidden />
        <button
          type="button"
          aria-pressed={kit.tool === "select"}
          className={cn(flat, kit.tool === "select" && "bg-ink text-white hover:bg-ink")}
          onClick={() => onTool("select")}
          aria-label={tt("Select and move", "เลือกและย้าย")}
          title={`${tt("Select and move", "เลือกและย้าย")} (V)`}
        >
          <Lasso size={18} />
        </button>
        <span className="flex px-1 @max-[640px]:min-w-0 @max-[640px]:flex-[4] @max-[640px]:px-0">
          {standing("pen", tt("Pen", "ปากกา"), "P")}
          {standing("brush", tt("Brush", "พู่กัน"), "B")}
          {standing("mark", tt("Highlighter", "ไฮไลต์"), "H")}
          {standing("eraser", tt("Eraser", "ยางลบ"), "E")}
        </span>
        <button
          type="button"
          aria-pressed={kit.tool === "text"}
          className={cn(flat, kit.tool === "text" && "bg-ink text-white hover:bg-ink")}
          onClick={() => onTool("text")}
          aria-label={tt("Type text", "พิมพ์ข้อความ")}
          title={`${tt("Type text", "พิมพ์ข้อความ")} (T)`}
        >
          <Type size={18} />
        </button>
        <div ref={menu} className="relative flex @max-[640px]:min-w-0 @max-[640px]:flex-[2]">
          <button
            type="button"
            aria-pressed={kit.tool === "shape"}
            aria-expanded={shapes}
            className={cn(flat, kit.tool === "shape" && "bg-ink text-white hover:bg-ink")}
            onClick={() => {
              onTool("shape");
              setTray(shapes ? null : "shapes");
            }}
            aria-label={tt(`Shapes: ${shape.en}`, `รูปทรง: ${shape.th}`)}
            title={`${tt("Shapes", "รูปทรง")} (S)`}
          >
            <shape.icon size={18} />
          </button>
          {shapes ? (
            <div className="animate-board-in absolute bottom-[calc(100%+10px)] left-1/2 flex -translate-x-1/2 gap-0.5 rounded-xl border border-line bg-white p-1 shadow-[0_8px_24px_rgba(16,24,40,.16)]">
              {SHAPES.map((s) => (
                <button
                  key={s.k}
                  type="button"
                  aria-label={tt(s.en, s.th)}
                  title={tt(s.en, s.th)}
                  aria-pressed={kit.shape === s.k}
                  className={cn(flat, kit.shape === s.k && "bg-surface text-brand")}
                  onClick={() => {
                    onShape(s.k);
                    setTray(null);
                  }}
                >
                  <s.icon size={18} />
                </button>
              ))}
            </div>
          ) : null}
          <button
            type="button"
            aria-expanded={tray === "stickers"}
            className={cn(flat, tray === "stickers" && "bg-surface")}
            onClick={() => setTray(tray === "stickers" ? null : "stickers")}
            aria-label={tt("Stickers", "สติกเกอร์")}
            title={tt("Stickers", "สติกเกอร์")}
          >
            <Sticker size={18} />
          </button>
          {tray === "stickers" ? (
            <div className="animate-board-in absolute bottom-[calc(100%+10px)] right-0 grid w-[236px] grid-cols-4 gap-1 rounded-xl border border-line bg-white p-2 shadow-[0_8px_24px_rgba(16,24,40,.16)]">
              {STICKERS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={tt(s.en, s.th)}
                  title={tt(s.en, s.th)}
                  onClick={() => {
                    onSticker(s.id);
                    setTray(null);
                  }}
                  className="grid aspect-square place-items-center rounded-lg bg-surface/70 transition-transform duration-200 hover:scale-110 active:scale-95"
                >
                  <svg viewBox="-6 -6 112 112" className="size-10" aria-hidden>
                    <StickerArt id={s.id} />
                  </svg>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {/* ------------------------------------------------- size and colour */}
      <div className="flex items-center gap-3 py-1.5 @max-[640px]:w-full @max-[640px]:gap-1">
        <div
          role="group"
          aria-label={tt("Size", "ขนาด")}
          inert={!sizes}
          className={cn("flex items-center transition-opacity duration-200 @max-[640px]:min-w-0 @max-[640px]:flex-[4]", !sizes && "opacity-25")}
        >
          {[5, 9, 13, 19].map((d, n) => (
            <button
              key={d}
              type="button"
              aria-pressed={kit.step[kit.tool] === n}
              aria-label={tt(`Size ${n + 1} of 4`, `ขนาด ${n + 1} จาก 4`)}
              onClick={() => onStep(n)}
              className={cn(
                "grid size-8 place-items-center rounded-lg transition-colors hover:bg-surface pointer-coarse:size-10 @max-[640px]:w-auto @max-[640px]:min-w-0 @max-[640px]:flex-1 @max-[640px]:pointer-coarse:w-auto",
                kit.tool !== "select" && kit.step[kit.tool] === n && "bg-surface ring-1 ring-line",
              )}
            >
              <span className="rounded-full transition-colors" style={{ width: d, height: d, background: colors ? color : "#8a94a6" }} />
            </button>
          ))}
        </div>
        <span className="h-6 w-px bg-line" aria-hidden />
        <div
          role="group"
          aria-label={tt("Colour", "สี")}
          inert={!colors}
          className={cn("flex items-center transition-opacity duration-200 @max-[640px]:min-w-0 @max-[640px]:flex-[10]", !colors && "opacity-25")}
        >
          {COLORS.map(([c, en, th]) => (
            <button
              key={c}
              type="button"
              aria-label={tt(en, th)}
              title={tt(en, th)}
              aria-pressed={color === c}
              onClick={() => onColor(c)}
              className="grid size-[30px] place-items-center pointer-coarse:h-11 pointer-coarse:w-9 @max-[640px]:w-auto @max-[640px]:min-w-0 @max-[640px]:flex-1 @max-[640px]:pointer-coarse:w-auto"
            >
              <span
                className={cn(
                  "size-[22px] rounded-full ring-offset-2 ring-offset-white transition-[transform,box-shadow] duration-200",
                  color === c && kit.tool !== "select" ? "scale-90 ring-2 ring-ink" : "hover:scale-110",
                )}
                style={{ background: c }}
              />
            </button>
          ))}
          <label
            className="relative grid size-[30px] cursor-pointer place-items-center pointer-coarse:h-11 pointer-coarse:w-9 @max-[640px]:w-auto @max-[640px]:min-w-0 @max-[640px]:flex-1 @max-[640px]:pointer-coarse:w-auto"
            title={tt("Any colour", "เลือกสีเอง")}
          >
            <span
              className={cn(
                "size-[22px] rounded-full ring-offset-2 ring-offset-white",
                custom && kit.tool !== "select" && "scale-90 ring-2 ring-ink",
              )}
              style={{ background: custom ? color : "conic-gradient(#f43,#fc0,#3c6,#09f,#73d,#f6a,#f43)" }}
            />
            <input
              type="color"
              value={color}
              onChange={(e) => onColor(e.target.value)}
              aria-label={tt("Any colour", "เลือกสีเอง")}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
