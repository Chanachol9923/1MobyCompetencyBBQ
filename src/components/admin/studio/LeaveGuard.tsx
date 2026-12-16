"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Modal } from "@/components/ui";
import { useGoBack } from "@/components/ui/BackLink";
import { useT } from "@/lib/i18n";

/** Leaving an editor with something unsaved asks first, whichever link is pressed. */
export function LeaveGuard({ active, says }: { active: boolean; says: string }) {
  const { tt } = useT();
  const router = useRouter();
  const goBack = useGoBack();
  const [to, setTo] = useState<{ href: string; back: boolean } | null>(null);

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
      title={tt("Leave without saving?", "ออกโดยไม่บันทึกใช่ไหม")}
      width="max-w-md"
      footer={
        <>
          <Button
            variant="outline"
            onClick={() => {
              const go = to;
              setTo(null);
              if (go?.back) goBack(go.href);
              else if (go) router.push(go.href);
            }}
          >
            {tt("Leave without saving", "ออกโดยไม่บันทึก")}
          </Button>
          <Button onClick={() => setTo(null)}>{tt("Keep editing", "แก้ไขต่อ")}</Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-muted">{says}</p>
    </Modal>
  );
}
