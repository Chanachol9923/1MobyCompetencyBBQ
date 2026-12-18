"use client";

import { useMemo, type ReactNode } from "react";
import { Pill, Tabs } from "@/components/ui";
import { SmoothPanel } from "@/components/ui/SmoothPanel";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { RadarPanel } from "./RadarPanel";
import { SkillPointsList } from "./SkillPointsList";
import { groupColor, groupDictKey, tallyByGroup, toRadarData, type CompetencyGroup, type GapRow } from "./gap";

/**
 * One person's result: a tab per competency group, its radar and its scores.
 * The dashboard and "Your result" on the Assessment page are this same panel,
 * so the two can never tell a different story.
 */
export function CompetencyPanel({
  rows,
  groups,
  group,
  onGroup,
  action,
}: {
  rows: GapRow[];
  groups: CompetencyGroup[];
  /** undefined for a career role that is assessed on nothing */
  group: CompetencyGroup | undefined;
  onGroup: (g: CompetencyGroup) => void;
  /** a button at the end of the first line */
  action?: ReactNode;
}) {
  const { t, tt, lang } = useT();
  const groupLabel = (g: CompetencyGroup) => t(groupDictKey(g));

  const groupRows = useMemo(() => rows.filter((r) => r.group === group), [rows, group]);
  const radar = useMemo(() => toRadarData(groupRows, lang), [groupRows, lang]);
  // a radar needs three spokes to have a shape; a group with one or two
  // competencies is its list alone, across the card
  const withRadar = radar.length >= 3;

  // each group is its own subject, so each gets its own count — scores are
  // never averaged, not inside a group and not across them
  const tally = useMemo(() => tallyByGroup(rows), [rows]).find((g) => g.group === group);
  const bothRated = groupRows.filter((r) => r.self !== null && r.manager !== null);
  const agreed = bothRated.filter((r) => r.self === r.manager).length;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {group ? (
          <Tabs
            variant="dark"
            value={group}
            onChange={onGroup}
            options={groups.map((g) => ({ value: g, label: groupLabel(g) }))}
          />
        ) : (
          <p className="text-sm text-muted">
            {tt("Your career role is not assessed on any competency.",
              "บทบาทสายอาชีพของคุณไม่ได้ถูกประเมินสมรรถนะใด",
            )}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {tally?.scored ? (
            <Pill tone={tally.met === tally.scored ? "success" : "warn"}>
              {tt(`${tally.met} of ${tally.total} on target`, `ถึงเป้า ${tally.met} จาก ${tally.total} ข้อ`)}
            </Pill>
          ) : null}
          {bothRated.length ? (
            <Pill tone="neutral">
              {tt(
                `Self and manager agree on ${agreed} of ${bothRated.length}`,
                `ตนเองกับหัวหน้าให้ตรงกัน ${agreed} จาก ${bothRated.length} ข้อ`,
              )}
            </Pill>
          ) : null}
          {action}
        </div>
      </div>

      <SmoothPanel
        swapKey={group ?? ""}
        className={cn("mt-6 grid items-stretch gap-8", withRadar && "lg:grid-cols-2")}
      >
        {withRadar ? (
          <RadarPanel data={radar} height={300} label={group ? groupLabel(group) : undefined} color={group ? groupColor(group) : undefined} fill />
        ) : null}
        <SkillPointsList rows={groupRows} color={group ? groupColor(group) : undefined} fill />
      </SmoothPanel>

      <p className="mt-5 text-xs text-muted">
        {tt("The manager's score is the official result; Self is your own rating. Competencies your role is not assessed on are hidden.",
          "คะแนนจากหัวหน้าคือผลอย่างเป็นทางการ ส่วน “ตนเอง” คือคะแนนที่คุณให้ตัวเอง สมรรถนะที่บทบาทของคุณไม่ได้ประเมินจะไม่แสดง",
        )}
      </p>
    </>
  );
}
