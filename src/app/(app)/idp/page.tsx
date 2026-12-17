import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireEmployee } from "@/server/session";
import { getPlanWorld } from "@/server/plan-world";
import { getSideIsles } from "@/server/side-isles";
import { IdpView } from "./IdpView";

export const metadata: Metadata = { title: "IDP" };

/**
 * "แผนพัฒนารายบุคคล" — your own plan, and only ever your own.
 *
 * The employee id comes from the session, never from the URL or the client:
 * there is no way to ask this page for somebody else's plan. A manager looking
 * at a report's plan goes through Team Profile, which has its own row-level
 * check.
 *
 * Progress is read, not stored: `getPlanWorld` works it out from that person's
 * own chapters and tests.
 *
 * A notification about a goal points at `/idp?goal=<id>`. The goal is inside
 * its competency's stronghold, so that is where the person is taken.
 */
export default async function IdpPage({ searchParams }: { searchParams: Promise<{ goal?: string; land?: string; to?: string }> }) {
  const viewer = await requireEmployee();
  const { goal, land, to } = await searchParams;
  const [{ view, insides }, isles] = await Promise.all([getPlanWorld(viewer.employeeId), getSideIsles(viewer.employeeId)]);

  const home = goal ? insides.find((i) => i.keep.goalIds.includes(goal)) : undefined;
  if (home) redirect(`/idp/${home.keep.key}?goal=${encodeURIComponent(goal!)}`);

  return (
    <IdpView
      goals={view.goals}
      certificates={view.certificates}
      assessedGroups={view.assessedGroups}
      resume={view.resume}
      keeps={insides.map((i) => i.keep)}
      land={land ?? null}
      headFor={to ?? null}
      isles={isles}
    />
  );
}
