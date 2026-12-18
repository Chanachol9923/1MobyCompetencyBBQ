"use client";

import { Suspense, type ReactNode } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { MobileNavProvider } from "@/components/layout/mobile-nav";
import { NavProgress } from "@/components/layout/NavProgress";
import { TravelVeil } from "@/components/layout/TravelVeil";
import { StableHeight } from "@/components/layout/StableHeight";
import { DraftWatcher } from "@/components/admin/DraftWatcher";
import { BackTrail } from "@/components/ui/BackLink";
import { StreakCheckIn } from "@/components/streak/StreakCheckIn";
import { GodPanel } from "@/components/god/GodPanel";
import { useViewer } from "@/lib/viewer";

/** The chrome around every signed-in page. Identity comes from ViewerProvider. */
export function AppShell({ children }: { children: ReactNode }) {
  const viewer = useViewer();
  return (
    <MobileNavProvider>
      <Suspense>
        <NavProgress />
      </Suspense>
      <BackTrail />
      <DraftWatcher />
      {/* the day's first page feeds the streak fire and plays it */}
      <StreakCheckIn />
      <div className="flex min-h-screen bg-[var(--color-page)]">
        <Sidebar />
        <div className="app-body flex min-w-0 flex-1 flex-col">
          <Topbar />
          {/* every wide table and chart carries its own scroller, so nothing
              should be able to widen the page itself */}
          <main className="min-w-0 flex-1 overflow-x-clip pb-16">
            <StableHeight>{children}</StableHeight>
          </main>
        </div>
      </div>
      <TravelVeil />
      {viewer.god ? <GodPanel key={viewer.userId} /> : null}
    </MobileNavProvider>
  );
}
