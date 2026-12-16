import type { Metadata } from "next";
import { requireEmployee } from "@/server/session";
import { listPathViews } from "@/server/journeys";
import { getCatalogue } from "@/server/learning";
import { getCourseRelevance, orderOf } from "@/server/learning-relevance";
import { getLearningHistory } from "@/server/learning-history";
import { getShortsFeed } from "@/server/learning-media";
import {
  CHAPTER_KINDS,
  COURSE_CATEGORIES,
  type ChapterKind,
  type CourseCategory,
} from "@/components/learning/model";
import { CatalogueView, type CatalogueQuery } from "./CatalogueView";

export const metadata: Metadata = { title: "Learning" };

const VIEWS = ["courses", "shorts", "journey", "history"] as const;

/** Anything the URL cannot be trusted to hold turns back into "everything". */
function readQuery(params: Record<string, string | string[] | undefined>) {
  const one = (key: string) => {
    const v = params[key];
    return typeof v === "string" ? v : "";
  };
  const category = one("category").toUpperCase();
  const kind = one("kind").toUpperCase();
  const query: CatalogueQuery = {
    q: one("q").slice(0, 120),
    category: COURSE_CATEGORIES.includes(category as CourseCategory)
      ? (category as CourseCategory)
      : "ALL",
    kind: CHAPTER_KINDS.includes(kind as ChapterKind)
      ? (kind as ChapterKind)
      : "ALL",
    view: (VIEWS as readonly string[]).includes(one("view"))
      ? (one("view") as CatalogueQuery["view"])
      : "courses",
  };
  return query;
}

/**
 * The catalogue.
 *
 * The whole published catalogue, the learning paths, the shorts and
 * the viewer's history arrive in one request; searching, filtering and switching tabs are
 * then instant in the browser, with the URL kept in step so a link or a
 * refresh opens the same view. Progress is this viewer's own — the employee id
 * comes from the session.
 */
export default async function LmsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireEmployee();
  const query = readQuery(await searchParams);

  // all four tabs at once — the filters and tab switches then happen in the
  // browser without asking the server again
  const [{ courses, stats }, paths, shorts, history, relevance] = await Promise.all([
    getCatalogue(viewer.employeeId, { q: "", category: "ALL", kind: "ALL" }),
    listPathViews(viewer.employeeId),
    getShortsFeed().then((r) => r.shorts),
    getLearningHistory(viewer.employeeId),
    getCourseRelevance(viewer.employeeId),
  ]);

  // what concerns this person comes first; equal ones keep the order they had
  courses.sort((a, b) => orderOf(relevance, a.id) - orderOf(relevance, b.id));
  const pathOrder = (p: (typeof paths)[number]) =>
    p.complete ? Infinity : Math.min(...p.steps.map((s) => orderOf(relevance, s.courseId)));
  const sortedPaths = paths
    .map((path) => ({ path, order: pathOrder(path) }))
    .sort((a, b) => (a.order === b.order ? 0 : a.order - b.order))
    .map((x) => x.path);

  return (
    <CatalogueView
      courses={courses}
      stats={stats}
      paths={sortedPaths}
      shorts={shorts}
      history={history}
      query={query}
    />
  );
}
