import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PERMISSIONS } from "@/lib/permissions";
import { requirePermission } from "@/server/session";
import { getBadgeLinkData, getLmsAdminData } from "@/server/admin-content";
import { getMediaAdminData } from "@/server/learning-media";
import { CourseEditor } from "@/components/admin/studio/CourseEditor";
import { SECTIONS } from "@/components/admin/studio/sections";

export const metadata: Metadata = { title: "Edit course" };

export const dynamic = "force-dynamic";

/** One course, with its chapters, test questions, Shorts and documents. */
export default async function EditCoursePage({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSIONS.MANAGE_LMS);
  const [{ courseId }, { section }] = await Promise.all([params, searchParams]);
  const [data, media, badgeLinks] = await Promise.all([getLmsAdminData(), getMediaAdminData(), getBadgeLinkData()]);
  const course = data.courses.find((c) => c.id === courseId);
  // deleted meanwhile: the list is the useful place to land
  if (!course) redirect("/admin/lms");
  return (
    <CourseEditor
      key={course.id}
      course={course}
      data={data}
      media={media}
      badgeLinks={badgeLinks}
      // documents had a section of their own once
      section={section === "documents" ? "chapters" : (SECTIONS.find((s) => s === section) ?? "details")}
    />
  );
}
