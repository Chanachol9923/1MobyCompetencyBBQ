"use client";

import { useEffect, useRef, type RefObject } from "react";
import { useT } from "@/lib/i18n";
import { useUi } from "@/lib/ui-state";
import { saveDocumentPage } from "@/server/learning-media";
import type { PlaceRequest, Whereabouts } from "./lesson-place";
import type { DocumentCard } from "./media-types";
import { pick } from "./model";
import { PdfReader } from "./PdfReader";

/**
 * Reading a document of the library. The page is saved a moment after you stop
 * turning, so coming back opens where you left off; reaching the last page
 * finishes the document and pays its points once.
 */
export function DocumentPanel({
  doc,
  place = null,
  here,
  onAsk,
  onPage,
  onFinished,
}: {
  doc: DocumentCard;
  place?: PlaceRequest | null;
  here?: RefObject<Whereabouts>;
  onAsk?: (text: string) => void;
  onPage?: (page: number, pages: number) => void;
  onFinished?: () => void;
}) {
  const { tt, lang } = useT();
  const { notify } = useUi();
  const saved = useRef(doc.lastPage);
  const finished = useRef(doc.completed);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );

  const save = (to: number, last: boolean) => {
    if (timer.current) window.clearTimeout(timer.current);
    // the last page is saved straight away; anything else waits for a pause
    timer.current = window.setTimeout(
      async () => {
        if (to === saved.current && !(last && !finished.current)) return;
        saved.current = to;
        try {
          const res = await saveDocumentPage({ documentId: doc.id, page: to });
          if (res.completed && !finished.current) {
            finished.current = true;
            onFinished?.();
            notify(
              res.points
                ? tt(`Document finished · +${res.points} points`, `อ่านเอกสารจบแล้ว · +${res.points} คะแนน`)
                : tt("Document finished", "อ่านเอกสารจบแล้ว"),
            );
          }
        } catch {
          /* progress is a convenience; reading goes on */
        }
      },
      last ? 0 : 900,
    );
  };

  return (
    <PdfReader
      url={doc.fileUrl}
      initialPage={doc.lastPage}
      place={place}
      title={pick(lang, doc.titleEn, doc.titleTh)}
      onAsk={onAsk}
      onPage={(page, pages, byHand) => {
        if (here) here.current = { page };
        onPage?.(page, pages);
        // a page opened by a citation is a look, not where the reading stopped
        if (byHand) save(page, page >= pages);
      }}
    />
  );
}
