import { Building2, Mountain, Trees } from "lucide-react";
import { BIOMES, type Biome } from "@/components/idp/biomes";
import type { CourseCategory } from "./model";

/**
 * How Learning looks: a walk, not a battle (owner, 2026-12-18). Each competency
 * group is a kind of walk in the light, flat style of a map in a guidebook: a
 * forest trail for Core, a walk through the city for Functional, the climb to a
 * summit for Managerial. Every course goes up its way to a flag.
 *
 * Same shape as a land of the plan, and the same `id`, so Moby, the gate
 * between pages and the plan's own pages keep working; only the colours and the
 * names are those of the walk. The plan (IDP) still has its own lands.
 */
export const TRAILS: Record<CourseCategory, Biome> = {
  CORE: {
    ...BIOMES.CORE,
    nameEn: "Forest trail",
    nameTh: "เส้นทางป่า",
    main: "#11805a",
    edge: "#0a5d40",
    bright: "#7ddcb0",
    deep: "#123d30",
    wash: "#f2f8f4",
    tones: [
      { face: "#1d9a6a", edge: "#0f6e4a", pale: "#dcf3e7", paleEdge: "#a9dfc4" },
      { face: "#2b8f8a", edge: "#1b6763", pale: "#d9f1ef", paleEdge: "#a5dcd7" },
      { face: "#5e9431", edge: "#41691f", pale: "#e8f3dc", paleEdge: "#c3dfa4" },
    ],
  },
  FUNCTIONAL: {
    ...BIOMES.FUNCTIONAL,
    nameEn: "City walk",
    nameTh: "เส้นทางในเมือง",
    main: "#1667a6",
    edge: "#0e4a7a",
    bright: "#8cc6f5",
    deep: "#14304b",
    wash: "#f1f6fb",
    tones: [
      { face: "#2479bd", edge: "#155786", pale: "#dceafa", paleEdge: "#aacbef" },
      { face: "#1d8798", edge: "#12616e", pale: "#d8eff2", paleEdge: "#a2d7df" },
      { face: "#4a64c4", edge: "#33478e", pale: "#e1e6fa", paleEdge: "#b6c1ef" },
    ],
  },
  MANAGERIAL: {
    ...BIOMES.MANAGERIAL,
    nameEn: "Summit climb",
    nameTh: "เส้นทางขึ้นยอดเขา",
    main: "#4a52b8",
    edge: "#333a8a",
    bright: "#bcc3ff",
    deep: "#1e234f",
    wash: "#f4f5fc",
    tones: [
      { face: "#5560c9", edge: "#3a4394", pale: "#e3e6fb", paleEdge: "#bcc2f2" },
      { face: "#2f78c4", edge: "#1f5690", pale: "#dceafa", paleEdge: "#aacbef" },
      { face: "#7a55b8", edge: "#563b85", pale: "#ece3f8", paleEdge: "#cfbdec" },
    ],
  },
};

/** The trail a course is on, by its group. */
export const trailOf = (category: CourseCategory) => TRAILS[category];

/** The sign of a walk: trees, buildings, a mountain. */
export function TrailIcon({ id, size = 14, className }: { id: Biome["id"]; size?: number; className?: string }) {
  const Icon = id === "forest" ? Trees : id === "forge" ? Building2 : Mountain;
  return <Icon size={size} className={className} aria-hidden />;
}

/** The colours every walk shares: the ground, the path and the marks on it. */
export const MAP = {
  ground: "#e7f4e4",
  groundDeep: "#d5ebd1",
  contour: "#c7e2c2",
  path: "#fbf5e3",
  pathEdge: "#e4d8b6",
  pathDash: "#cdbf95",
  tree: "#3fa36b",
  treeDark: "#2b7d50",
  trunk: "#8a6a48",
  done: "#14a05c",
  here: "#ffb020",
  hereEdge: "#e08a00",
  flag: "#ff6b4a",
};
