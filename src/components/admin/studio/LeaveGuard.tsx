"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Modal } from "@/components/ui";
import { useGoBack } from "@/components/ui/BackLink";
import { useT } from "@/lib/i18n";

/** Leaving an editor with something unsaved asks first, whichever link is pressed. */
export function LeaveGuard({
  active,
  says,
  save,
}: {
  active: boolean;
  says: string;
  /** offered as the main way out: save, then go (owner, 2026-12-19) */
  save?: { label: string; run: () => Promise<boolean> };
}) {
  const { tt } = useT();
  const router = useRouter();
  const goBack = useGoBack();
  const [to, setTo] = useState<{ href: string; back: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const go = (where: { href: string; back: boolean } | null) => {
    setTo(null);
    if (where?.back) goBack(where.href);
    else if (where) router.push(where.href);
  };

  useEffect(() => {
    if (!active) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    const catchLink = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || a.target === "_blank" || a.origin !== window.location.origin) return;
      if (a.pathname === window.location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      setTo({ href: a.pathname + a.search + a.hash, back: a.hasAttribute("data-back") });
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", catchLink, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", catchLink, true);
    };
  }, [active]);

  return (
    <Modal
      open={to !== null}
      onClose={() => setTo(null)}
      title={save ? tt("You have unsaved changes", "มีการแก้ไขที่ยังไม่ได้บันทึก") : tt("Leave without saving?", "ออกโดยไม่บันทึกใช่ไหม")}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={() => go(to)}>
            {tt("Leave without saving", "ออกโดยไม่บันทึก")}
          </Button>
          <Button variant={save ? "outline" : undefined} disabled={saving} onClick={() => setTo(null)}>
            {tt("Keep editing", "แก้ไขต่อ")}
          </Button>
          {save ? (
            <Button
              disabled={saving}
              onClick={async () => {
                const where = to;
                setSaving(true);
                const ok = await save.run();
                setSaving(false);
                // a refused save closes the question so the reason on the page shows
                if (ok) go(where);
                else setTo(null);
              }}
            >
              {saving ? tt("Saving…", "กำลังบันทึก…") : save.label}
            </Button>
          ) : null}
        </>
      }
    >
      <p className="text-sm leading-relaxed text-muted">{says}</p>
    </Modal>
  );
}
