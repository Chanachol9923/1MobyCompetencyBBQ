import { redirect } from "next/navigation";

/** There is no library page. A document is opened from its course, or from the study assistant's sources. */
export default function DocumentsIndex() {
  redirect("/lms");
}
