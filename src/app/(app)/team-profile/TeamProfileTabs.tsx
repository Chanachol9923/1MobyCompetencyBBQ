"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, Users } from "lucide-react";
import { PageHeading, Tabs } from "@/components/ui";
import { useT } from "@/lib/i18n";

const TEAM = "/team-profile";
const REPORTS = "/team-profile/reports";

/** Team Profile is one page with two tabs: the team itself, and its report. */
export function TeamProfileTabs() {
  const { t, tt } = useT();
  const router = useRouter();
  const pathname = usePathname();
  // the tab just pressed lights up at once; its content follows
  const [tab, setTab] = useState(pathname);
  useEffect(() => setTab(pathname), [pathname]);
  useEffect(() => {
    router.prefetch(TEAM);
    router.prefetch(REPORTS);
  }, [router]);

  return (
    <>
      <PageHeading
        title={t("nav.teamProfile")}
        subtitle={tt(
          "The people who report to you, and how far they are from what is expected",
          "ผู้ใต้บังคับบัญชาโดยตรงของคุณ และระยะห่างจากระดับที่คาดหวัง",
        )}
      />
      <Tabs
        className="mb-6"
        variant="underline"
        value={tab.startsWith(REPORTS) ? REPORTS : TEAM}
        onChange={(href) => {
          setTab(href);
          router.push(href);
        }}
        options={[
          {
            value: TEAM,
            label: (
              <span className="inline-flex items-center gap-2">
                <Users size={16} />
                {tt("My team", "ทีมของฉัน")}
              </span>
            ),
          },
          {
            value: REPORTS,
            label: (
              <span className="inline-flex items-center gap-2">
                <BarChart3 size={16} />
                {t("nav.reports")}
              </span>
            ),
          },
        ]}
      />
    </>
  );
}
