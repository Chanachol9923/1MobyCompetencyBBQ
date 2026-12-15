import type { Metadata } from "next";
import { requireEmployee } from "@/server/session";
import { getShortsFeed } from "@/server/learning-media";
import { ShortsFeed } from "@/components/learning/ShortsFeed";
import { ShortsEmpty } from "./ShortsEmpty";

export const metadata: Metadata = { title: "Shorts" };

/**
 * The Reels-style feed. `?s=<id>` opens it on one short; `?course=<slug>` keeps
 * it to the shorts of one course.
 */
export default async function ShortsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireEmployee();
  const { s, course } = await searchParams;
  const slug = typeof course === "string" && course ? course : undefined;
  const { shorts } = await getShortsFeed(slug);
  if (!shorts.length) return <ShortsEmpty />;
  return (
    <ShortsFeed
      // another course is another feed, so it starts from its own first slide
      key={slug ?? "all"}
      shorts={shorts}
      startId={typeof s === "string" ? s : undefined}
      course={slug ? shorts[0].course : null}
    />
  );
}
