"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { EditorContent, useEditor, useEditorState, type Editor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { Bold, Heading1, Heading2, Highlighter, Italic, List, ListOrdered, Pilcrow, Redo2, RotateCcw, Underline, Undo2 } from "lucide-react";
import { Button } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { readDoc, saveDoc } from "@/server/whiteboard";
import { Guide } from "./Guide";
import { hasPictures, packed, readWord, unpacked, writeWord, type Pictures } from "./word";

export type DocSaving = "saved" | "saving" | "offline" | "full";

/** What has not reached the server yet, so closing the tab loses nothing. */
const local = {
  get(key: string): JSONContent | null {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "null") as JSONContent | null;
    } catch {
      return null;
    }
  },
  set(key: string, doc: JSONContent | null) {
    try {
      if (doc) localStorage.setItem(key, JSON.stringify(doc));
      else localStorage.removeItem(key);
    } catch {
      // private mode, or no room left
    }
  },
};

/**
 * A Word file to read and write in, where the notes are. What is written is the
 * person's own copy; the file of the lesson never changes.
 */
export function DocPad({
  boardKey,
  owner,
  onState,
  onSaved,
  writer,
}: {
  /** `doc:` and the address of the file */
  boardKey: string;
  owner: string;
  onState: (state: DocSaving) => void;
  onSaved: (key: string) => void;
  /** gives the header a way to the Word file */
  writer: (make: ((name: string) => Promise<File>) | null) => void;
}) {
  const { tt } = useT();
  const shelf = `1moby-doc:${owner}:${boardKey}`;
  const [phase, setPhase] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const pictures = useRef<Pictures>(new Map());
  /** there is something of their own, so there is something to go back from */
  const [own, setOwn] = useState(false);
  const original = useRef<string | null>(null);
  const waiting = useRef<JSONContent | null>(null);
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const tell = useRef({ onState, onSaved });
  tell.current = { onState, onSaved };

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (busy.current) return;
    busy.current = true;
    while (waiting.current) {
      const doc: JSONContent = waiting.current;
      waiting.current = null;
      const res = await saveDoc({ key: boardKey, doc }).catch(() => ({ ok: false, full: false }));
      if (!res.ok) {
        waiting.current ??= doc;
        busy.current = false;
        tell.current.onState(res.full ? "full" : "offline");
        if (!res.full) timer.current = setTimeout(() => void flush(), 6000);
        return;
      }
      if (!waiting.current) local.set(shelf, null);
      tell.current.onSaved(boardKey);
    }
    busy.current = false;
    tell.current.onState("saved");
  }, [boardKey, shelf]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false } }),
      Highlight,
      Image.configure({ inline: true }),
      TableKit.configure({ table: { resizable: false } }),
    ],
    editorProps: { attributes: { class: "doc-page", "aria-label": tt("Text of the document", "ข้อความในเอกสาร") } },
    onUpdate: ({ editor: e }) => {
      const doc = packed(e.getJSON(), pictures.current);
      waiting.current = doc;
      local.set(shelf, doc);
      setOwn(true);
      tell.current.onState("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 900);
    },
  });

  useEffect(() => {
    if (!editor) return;
    let gone = false;
    setPhase("loading");
    (async () => {
      const unsent = local.get(shelf);
      const mine = unsent ?? ((await readDoc(boardKey)) as JSONContent | null);
      // the file is only needed for its words when nothing was written, or for its pictures
      if (!mine || hasPictures(mine)) {
        const word = await readWord(boardKey.slice(4)).catch((err) => {
          if (!mine) throw err;
          return null;
        });
        if (word) {
          original.current = word.html;
          pictures.current = word.pictures;
        }
      }
      if (gone || editor.isDestroyed) return;
      // what was there when it opened is where undo stops
      editor
        .chain()
        .setMeta("addToHistory", false)
        .setContent(mine ? unpacked(mine, pictures.current) : original.current!, { emitUpdate: false })
        .run();
      setOwn(Boolean(mine));
      setPhase("ready");
      if (unsent) {
        waiting.current = unsent;
        void flush();
      }
    })().catch(() => !gone && setPhase("failed"));
    return () => {
      gone = true;
    };
  }, [editor, boardKey, shelf, attempt, flush]);

  useEffect(() => {
    const hide = () => document.visibilityState === "hidden" && void flush();
    document.addEventListener("visibilitychange", hide);
    const all = pictures;
    return () => {
      document.removeEventListener("visibilitychange", hide);
      void flush();
      for (const at of all.current.values()) URL.revokeObjectURL(at);
    };
  }, [flush]);

  const give = useRef(writer);
  give.current = writer;
  useEffect(() => {
    if (phase !== "ready" || !editor) return;
    give.current((name) => writeWord(editor.getJSON(), name));
    return () => give.current(null);
  }, [phase, editor]);

  /** The words of the file again. It is one step, so it can be undone. */
  const restore = async () => {
    if (!editor) return;
    if (!original.current) {
      const word = await readWord(boardKey.slice(4)).catch(() => null);
      if (!word) return tell.current.onState("offline");
      original.current = word.html;
      pictures.current = word.pictures;
    }
    editor.chain().focus().setContent(original.current, { emitUpdate: true }).run();
  };

  return (
    <>
      <div className="relative min-h-0 flex-1 bg-[#e6eaf1]">
        <div className={cn("absolute inset-0 overflow-y-auto overscroll-contain", phase !== "ready" && "invisible")}>
          <EditorContent editor={editor} className="mx-auto max-w-[820px] p-3 @min-[560px]:p-6" />
        </div>
        {phase === "loading" ? (
          <div className="absolute inset-0 p-3 @min-[560px]:p-6">
            <div className="skeleton mx-auto h-full max-w-[772px] rounded-sm" />
          </div>
        ) : phase === "failed" ? (
          <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 p-6 text-center text-sm">
            {tt("This document could not be opened. You can still download it.", "เปิดเอกสารนี้ไม่ได้ แต่ยังดาวน์โหลดได้")}
            <Button size="sm" variant="outline" onClick={() => setAttempt((a) => a + 1)}>
              {tt("Try again", "ลองอีกครั้ง")}
            </Button>
          </div>
        ) : (
          <Guide doc />
        )}
      </div>
      {editor ? <Bar editor={editor} off={phase !== "ready"} onRestore={own ? () => void restore() : null} /> : null}
    </>
  );
}

function Bar({ editor, off, onRestore }: { editor: Editor; off: boolean; onRestore: (() => void) | null }) {
  const { tt } = useT();
  const on = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h1: e.isActive("heading", { level: 1 }),
      h2: e.isActive("heading", { level: 2 }),
      p: e.isActive("paragraph") && !e.isActive("listItem"),
      b: e.isActive("bold"),
      i: e.isActive("italic"),
      u: e.isActive("underline"),
      mark: e.isActive("highlight"),
      ul: e.isActive("bulletList"),
      ol: e.isActive("orderedList"),
      undo: e.can().undo(),
      redo: e.can().redo(),
    }),
  });
  const go = () => editor.chain().focus();
  const key = (label: string, icon: ReactNode, run: () => void, active?: boolean, can = true) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={off || !can}
      // the words stay selected
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-lg text-ink transition-colors hover:bg-surface disabled:pointer-events-none disabled:opacity-30 pointer-coarse:size-11",
        active && "bg-brand-tint text-brand hover:bg-brand-tint",
      )}
    >
      {icon}
    </button>
  );
  const group = "flex shrink-0 items-center gap-0.5";
  return (
    <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-0.5 border-t border-line bg-white px-2 py-2 pointer-coarse:@max-[560px]:flex-nowrap pointer-coarse:@max-[560px]:justify-start pointer-coarse:@max-[560px]:overflow-x-auto [scrollbar-width:none]">
      <div className={group}>
        {key(`${tt("Undo", "เลิกทำ")} (Ctrl+Z)`, <Undo2 size={17} />, () => go().undo().run(), undefined, on.undo)}
        {key(`${tt("Redo", "ทำอีกครั้ง")} (Ctrl+Y)`, <Redo2 size={17} />, () => go().redo().run(), undefined, on.redo)}
      </div>
      <div className={group}>
        {key(tt("Large heading", "หัวข้อใหญ่"), <Heading1 size={18} />, () => go().toggleHeading({ level: 1 }).run(), on.h1)}
        {key(tt("Heading", "หัวข้อ"), <Heading2 size={18} />, () => go().toggleHeading({ level: 2 }).run(), on.h2)}
        {key(tt("Plain text", "ข้อความธรรมดา"), <Pilcrow size={16} />, () => go().setParagraph().run(), on.p)}
      </div>
      <div className={group}>
        {key(`${tt("Bold", "ตัวหนา")} (Ctrl+B)`, <Bold size={17} />, () => go().toggleBold().run(), on.b)}
        {key(`${tt("Italic", "ตัวเอียง")} (Ctrl+I)`, <Italic size={17} />, () => go().toggleItalic().run(), on.i)}
        {key(`${tt("Underline", "ขีดเส้นใต้")} (Ctrl+U)`, <Underline size={17} />, () => go().toggleUnderline().run(), on.u)}
        {key(tt("Highlight", "ไฮไลต์"), <Highlighter size={17} />, () => go().toggleHighlight().run(), on.mark)}
      </div>
      <div className={group}>
        {key(tt("Bullets", "รายการแบบจุด"), <List size={18} />, () => go().toggleBulletList().run(), on.ul)}
        {key(tt("Numbers", "รายการแบบตัวเลข"), <ListOrdered size={18} />, () => go().toggleOrderedList().run(), on.ol)}
        {onRestore ? key(tt("Back to the original words (can be undone)", "กลับไปเป็นต้นฉบับ (เลิกทำได้)"), <RotateCcw size={16} />, onRestore) : null}
      </div>
    </div>
  );
}
