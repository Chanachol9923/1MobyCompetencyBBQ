"use client";

import { Moby } from "@/components/learning/Moby";
import { useT } from "@/lib/i18n";

/**
 * While a page of the plan or of Learning is on its way: open sky with Moby in
 * it, where the painted part of the page will stand, so nothing flashes white
 * in between.
 */
export function WorldLoading() {
  const { tt } = useT();
  return (
    <div data-page-loading aria-busy="true" aria-live="polite" className="-mb-16 min-h-full bg-[#eef6ff] pb-16">
      <div className="mx-auto max-w-[1200px] p-4 sm:p-6 lg:p-10">
        <div className="grid h-[min(560px,70dvh)] place-items-center rounded-[28px] bg-gradient-to-b from-[#0f4fb8] to-[#4b9bea] text-white">
          <div className="world-loading grid justify-items-center gap-3">
            <Moby className="w-[104px]" />
            <p className="text-sm font-medium">{tt("On the way…", "กำลังพาไป…")}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
