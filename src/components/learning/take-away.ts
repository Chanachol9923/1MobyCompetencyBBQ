/** Getting a file out of the page: saved on the device, or passed to another app. */

/** A tablet or phone that can hand a file to another app. */
export const handsOver = () =>
  typeof navigator.canShare === "function" && navigator.maxTouchPoints > 0 && matchMedia("(pointer: coarse)").matches;

export function save(from: Blob | string, name: string) {
  const href = typeof from === "string" ? from : URL.createObjectURL(from);
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  if (typeof from !== "string") setTimeout(() => URL.revokeObjectURL(href), 60_000);
}

export type Shared = "done" | "closed" | "again" | "refused";

/**
 * Open the system's share sheet with a file: people, AirDrop, note apps. The
 * browser allows it only shortly after a press, so when getting the file took
 * too long the answer is "again" and the next press goes straight through.
 */
export async function share(file: File): Promise<Shared> {
  if (!navigator.canShare({ files: [file] })) return "refused";
  try {
    await navigator.share({ files: [file] });
    return "done";
  } catch (err) {
    const why = err instanceof DOMException ? err.name : "";
    if (why === "AbortError") return "closed";
    if (why === "NotAllowedError") return "again";
    throw err;
  }
}

/** A title made safe to be the name of a file on any computer. */
export const asFileName = (title: string) =>
  title
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120) || "document";
