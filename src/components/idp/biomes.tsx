import { Pyramid, Snowflake, Trees } from "lucide-react";
import type { CourseCategory } from "@/components/learning/model";
import type { Tone } from "@/components/learning/journey/JourneyTrail";

/**
 * The three islands of the development plan, drawn flat like a guidebook's
 * map (owner, 2026-12-18). A competency group is an island with a theme of its
 * own, so which one is open is felt before it is read: a forest island for
 * Core, an ice island for Functional, a mountain island for Managerial. Each
 * competency is a landmark on it. The ids stay those of the first drawing.
 */
export type Biome = {
  id: "forest" | "forge" | "peaks";
  nameEn: string;
  nameTh: string;
  guardianEn: string;
  guardianTh: string;
  /** the colour buttons and bars take, dark enough for white text on it */
  main: string;
  edge: string;
  bright: string;
  /** the dark of the place, behind everything */
  deep: string;
  /** a breath of it for the page around */
  wash: string;
  /** the sections of a way inside, in turn */
  tones: Tone[];
  /** the buildings, in colours the land does not have, so they stand out from
   *  it: stone, its shade and its light; roof and its shade; what glows */
  build: { stone: string; shade: string; light: string; roof: string; roofShade: string; glow: string; ground: string; rock: string; rockShade: string };
};

export const BIOMES: Record<CourseCategory, Biome> = {
  CORE: {
    id: "forest",
    nameEn: "Forest Island",
    nameTh: "เกาะป่าไม้",
    guardianEn: "Forest ranger",
    guardianTh: "เรนเจอร์ประจำป่า",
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
    build: {
      stone: "#f1e9cd",
      shade: "#c2b48a",
      light: "#fffaea",
      roof: "#f0a51e",
      roofShade: "#c47708",
      glow: "#ffe98a",
      ground: "#2f8f55",
      rock: "#93815f",
      rockShade: "#6d5e42",
    },
  },
  FUNCTIONAL: {
    id: "forge",
    nameEn: "Ice Island",
    nameTh: "เกาะน้ำแข็ง",
    guardianEn: "Ice guide",
    guardianTh: "ไกด์ประจำเกาะน้ำแข็ง",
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
    build: {
      stone: "#c9bab4",
      shade: "#8b7570",
      light: "#efe4df",
      roof: "#ff6a1f",
      roofShade: "#c93f08",
      glow: "#ffc24a",
      ground: "#5e2a1e",
      rock: "#80564c",
      rockShade: "#553530",
    },
  },
  MANAGERIAL: {
    id: "peaks",
    // the desert island (owner, 2026-12-18: Managerial took the desert with the pyramids)
    nameEn: "Desert Island",
    nameTh: "เกาะทะเลทราย",
    guardianEn: "Desert guide",
    guardianTh: "ไกด์ประจำทะเลทราย",
    main: "#b5650f",
    edge: "#7f4508",
    bright: "#ffd99a",
    deep: "#4a2a0a",
    wash: "#fdf7ec",
    tones: [
      { face: "#c27a1e", edge: "#8a520f", pale: "#fbeed6", paleEdge: "#efd3a3" },
      { face: "#d0892e", edge: "#94591a", pale: "#fcf1dc", paleEdge: "#f1d8ab" },
      { face: "#a8662a", edge: "#73441a", pale: "#f8ead8", paleEdge: "#e8cba5" },
    ],
    build: {
      stone: "#f1f2ff",
      shade: "#b3b7e6",
      light: "#ffffff",
      roof: "#e0409a",
      roofShade: "#a82672",
      glow: "#ffe08a",
      ground: "#8d8ad8",
      rock: "#7a75d2",
      rockShade: "#544fae",
    },
  },
};

/** The sign of an island: trees, buildings, a mountain. */
export function Emblem({ id, size = 24, className }: { id: Biome["id"]; size?: number; className?: string }) {
  const Icon = id === "forest" ? Trees : id === "forge" ? Snowflake : Pyramid;
  return <Icon size={size} className={className} aria-hidden strokeWidth={2.2} />;
}
