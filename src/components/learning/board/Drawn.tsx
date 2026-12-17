import { memo } from "react";
import { LINE, MARK_ALPHA, pathOf, type Item, type Paper } from "./model";
import { CUT, stickerOf } from "./stickers";

export function StickerArt({ id }: { id: string }) {
  const { parts } = stickerOf(id);
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {parts.map((p, n) => (
        <path key={n} d={p.d} fill="none" stroke="#fff" strokeWidth={CUT + (p.w ?? 0)} />
      ))}
      {parts.map((p, n) => (
        <path key={n} d={p.d} fill={p.fill ?? "none"} stroke={p.line ?? "none"} strokeWidth={p.w} />
      ))}
    </g>
  );
}

/** One thing on the page. All of it is lines and shapes, so no zoom shows pixels. */
export const Drawn = memo(function Drawn({ i }: { i: Item }) {
  if (i.k === "sticker") {
    return (
      <g transform={`translate(${i.x} ${i.y}) scale(${i.w / 100})`} style={{ filter: "drop-shadow(0 1.5px 1.5px rgba(16,24,40,.28))" }}>
        <StickerArt id={i.n} />
      </g>
    );
  }
  if (i.k === "text") {
    return (
      <text fontSize={i.s} fontWeight={500} fill={i.c} style={{ whiteSpace: "pre" }}>
        {i.t.split("\n").map((line, n) => (
          <tspan key={n} x={i.x} y={i.y + i.s * (1.1 + n * LINE)}>
            {line || " "}
          </tspan>
        ))}
      </text>
    );
  }
  if (i.k === "brush") return <path d={pathOf(i)} fill={i.c} />;
  return (
    <path
      d={pathOf(i)}
      fill="none"
      stroke={i.c}
      strokeWidth={i.w}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={i.k === "mark" ? { mixBlendMode: "multiply", opacity: MARK_ALPHA } : undefined}
    />
  );
});

/** The marks on plain paper, every 50 units. */
export const Ruling = memo(function Ruling({ paper, id }: { paper: Paper; id: string }) {
  if (paper === "plain") return null;
  return (
    <>
      <defs>
        <pattern id={id} x={paper === "dots" ? 25 : 0} y={paper === "dots" ? 25 : 0} width="50" height="50" patternUnits="userSpaceOnUse">
          {paper === "dots" ? (
            <circle cx="25" cy="25" r="1.700" fill="#b9c2d0" />
          ) : (
            <path d={paper === "grid" ? "M0 49.500H50M49.500 0V50" : "M0 49.500H50"} stroke="#dfe5ee" strokeWidth="1.500" />
          )}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </>
  );
});
