import { Skeleton } from "@/components/ui";

/** Only the tab's own content waits; the heading and the tabs are in the layout. */
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="grid gap-6 sm:grid-cols-3">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
      <Skeleton className="h-[420px] rounded-xl" />
    </div>
  );
}
