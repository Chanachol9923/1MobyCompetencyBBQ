"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UploadCloud } from "lucide-react";
import { Button, Field, Input, Modal } from "@/components/ui";
import { COVERS, hasThai, leaveFiles } from "@/components/admin/studio/course-draft";
import { editHref } from "@/components/admin/studio/sections";
import { saveCourse } from "@/server/admin-content";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * A name, and the files if they are at hand. The course is created as a draft
 * straight away and its editor opens, where the files start uploading as
 * chapters, the way YouTube Studio turns a dropped file into a draft video.
 */
export function CreateCourse({
  open,
  onClose,
  coverIndex,
  level,
}: {
  open: boolean;
  onClose: () => void;
  coverIndex: number;
  /** the level whose tab it was created from */
  level: number | null;
}) {
  const { t, tt } = useT();
  const router = useRouter();
  const [name, setName] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  const take = (list: FileList | null) => {
    // read now: clearing the input empties its list
    const picked = Array.from(list ?? []);
    setFiles((f) => [...f, ...picked]);
  };

  function create() {
    if (busy) return;
    const title = name.trim();
    if (!title) return setError(tt("Give the course a name first.", "กรุณาตั้งชื่อคอร์สก่อน"));
    setError(null);
    startTransition(async () => {
      const res = await saveCourse({
        // every course has an English name; a Thai one stands in for it until
        // it is written, and the editor's checklist says so
        titleEn: title,
        titleTh: hasThai(title) ? title : "",
        descriptionEn: "",
        descriptionTh: "",
        category: "CORE",
        hours: 1,
        level: level ?? "",
        cover: COVERS[coverIndex % COVERS.length]!,
        chapters: [],
      }).catch(() => null);
      if (!res?.ok) {
        setError(
          res
            ? tt(res.error.en, res.error.th)
            : tt("Could not create it. Please try again.", "สร้างไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"),
        );
        return;
      }
      leaveFiles(res.courseId, files);
      router.push(editHref(res.courseId, files.length ? "chapters" : "details"));
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={level ? tt(`Create a level ${level} course`, `สร้างคอร์สระดับ ${level}`) : tt("Create course", "สร้างคอร์ส")}
      subtitle={tt(
        "It starts as a draft. Staff see nothing until you publish.",
        "เริ่มเป็นฉบับร่าง พนักงานจะยังไม่เห็นจนกว่าจะเผยแพร่",
      )}
      width="max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t("action.cancel")}
          </Button>
          <Button onClick={create} disabled={busy}>
            {busy ? tt("Creating…", "กำลังสร้าง…") : tt("Create and edit", "สร้างและแก้ไขต่อ")}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          create();
        }}
        className="space-y-4"
      >
        <div>
          <Field label={tt("Course name", "ชื่อคอร์ส")}>
            <Input
              autoFocus
              value={name}
              maxLength={160}
              aria-invalid={Boolean(error)}
              placeholder={tt("e.g. Giving useful feedback", "เช่น การให้ฟีดแบ็กที่ใช้ได้จริง")}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
            />
          </Field>
          {error ? (
            <p role="alert" className="mt-1.5 text-sm text-accent">
              {error}
            </p>
          ) : null}
        </div>
        <input
          ref={input}
          type="file"
          multiple
          accept="video/*,application/pdf"
          className="hidden"
          onChange={(e) => {
            take(e.target.files);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            take(e.dataTransfer.files);
          }}
          className={cn(
            "flex min-h-40 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors",
            over ? "border-brand bg-brand-tint/60" : "border-line bg-surface/50 hover:border-line-2",
          )}
        >
          <UploadCloud size={26} className="text-brand" />
          <span className="text-sm font-medium text-ink">
            {files.length
              ? tt(`Chapters to upload: ${files.length}`, `${files.length} ไฟล์จะกลายเป็นบทเรียน`)
              : tt("Drop videos or PDFs here to start its chapters", "วางวิดีโอหรือ PDF ที่นี่เพื่อเริ่มเป็นบทเรียน")}
          </span>
          <span className="line-clamp-2 break-all text-xs text-muted">
            {files.length
              ? files.map((f) => f.name).join(", ")
              : tt("You can also add them later", "หรือเพิ่มทีหลังก็ได้")}
          </span>
        </button>
      </form>
    </Modal>
  );
}
