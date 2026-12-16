import type { Metadata } from "next";
import { PERMISSIONS } from "@/lib/permissions";
import { requirePermission } from "@/server/session";
import { getLmsAdminData } from "@/server/admin-content";
import { getMediaAdminData } from "@/server/learning-media";
import { CourseList } from "@/components/admin/studio/CourseList";

export const metadata: Metadata = { title: "Manage learning" };

export const dynamic = "force-dynamic";

export default async function ManageLmsPage() {
  await requirePermission(PERMISSIONS.MANAGE_LMS);
  const [courses, media] = await Promise.all([getLmsAdminData(), getMediaAdminData()]);
  return <CourseList data={courses} media={media} />;
}
