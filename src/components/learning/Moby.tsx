import { cn } from "@/lib/utils";

/** What Moby is up to: just there, looking something up, telling it, glad, or asleep. */
export type MobyMood = "idle" | "look" | "talk" | "happy" | "sleep";

/**
 * Moby, the study assistant: a small flying whale that keeps the learner
 * company through the strongholds (owner, 2026-12-17). It wears something of
 * the land it is in. Drawn, not fetched, so it is sharp at any size and its
 * parts can move.
 */
export function Moby({
  mood = "idle",
  land,
  still,
  className,
}: {
  mood?: MobyMood;
  /** which land's hat it has on */
  land?: "forest" | "forge" | "peaks";
  /** no movement: for an icon */
  still?: boolean;
  className?: string;
}) {
  const asleep = mood === "sleep";
  const glad = mood === "happy";
  const move = (name: string) => (still ? undefined : name);
  return (
    <svg viewBox="0 0 120 112" aria-hidden className={cn("block overflow-visible", className)}>
      <g className={move(glad ? "moby-jump" : "moby-float")}>
        {/* tail */}
        <g className={move("moby-tail")}>
          <path d="M92 62 C104 60 108 50 106 42 C100 40 94 43 92 48 C90 40 84 36 77 38 C78 50 82 60 88 66 Z" fill="#2f86e8" />
        </g>
        {/* body */}
        <path d="M12 62 C12 36 32 22 56 22 C82 22 98 40 98 62 C98 84 80 96 54 96 C28 96 12 84 12 62 Z" fill="#4aa8ff" />
        <path d="M14 70 C18 88 34 96 54 96 C74 96 88 88 94 74 C80 82 60 80 46 76 C34 72 22 70 14 70 Z" fill="#eaf6ff" />
        <path d="M30 78 q4 8 11 13 M44 81 q3 8 9 13 M59 83 q2 7 6 11" stroke="#b9ddfa" strokeWidth="2.500" fill="none" strokeLinecap="round" />
        <path d="M26 36 C34 28 46 26 56 27" stroke="#9bd2ff" strokeWidth="5" strokeLinecap="round" fill="none" />
        {/* face */}
        {asleep ? (
          <path d="M24 60 q6 5 12 0 M52 60 q6 5 12 0" stroke="#123a66" strokeWidth="3.600" strokeLinecap="round" fill="none" />
        ) : glad ? (
          <path d="M23 61 q7 -10 14 0 M51 61 q7 -10 14 0" stroke="#123a66" strokeWidth="4" strokeLinecap="round" fill="none" />
        ) : (
          <g className={move("moby-blink")}>
            <ellipse cx="30" cy="58" rx="6" ry="7.500" fill="#123a66" />
            <ellipse cx="58" cy="58" rx="6" ry="7.500" fill="#123a66" />
            <circle cx={mood === "look" ? 33 : 28} cy="55" r="2.400" fill="#fff" />
            <circle cx={mood === "look" ? 61 : 56} cy="55" r="2.400" fill="#fff" />
          </g>
        )}
        <ellipse cx="20" cy="69" rx="5" ry="3.200" fill="#ff9fb2" opacity=".85" />
        <ellipse cx="69" cy="69" rx="5" ry="3.200" fill="#ff9fb2" opacity=".85" />
        {mood === "talk" ? (
          <ellipse cx="44" cy="70" rx="5" ry="4.500" fill="#123a66" className={move("moby-talk")} />
        ) : glad ? (
          <path d="M36 67 Q44 80 52 67 Z" fill="#123a66" />
        ) : (
          <path d="M38 68 q6 6 12 0" stroke="#123a66" strokeWidth="3" strokeLinecap="round" fill="none" />
        )}
        {/* fin, waving */}
        <g className={move(glad ? "moby-fin-fast" : "moby-fin")}>
          <path d="M70 76 C80 74 92 80 94 92 C84 96 72 92 66 84 Z" fill="#2f86e8" />
        </g>
        {/* what it wears, or its spout */}
        {land === "forest" ? (
          <g>
            <path d="M50 24 C48 12 54 4 66 2 C68 14 62 22 50 24 Z" fill="#3fbf63" />
            <path d="M50 24 C44 18 36 16 30 19 C34 27 42 29 50 24 Z" fill="#2c8f4b" />
            <path d="M50 24 C54 18 58 12 63 7" stroke="#1e6e38" strokeWidth="2" fill="none" />
          </g>
        ) : land === "forge" ? (
          <g>
            <path d="M15 46 C30 36 74 34 94 46" stroke="#5b3a2c" strokeWidth="6" fill="none" />
            <circle cx="34" cy="38" r="11" fill="#ffb03a" stroke="#8a5a3c" strokeWidth="4.500" />
            <circle cx="60" cy="36" r="11" fill="#ffb03a" stroke="#8a5a3c" strokeWidth="4.500" />
            <path d="M28 35 q4 -4 8 -3 M54 33 q4 -4 8 -3" stroke="#fff" strokeWidth="2.400" strokeLinecap="round" fill="none" />
          </g>
        ) : land === "peaks" ? (
          <g>
            <path d="M34 28 L31 8 L43 17 L52 3 L61 17 L73 8 L70 28 C58 23 46 23 34 28 Z" fill="#ffcf3f" />
            <circle cx="52" cy="17" r="3.400" fill="#7a4fe0" />
          </g>
        ) : (
          <g className={move("moby-spout")}>
            <path d="M54 22 C54 12 46 8 42 14 M54 22 C54 12 62 8 66 14" stroke="#8fd3ff" strokeWidth="4.500" strokeLinecap="round" fill="none" />
          </g>
        )}
        {mood === "look" ? (
          <g className={move("moby-glass")}>
            <circle cx="90" cy="30" r="11" fill="#ffffffb0" stroke="#123a66" strokeWidth="4" />
            <path d="M98 39 L107 49" stroke="#123a66" strokeWidth="5" strokeLinecap="round" />
          </g>
        ) : null}
        {asleep ? (
          <text x="84" y="28" fontSize="18" fontWeight="700" fill="#4aa8ff">
            z
          </text>
        ) : null}
      </g>
    </svg>
  );
}
