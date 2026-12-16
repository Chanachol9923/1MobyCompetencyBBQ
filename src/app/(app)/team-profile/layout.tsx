import type { ReactNode } from "react";
import { TeamProfileTabs } from "./TeamProfileTabs";

/** The heading and the tabs stay put while the tab under them changes. */
export default function TeamProfileLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[1200px] p-6 lg:p-10">
      <TeamProfileTabs />
      {children}
    </div>
  );
}
