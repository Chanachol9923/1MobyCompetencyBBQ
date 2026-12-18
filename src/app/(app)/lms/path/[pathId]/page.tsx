import { redirect } from "next/navigation";

/** Training journeys were taken out (owner, 2026-12-18); an old link lands on Learning. */
export default function OldJourney() {
  redirect("/lms");
}
