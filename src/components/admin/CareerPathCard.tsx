"use client";

import { useMemo } from "react";
import { Milestone } from "lucide-react";
import { Card, CardHeader } from "@/components/ui";
import { Note } from "@/components/admin/shared";
import type { JobRoleRow } from "@/components/admin/content-types";
import { useT } from "@/lib/i18n";

/**
 * The 1Moby career ladder, folded out of the real `JobRole` rows: each level,
 * the roles that sit on it and how many people are
 * actually on that rung right now.
 */
export function CareerPathCard({ jobRoles }: { jobRoles: JobRoleRow[] }) {
  const { t, tt, lv } = useT();

  const ladder = useMemo(() => {
    const byLevel = new Map<string, JobRoleRow[]>();
    for (const role of jobRoles) {
      byLevel.set(role.level, [...(byLevel.get(role.level) ?? []), role]);
    }
    return [...byLevel.entries()]
      .map(([level, roles]) => ({
        level,
        roles,
        rank: Math.min(...roles.map((r) => r.levelRank)),
        headcount: roles.reduce((a, r) => a + r.employeeCount, 0),
      }))
      .sort((a, b) => a.rank - b.rank);
  }, [jobRoles]);

  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Milestone size={18} className="text-brand" />
            {t("label.careerPath")}
          </span>
        }
        subtitle={tt("Career levels at 1Moby — roles and current headcount.",
          "ระดับอาชีพของ 1Moby — บทบาท รหัสเกรด และจำนวนพนักงานปัจจุบัน",
        )}
      />
      {/* a pyramid, the top of the company at its peak and the widest step at
          its base (owner, 2026-12-18: "easier to see") */}
      <div className="px-4 pb-1 pt-2 sm:px-5">
        {ladder.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">{tt("No career roles yet.", "ยังไม่มีบทบาทสายอาชีพ")}</p>
        ) : (
          <ol className="flex flex-col items-center gap-1.5">
            {[...ladder].reverse().map((rung, i, all) => {
              // 0 at the peak, 1 at the base
              const k = all.length > 1 ? i / (all.length - 1) : 1;
              return (
                <li
                  key={rung.level}
                  className="flex min-h-14 w-full items-center gap-3 rounded-xl px-4 py-2.5 text-white shadow-[0_2px_8px_rgb(16_24_40/.12)] max-md:!w-full"
                  style={{
                    width: `${42 + k * 58}%`,
                    background: `linear-gradient(90deg, hsl(218 ${78 - k * 8}% ${18 + k * 26}%), hsl(214 ${88 - k * 6}% ${26 + k * 26}%))`,
                  }}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold leading-tight">{lv(rung.level)}</span>
                    <span className="mt-1 flex flex-wrap gap-1">
                      {rung.roles.map((r) => (
                        <span key={r.id} className="rounded-full bg-white/18 px-2 py-0.5 text-[11px] font-semibold">
                          {r.name}
                        </span>
                      ))}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-xl font-extrabold leading-none tabular-nums">{rung.headcount}</span>
                    <span className="block text-[10px] text-white/75">{t("label.headcount")}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
      <div className="p-5 pt-4">
        <Note>
          {tt("A promotion moves the employee up one step, which changes the levels they are expected to reach.",
            "การเลื่อนระดับจะทำให้พนักงานขยับขึ้นหนึ่งขั้น และเปลี่ยนระดับสมรรถนะที่คาดหวังจากเขา",
          )}
        </Note>
      </div>
    </Card>
  );
}
