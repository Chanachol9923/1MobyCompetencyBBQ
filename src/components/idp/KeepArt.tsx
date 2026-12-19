import { memo, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Biome } from "./biomes";
import { FlagShape, type FlagKind } from "./StatusFlag";

/**
 * The landmarks, drawn by nano banana (owner, 2026-12-19: "a sprite for every
 * competency"), six per island in the islands' own style, each on a small patch
 * of its ground: `public/idp/marks/<island>-<n>.webp`, cut from one sheet per
 * island. Width and height are the files' own, so the flag can stand on top.
 * Forest: pines, cabin, lookout, treehouse, windmill, tent. Ice: igloo, ice
 * castle, lighthouse, crystals, snowy cabin, ice arch. Desert: pyramid, sphinx,
 * oasis, obelisk, tent, temple.
 */
const SPRITES: Record<Biome["id"], [number, number][]> = {
  forest: [[294, 285], [300, 241], [250, 286], [232, 293], [300, 266], [300, 190]],
  forge: [[300, 198], [300, 297], [221, 291], [252, 277], [300, 209], [300, 223]],
  peaks: [[300, 217], [300, 261], [300, 268], [253, 286], [300, 227], [300, 242]],
};
const FILE: Record<Biome["id"], string> = { forest: "forest", forge: "ice", peaks: "desert" };
/** Which sprite each place takes. On the ice the lighthouse comes last: the island's
 *  own picture already has one, so a second in the middle read oddly; the ice arch
 *  takes its place (owner, 2026-12-20). */
const ORDER: Record<Biome["id"], number[]> = { forest: [0, 1, 2, 3, 4, 5], forge: [0, 1, 5, 3, 4, 2], peaks: [0, 1, 2, 3, 4, 5] };

/** The landmark, its foot on the ground line at y 166, and where its flag stands. */
function Landmark({ id, shape }: { id: Biome["id"]; shape: number }): [ReactNode, [number, number]] {
  const n = ORDER[id][shape % 6]!;
  const [w, h] = SPRITES[id][n]!;
  const k = Math.min(190 / w, 172 / h);
  const rw = w * k;
  const rh = h * k;
  const y = 166 - rh;
  return [<image href={`/idp/marks/${FILE[id]}-${n}.webp`} x={100 - rw / 2} y={y} width={rw} height={rh} />, [100, y + 14]];
}

/**
 * A competency on its island: a landmark of that island's kind (a grove, a
 * cabin, a lookout; a tower, a hall, a clock; a peak, a hut, a camp), with the
 * flag that says how it stands.
 */
export const KeepArt = memo(function KeepArt({
  biome,
  shape,
  open,
  flag: kind,
  className,
}: {
  biome: Biome;
  shape: number;
  /** there is a way in: its lights are on */
  open: boolean;
  /** how it stands, on top */
  flag: FlagKind;
  className?: string;
}) {
  const [body, flag] = Landmark({ id: biome.id, shape });
  return (
    <svg viewBox="0 -38 200 212" aria-hidden className={cn("block overflow-visible", className)}>
      {body}
      {/* big, and bouncing: neighbours take turns, by the shape of the landmark (owner, 2026-12-18) */}
      <g transform={`translate(${flag[0]} ${flag[1]})`}>
        {/* a green flag is done and stands still; the rest bounce */}
        <g className={kind === "cleared" || kind === "held" ? undefined : "flag-bob"} style={{ animationDelay: shape % 2 ? "-0.8s" : "0s" }}>
          <g transform="scale(1.9)">
            <FlagShape kind={kind} biome={biome} />
          </g>
        </g>
      </g>
    </svg>
  );
});

/**
 * The top of a competency's trail: a summit with its flag, the same for every
 * island. `asleep` (the name is from the first drawing) is reached: the flag is
 * up and gold.
 */
export const GuardianArt = memo(function GuardianArt({ id, asleep, className }: { id: Biome["id"]; asleep: boolean; className?: string }) {
  const rock = id === "forge" ? ["#7fa6c9", "#5a8fc4"] : id === "forest" ? ["#5f9c6e", "#4a8259"] : ["#f2c46b", "#d49a42"];
  return (
    <svg viewBox="0 0 220 200" aria-hidden className={cn("block overflow-visible", className)}>
      <ellipse cx="110" cy="190" rx="96" ry="9" fill="#000" opacity=".14" />
      <path d="M10 188 L110 52 L210 188 Z" fill={rock[0]} />
      <path d="M110 52 L210 188 H140 Z" fill={rock[1]} />
      {/* snow on a summit; the desert's is a pyramid, with stone courses instead */}
      {id === "peaks" ? (
        <g stroke="#c58a38" strokeWidth="3" opacity=".55">
          <path d="M40 148 H124 M66 112 H120 M88 82 H116" />
        </g>
      ) : (
        <path d="M82 90 L110 52 L138 90 L124 84 L110 96 L96 84 Z" fill="#fff" />
      )}
      <path d="M110 54 V8" stroke="#5b6b78" strokeWidth="4" strokeLinecap="round" />
      <path d="M112 8 L152 20 L112 32 Z" fill={asleep ? "#ffc21a" : "#ff6b4a"} />
      {asleep ? <path d="M120 20 l5 5 l9 -9" stroke="#5a3a00" strokeWidth="3.500" fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
    </svg>
  );
});
