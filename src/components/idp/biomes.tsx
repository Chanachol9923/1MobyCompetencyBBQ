import type { CourseCategory } from "@/components/learning/model";
import type { Tone } from "@/components/learning/journey/JourneyTrail";

/**
 * The three lands of the development plan. A competency group is a place with
 * its own light, ground and buildings, so which one is open is felt before it
 * is read: a green forest for Core, a burning forge for Functional, snowy
 * peaks under a night sky for Managerial.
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
    nameEn: "Heartwood Vale",
    nameTh: "พงไพรแห่งหัวใจ",
    guardianEn: "Elder of the Wood",
    guardianTh: "ผู้เฒ่าแห่งพงไพร",
    main: "#0f7a43",
    edge: "#08552d",
    bright: "#5be08e",
    deep: "#0b3327",
    wash: "#f0faf3",
    tones: [
      { face: "#1a9a55", edge: "#0d6a38", pale: "#d8f5db", paleEdge: "#a9e5bb" },
      { face: "#0d8a86", edge: "#075f5c", pale: "#d3f3f1", paleEdge: "#a3e0dc" },
      { face: "#6d8f12", edge: "#4a630a", pale: "#ecf5d0", paleEdge: "#d3e59c" },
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
    nameEn: "Ember Forge",
    nameTh: "แดนหลอมเพลิง",
    guardianEn: "Golem of the Forge",
    guardianTh: "โกเลมแห่งเตาหลอม",
    main: "#c23a0c",
    edge: "#882405",
    bright: "#ffb03a",
    deep: "#2b0d0c",
    wash: "#fff5ef",
    tones: [
      { face: "#d4480f", edge: "#962c06", pale: "#ffe4d9", paleEdge: "#ffc3a6" },
      { face: "#b07a00", edge: "#7a5400", pale: "#fff0c9", paleEdge: "#f7d98a" },
      { face: "#a62a3a", edge: "#741827", pale: "#fbdde1", paleEdge: "#f0b1ba" },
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
    nameEn: "Skycrown Peaks",
    nameTh: "ยอดเขามงกุฎฟ้า",
    guardianEn: "Sage of the Summit",
    guardianTh: "ปราชญ์แห่งยอดเขา",
    main: "#5b45c9",
    edge: "#3d2c94",
    bright: "#b9c6ff",
    deep: "#17153f",
    wash: "#f5f3ff",
    tones: [
      { face: "#6650d8", edge: "#4533a1", pale: "#e6e1ff", paleEdge: "#c6bcfa" },
      { face: "#2f74d0", edge: "#1c5099", pale: "#dceaff", paleEdge: "#b3d0f8" },
      { face: "#a63fb0", edge: "#752a7d", pale: "#f6dff8", paleEdge: "#e4b4e9" },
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

/** The sign of a land: a leaf with a heart in it, a gear with a hammer, a crown. */
export function Emblem({ id, size = 24, className }: { id: Biome["id"]; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden fill="currentColor">
      {id === "forest" ? (
        <path
          fillRule="evenodd"
          d="M12 1.5c5.6 3 8.3 7 8.3 11.2 0 4.3-3 7.5-7.3 8V23h-2v-2.3c-4.3-.5-7.300-3.700-7.300-8C3.700 8.500 6.400 4.500 12 1.500Zm0 16.200 3.900-3.900a2.500 2.500 0 0 0-3.500-3.600l-.4.4-.4-.4a2.500 2.500 0 0 0-3.500 3.600L12 17.700Z"
        />
      ) : id === "forge" ? (
        <path
          fillRule="evenodd"
          d="m10.300 1.500-.5 2.700-1.700.7-2.300-1.600L3.300 5.800l1.600 2.300-.7 1.700-2.700.5v3.400l2.700.5.7 1.700-1.600 2.300 2.500 2.500 2.300-1.600 1.700.7.5 2.700h3.400l.5-2.700 1.700-.7 2.300 1.600 2.500-2.500-1.600-2.300.7-1.700 2.700-.5v-3.400l-2.700-.5-.7-1.700 1.600-2.300-2.500-2.500-2.300 1.600-1.700-.7-.5-2.700h-3.400ZM7.200 8.200h8.200c.9 0 1.600.5 2 1.300l.6 1.300h-3.800v1h-1v5.400h-2.600v-5.400h-1v-1H7.200V8.200Z"
        />
      ) : (
        <path d="M3 18.500h18V21H3v-2.500ZM2 6.200l5.300 4.200L12 3l4.700 7.400L22 6.200 20.300 17H3.700L2 6.200Z" />
      )}
    </svg>
  );
}
