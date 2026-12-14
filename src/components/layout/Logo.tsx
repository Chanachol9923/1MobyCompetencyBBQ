/**
 * The real 1MOBY wordmark (white, for the dark sidebar and the phone sign-in
 * chip). Its height follows the font size the caller sets — `text-2xl`,
 * `text-3xl` — so existing call sites keep their proportions.
 */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex select-none items-center leading-none ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a 7 KB static PNG */}
      <img src="/1moby-logo-white.png" alt="1MOBY" width={480} height={69} className="h-[0.8em] w-auto" draggable={false} />
    </span>
  );
}
