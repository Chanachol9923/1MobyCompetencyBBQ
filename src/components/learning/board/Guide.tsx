"use client";

import { useEffect, useRef, useState } from "react";
import { Keyboard } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Tip = [keys: string[], says: string];

/**
 * A small keyboard in the corner of the paper. Pointing at it, or pressing it,
 * lists what the hands can do; a tablet is told of fingers, not of keys.
 */
export function Guide({ doc }: { doc?: boolean }) {
  const { tt } = useT();
  const [open, setOpen] = useState(false);
  const [touch, setTouch] = useState(false);
  const me = useRef<HTMLDivElement>(null);
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    setTouch(matchMedia("(pointer: coarse)").matches);
    return () => clearTimeout(wait.current);
  }, []);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => !me.current?.contains(e.target as Node) && setOpen(false);
    addEventListener("pointerdown", away, true);
    return () => removeEventListener("pointerdown", away, true);
  }, [open]);
  const soon = (to: boolean, ms: number) => {
    clearTimeout(wait.current);
    wait.current = setTimeout(() => setOpen(to), ms);
  };

  const undo: Tip[] = [
    [["Ctrl", "Z"], tt("Undo", "เลิกทำ")],
    [["Ctrl", "Y"], tt("Redo", "ทำอีกครั้ง")],
  ];
  const tips: Tip[] = doc
    ? [
        ...undo,
        [["Ctrl", "B"], tt("Bold", "ตัวหนา")],
        [["Ctrl", "I"], tt("Italic", "ตัวเอียง")],
        [["Ctrl", "U"], tt("Underline", "ขีดเส้นใต้")],
        [["-", "Space"], tt("Start a list", "เริ่มรายการ")],
        [["#", "Space"], tt("Start a heading", "เริ่มหัวข้อ")],
      ]
    : touch
      ? [
          [[tt("2 fingers", "2 นิ้ว")], tt("Move and zoom", "เลื่อนและซูม")],
          [[tt("2 fingers, tap twice", "2 นิ้ว แตะสองที")], tt("Undo", "เลิกทำ")],
          [[tt("3 fingers, tap twice", "3 นิ้ว แตะสองที")], tt("Redo", "ทำอีกครั้ง")],
          [[tt("Hold at the end of a line", "ค้างไว้ตอนจบเส้น")], tt("Neat shape", "เส้นจะเรียบเป็นรูปทรง")],
          [[tt("Pen", "ปากกา")], tt("Fingers then only move the paper", "พอใช้ปากกาแล้ว นิ้วจะใช้เลื่อนกระดาษอย่างเดียว")],
        ]
      : [
          ...undo,
          [["Ctrl", tt("Scroll", "ลูกกลิ้ง")], tt("Zoom in and out", "ซูมเข้าออก")],
          [[tt("Scroll", "ลูกกลิ้ง")], tt("Move through the pages", "เลื่อนหน้า")],
          [["Space", tt("Drag", "ลาก")], tt("Move the paper", "จับกระดาษเลื่อน")],
          [["Ctrl", "0"], tt("Fit the width", "พอดีความกว้าง")],
          [["P"], tt("Pen", "ปากกา")],
          [["H"], tt("Highlighter", "ไฮไลต์")],
          [["E"], tt("Eraser", "ยางลบ")],
          [["T"], tt("Text", "ข้อความ")],
          [["V"], tt("Select and move", "เลือกและย้าย")],
          [["Delete"], tt("Remove what is selected", "ลบที่เลือก")],
          [[tt("Hold at the end of a line", "ค้างไว้ตอนจบเส้น")], tt("Neat shape", "เส้นจะเรียบเป็นรูปทรง")],
        ];
  return (
    <div
      ref={me}
      className="absolute right-3 top-3 z-20"
      onPointerEnter={(e) => e.pointerType === "mouse" && soon(true, 120)}
      onPointerLeave={(e) => e.pointerType === "mouse" && soon(false, 200)}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        e.stopPropagation();
        setOpen(false);
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-label={tt("Controls", "วิธีใช้")}
        onClick={() => {
          clearTimeout(wait.current);
          setOpen((o) => (touch ? !o : true));
        }}
        className={cn(
          "grid size-7 place-items-center rounded-full bg-white/90 text-muted shadow-[0_0_0_1px_rgba(16,24,40,.10),0_2px_8px_rgba(16,24,40,.12)] transition-colors hover:text-ink pointer-coarse:size-10",
          open && "text-ink",
        )}
      >
        <Keyboard size={15} />
      </button>
      {open ? (
        <div className="absolute right-0 top-full w-max max-w-[min(320px,calc(100cqw-24px))] pt-1.5">
          <ul className="animate-board-in max-h-[min(400px,52dvh)] space-y-2 overflow-y-auto overscroll-contain rounded-xl border border-line bg-white p-4 text-[13px] leading-snug text-ink shadow-[0_10px_30px_rgba(16,24,40,.18)]">
            {tips.map(([keys, says]) => (
              <li key={keys.join() + says} className="flex items-baseline gap-2.5">
                <span aria-hidden className="size-1.5 shrink-0 -translate-y-px rounded-full bg-brand" />
                <span className="flex shrink-0 items-baseline gap-1">
                  {keys.map((k, i) => (
                    <span key={k} className="flex items-baseline gap-1">
                      {i ? <span className="text-muted">+</span> : null}
                      <kbd className="whitespace-nowrap rounded-[5px] border border-line bg-surface px-1.5 py-px font-sans text-xs font-medium">{k}</kbd>
                    </span>
                  ))}
                </span>
                <span className="text-muted">{says}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
