import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireEmployee } from "@/server/session";
import { getKeep, getKeepQuest, getPlanWorld } from "@/server/plan-world";
import { KeepView } from "./KeepView";

export const metadata: Metadata = { title: "IDP" };

/** Inside one stronghold of the person's own plan: the way through its courses. */
export default async function KeepPage({ params }: { params: Promise<{ competency: string }> }) {
  const viewer = await requireEmployee();
  const inside = await getKeep(viewer.employeeId, (await params).competency);
  // nothing to walk there (any more): back to the map, which says why
  if (!inside) redirect("/idp");
  const { view, insides } = await getPlanWorld(viewer.employeeId);
  // the same place in its land as on the map, which gives the building its shape
  const shape = insides.filter((i) => i.keep.group === inside.keep.group).findIndex((i) => i.keep.key === inside.keep.key);
  return <KeepView key={inside.keep.key} inside={inside} shape={Math.max(0, shape)} quest={(await getKeepQuest(viewer.employeeId, inside.keep.key))!} certificates={view.certificates} />;
}
