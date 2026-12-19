import { Pyramid, Snowflake, Trees } from "lucide-react";
import { BIOMES, type Biome } from "@/components/idp/biomes";
import type { CourseCategory } from "./model";

/**
 * How Learning looks: a walk, not a battle (owner, 2026-12-18). Each competency
 * group is a kind of walk in the light, flat style of a map in a guidebook: a
 * forest trail for Core, a walk through the city for Functional, the climb to a
 * summit for Managerial. Every course goes up its way to a flag.
 *
 * The groups are the islands of the plan (`BIOMES`), so Learning and the IDP
 * are one map.
 */
export const TRAILS: Record<CourseCategory, Biome> = BIOMES;

/** The trail a course is on, by its group. */
export const trailOf = (category: CourseCategory) => TRAILS[category];

/** The sign of a walk: trees, buildings, a mountain. */
export function TrailIcon({ id, size = 14, className }: { id: Biome["id"]; size?: number; className?: string }) {
  const Icon = id === "forest" ? Trees : id === "forge" ? Snowflake : Pyramid;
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

/**
 * The ground of the trail beside a lesson in its land's look (owner,
 * 2026-12-19: a desert course had a green map): Core a meadow, Functional
 * snow with pale pines, Managerial sand with palms.
 */
const LAND_GROUND = {
  forest: {},
  forge: { ground: "#eaf3fa", contour: "#d2e3f0", path: "#ffffff", pathEdge: "#cfdeeb", pathDash: "#a9bfd2", tree: "#6f9fc0", trunk: "#7d8d9c" },
  peaks: { ground: "#fbf1dc", contour: "#f0dcb2", path: "#fffaf0", pathEdge: "#e9d3a4", pathDash: "#d0b37a", tree: "#8aa94f", trunk: "#a47a4a" },
} as const;

export const mapOf = (land: Biome["id"]) => ({ ...MAP, ...LAND_GROUND[land] });
