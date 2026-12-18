"use client";

/**
 * The parts of the charts that need Recharts (~100 KB of script). Nothing
 * imports this file directly: `index.tsx` loads it on demand, after the page
 * is on screen, so a page with a chart is not held up by the chart library.
 */

import {
  Cell,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { DonutSlice, RadarDatum } from "./index";

const LINE = 14;

/** Break a name into lines of about `max` letters. Thai has no spaces, so the words come from the browser. */
function wrapName(name: string, max: number) {
  const letters = (s: string) => s.replace(/\p{M}/gu, "").length;
  const words =
    "Segmenter" in Intl
      ? Array.from(new Intl.Segmenter("th", { granularity: "word" }).segment(name), (w) => w.segment)
      : name.split(/(?<= )/);
  const lines = [""];
  // a word longer than the room itself is cut, between whole Thai clusters
  const pieces = words.flatMap((w) =>
    letters(w) > max ? (w.match(new RegExp(`(?:\\P{M}\\p{M}*){1,${max}}`, "gu")) ?? [w]) : [w],
  );
  for (const word of pieces) {
    const at = lines.length - 1;
    if (lines[at] && letters((lines[at] + word).trimEnd()) > max) lines.push(word.trimStart());
    else lines[at] += word;
  }
  const full = lines.map((l) => l.trim()).filter(Boolean);
  return full.length > 3 ? [...full.slice(0, 2), `${full[2]}…`] : full;
}

/** A competency's name at the end of its spoke, wrapped to the room there is beside the chart. */
function SpokeName({
  x,
  y,
  cx,
  cy,
  textAnchor,
  payload,
}: {
  x: number;
  y: number;
  cx: number;
  cy: number;
  textAnchor: "start" | "middle" | "end";
  payload: { value: string };
}) {
  const room = textAnchor === "middle" ? cx * 1.3 : textAnchor === "end" ? x : cx * 2 - x;
  const lines = wrapName(payload.value, Math.max(6, Math.floor(room / 6.4)));
  // above the chart the lines grow upwards, below it downwards, beside it both ways
  const way = Math.hypot(x - cx, y - cy) ? (y - cy) / Math.hypot(x - cx, y - cy) : 0;
  const first = y + 4 + way * 4 - ((lines.length - 1) * LINE * (1 - way)) / 2;
  return (
    <text textAnchor={textAnchor} fill="#697077" fontSize={11}>
      {lines.map((line, i) => (
        <tspan key={i} x={x} y={first + i * LINE}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

export default function CompetencyRadarChart({
  data,
  height = 260,
  color = "#faa21b",
}: {
  data: RadarDatum[];
  height?: number;
  /** the category's own colour, as on its IDP island */
  color?: string;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data} outerRadius={height < 260 ? "58%" : "72%"}>
          <PolarGrid stroke="#dde1e6" />
          <PolarAngleAxis
            dataKey="skill"
            tick={(props) => <SpokeName key={props.index} {...props} />}
          />
          <PolarRadiusAxis domain={[0, 4]} tick={false} axisLine={false} />
          <Radar
            name="Expectation"
            dataKey="expectation"
            stroke="#c1c7cd"
            fill="#c1c7cd"
            fillOpacity={0.25}
          />
          <Radar
            name="Employee Skill Point"
            dataKey="actual"
            stroke={color}
            fill={color}
            fillOpacity={0.55}
          />
          <Tooltip
            contentStyle={{
              borderRadius: 10,
              border: "1px solid #dde1e6",
              fontSize: 12,
            }}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** The ring of a donut; the total in its middle is drawn by `Donut`. */
export function DonutRing({ data }: { data: DonutSlice[] }) {
  return (
  <ResponsiveContainer width="100%" height="100%">
    <PieChart>
      {/* recharts 2.x + React 19 never advances the mount animation, which
          leaves the sectors unrendered - draw them at their final value */}
      <Pie
        data={data}
        dataKey="value"
        innerRadius="62%"
        outerRadius="100%"
        paddingAngle={1}
        startAngle={90}
        endAngle={-270}
        stroke="none"
        isAnimationActive={false}
      >
        {data.map((d) => (
          <Cell key={d.name} fill={d.color} />
        ))}
      </Pie>
      <Tooltip
        contentStyle={{
          borderRadius: 10,
          border: "1px solid #dde1e6",
          fontSize: 12,
        }}
      />
    </PieChart>
  </ResponsiveContainer>
  );
}
