import { memo, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Biome } from "./biomes";
import { FlagShape, type FlagKind } from "./StatusFlag";

type Build = Biome["build"];

/** One tower: a lit side, a shaded side, and a pointed roof or battlements. */
function Tower({ b, x, w, top, base = 152, roof = 0, snow, lit = true }: { b: Build; x: number; w: number; top: number; base?: number; roof?: number; snow?: boolean; lit?: boolean }) {
  const cx = x + w / 2;
  const eave = top - 3;
  return (
    <g>
      <rect x={x} y={top} width={w} height={base - top} fill={b.stone} />
      <rect x={x + w * 0.62} y={top} width={w * 0.38} height={base - top} fill={b.shade} />
      <rect x={x - 3} y={top - 3} width={w + 6} height={8} rx={1.5} fill={b.light} />
      <rect x={x + w * 0.62} y={top - 3} width={w * 0.38 + 3} height={8} rx={1.5} fill={b.stone} />
      {roof ? (
        <>
          <path d={`M${x - 8} ${eave} Q${cx - 4} ${eave - roof * 0.5} ${cx} ${eave - roof} Q${cx + 4} ${eave - roof * 0.5} ${x + w + 8} ${eave} Z`} fill={b.roof} />
          <path d={`M${cx} ${eave - roof} Q${cx + 4} ${eave - roof * 0.5} ${x + w + 8} ${eave} L${cx + 2} ${eave} Z`} fill={b.roofShade} />
          {snow ? (
            <path d={`M${cx} ${eave - roof} L${cx - w * 0.2} ${eave - roof * 0.55} L${cx - 1} ${eave - roof * 0.62} L${cx + w * 0.17} ${eave - roof * 0.55} Z`} fill="#fff" />
          ) : null}
          <circle cx={cx} cy={eave - roof} r={2.6} fill={b.glow} />
        </>
      ) : (
        [0, 1, 2].map((i) => <rect key={i} x={x - 3 + ((w + 6 - 7) / 2) * i} y={top - 10} width={7} height={8} fill={b.light} />)
      )}
      <path
        d={`M${cx - 4} ${top + 25} V${top + 15} a4 4 0 0 1 8 0 V${top + 25} Z`}
        fill={lit ? b.glow : "#2b2b3a"}
        className="keep-window"
      />
    </g>
  );
}

function Wall({ b, x, w, top }: { b: Build; x: number; w: number; top: number }) {
  const n = Math.round(w / 15);
  return (
    <g>
      <rect x={x} y={top} width={w} height={152 - top} fill={b.stone} />
      <rect x={x} y={top + 8} width={w} height={4} fill={b.shade} opacity=".6" />
      {Array.from({ length: n }, (_, i) => (
        <rect key={i} x={x + (w / n) * i + 1.5} y={top - 7} width={w / n - 5} height={8} fill={b.light} />
      ))}
      <path d={`M${x + 12} ${top + 24} h12 M${x + w - 26} ${top + 32} h12 M${x + 20} ${top + 38} h9`} stroke={b.shade} strokeWidth="3" opacity=".7" />
    </g>
  );
}

function Gate({ b, cx = 100, w = 34, h = 40, open }: { b: Build; cx?: number; w?: number; h?: number; open: boolean }) {
  const arch = (pad: number) =>
    `M${cx - w / 2 - pad} 152 V${152 - h + w / 2} a${w / 2 + pad} ${w / 2 + pad} 0 0 1 ${w + pad * 2} 0 V152 Z`;
  return (
    <g>
      <path d={arch(5)} fill={b.light} />
      <path d={arch(0)} fill={open ? b.glow : "#1d1a26"} />
      {open ? <path d={arch(-6)} fill="#fff" opacity=".55" className="keep-window" /> : null}
      {open ? null : (
        <path
          d={[-9, 0, 9].map((d) => `M${cx + d} ${152 - h + 6} V152`).join(" ") + ` M${cx - w / 2} ${152 - h * 0.35} H${cx + w / 2} M${cx - w / 2} ${152 - h * 0.62} H${cx + w / 2}`}
          stroke="#6f6a80"
          strokeWidth="3"
        />
      )}
    </g>
  );
}

/** What grows, smokes or glitters around a building in that land. */
function Around({ id }: { id: Biome["id"] }) {
  if (id === "forest")
    return (
      <g>
        {[[22, 150, 14], [38, 156, 11], [170, 150, 15], [154, 157, 11], [184, 158, 9]].map(([x, y, r]) => (
          <g key={x}>
            <circle cx={x} cy={y} r={r} fill="#1e8a50" />
            <circle cx={x! - r! * 0.3} cy={y! - r! * 0.35} r={r! * 0.5} fill="#54c57d" />
          </g>
        ))}
        <path d="M60 152 C56 136 66 130 62 112 M140 152 C146 138 136 130 142 116" stroke="#2f9a5b" strokeWidth="3.500" fill="none" strokeLinecap="round" />
      </g>
    );
  if (id === "forge")
    return (
      <g>
        <path d="M14 158 L22 128 L30 144 L38 158 Z M162 158 L172 134 L180 146 L188 158 Z" fill="#3d1714" />
        <path d="M22 158 L24 144 L28 158 Z M172 158 L174 146 L178 158 Z" fill="#ff8a2a" />
        <path d="M40 160 C70 154 82 166 110 159 C130 154 150 164 166 160 L160 168 C130 172 70 172 44 168 Z" fill="#ff9a30" />
      </g>
    );
  return (
    <g>
      <path d="M16 158 L13 138 L22 120 L31 138 L28 158 Z M172 158 L168 136 L178 116 L188 138 L184 158 Z" fill="#a9dcff" />
      <path d="M22 120 L31 138 L28 158 L22 158 Z M178 116 L188 138 L184 158 L178 158 Z" fill="#6aa9f4" />
      <path d="M30 158 C60 150 82 162 104 157 C130 151 150 161 172 157 L176 168 H26 Z" fill="#fff" />
    </g>
  );
}

/**
 * A stronghold of the plan. Three shapes (a castle, a high tower, a dungeon in
 * the rock) in the stone of three lands.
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
  /** there is a way in: the gate stands open and the windows are lit */
  open: boolean;
  /** how it stands, on the highest tower */
  flag: FlagKind;
  className?: string;
}) {
  const b = biome.build;
  const snow = biome.id === "peaks";
  const lit = open || kind === "held";
  const t = (x: number, w: number, top: number, roof = 0, base?: number) => <Tower b={b} x={x} w={w} top={top} roof={roof} base={base} snow={snow} lit={lit} />;
  let body: ReactNode;
  let flag: [number, number];
  if (shape % 3 === 0) {
    flag = [100, 10];
    body = (
      <>
        {t(60, 22, 66, 32)}
        {t(118, 22, 66, 32)}
        {t(80, 40, 52, 44)}
        <Wall b={b} x={44} w={112} top={108} />
        {t(30, 28, 88, 34)}
        {t(142, 28, 88, 34)}
      </>
    );
  } else if (shape % 3 === 1) {
    flag = [100, -2];
    body = (
      <>
        {t(46, 24, 96, 28)}
        {t(76, 48, 46, 50)}
        <rect x="70" y="84" width="60" height="7" rx="2" fill={b.light} />
        <path d="M124 70 h18 v26 l-9 10 l-9 -10 Z" fill={b.shade} />
        <path d="M120 70 L133 46 L146 70 Z" fill={b.roof} />
        {t(132, 24, 112)}
        <Wall b={b} x={54} w={92} top={120} />
      </>
    );
  } else {
    flag = [131, 26];
    body = (
      <>
        {t(118, 26, 58, 34, 100)}
        {t(58, 22, 80, 0, 110)}
        <path d="M22 156 L34 118 L50 104 L62 82 L84 92 L104 76 L128 90 L146 84 L160 112 L172 126 L182 156 Z" fill={b.rockShade} />
        <path d="M22 156 L34 118 L50 104 L62 82 L74 110 L58 130 L64 156 Z" fill={b.rock} />
        <path d="M104 76 L128 90 L134 112 L112 104 Z" fill={b.rock} />
        <g>
          <rect x="66" y="112" width="10" height="42" fill={b.light} />
          <rect x="124" y="112" width="10" height="42" fill={b.light} />
          <path d="M62 112 h18 l-3 -7 h-12 Z M120 112 h18 l-3 -7 h-12 Z" fill={b.light} />
          <circle cx="71" cy="99" r="6" fill={lit ? b.glow : "#4a4758"} className="keep-window" />
          <circle cx="129" cy="99" r="6" fill={lit ? b.glow : "#4a4758"} className="keep-window" />
        </g>
      </>
    );
  }
  return (
    <svg viewBox="0 -38 200 212" aria-hidden className={cn("block overflow-visible", className)}>
      <ellipse cx="100" cy="160" rx="96" ry="13" fill="#000" opacity=".22" />
      <ellipse cx="100" cy="155" rx="90" ry="13" fill={b.ground} />
      <g transform={`translate(${flag[0]} ${flag[1]})`}>
        <FlagShape kind={kind} biome={biome} />
      </g>
      {body}
      <Gate b={b} open={lit} w={shape % 3 === 2 ? 40 : 32} h={shape % 3 === 2 ? 46 : shape % 3 === 1 ? 36 : 40} />
      <Around id={biome.id} />
    </svg>
  );
});

/** The one that waits at the end. It is never killed: beaten, it falls asleep. */
export const GuardianArt = memo(function GuardianArt({ id, asleep, className }: { id: Biome["id"]; asleep: boolean; className?: string }) {
  const eye = (cx: number, cy: number, glow: string, r = 8) =>
    asleep ? (
      <path d={`M${cx - r} ${cy} q${r} ${r} ${r * 2} 0`} stroke="#1c1722" strokeWidth="4" fill="none" strokeLinecap="round" />
    ) : (
      <g className="guardian-eye">
        <circle cx={cx} cy={cy} r={r * 1.9} fill={glow} opacity=".28" />
        <circle cx={cx} cy={cy} r={r} fill={glow} />
        <circle cx={cx + 1} cy={cy} r={r * 0.4} fill="#fff" />
      </g>
    );
  return (
    <svg viewBox="0 0 220 200" aria-hidden className={cn("block overflow-visible", className)}>
      <ellipse cx="110" cy="190" rx="78" ry="9" fill="#000" opacity=".25" />
      {id === "forest" ? (
        <>
          <path d="M78 62 C60 48 58 30 42 24 M66 46 C54 46 46 52 34 48 M62 34 C62 22 70 16 68 6 M142 62 C160 48 162 30 178 24 M154 46 C166 46 174 52 186 48 M158 34 C158 22 150 16 152 6" stroke="#8a6436" strokeWidth="9" strokeLinecap="round" fill="none" />
          {[[38, 20, 13], [30, 48, 11], [68, 6, 11], [182, 20, 13], [190, 48, 11], [152, 6, 11]].map(([x, y, r]) => (
            <g key={`${x}`}>
              <circle cx={x} cy={y} r={r} fill="#2fa561" />
              <circle cx={x! - 3} cy={y! - 4} r={r! * 0.5} fill="#7be09a" />
            </g>
          ))}
          <path d="M52 188 C40 140 50 84 76 62 C96 48 124 48 144 62 C170 84 180 140 168 188 C150 180 140 192 126 186 C114 180 104 192 92 186 C78 180 68 192 52 188 Z" fill="#7a5730" />
          <path d="M112 52 C126 52 136 56 144 62 C170 84 180 140 168 188 C150 180 140 192 126 186 C136 150 134 90 112 52 Z" fill="#5f4224" />
          <path d="M70 112 C64 136 66 156 72 172 M150 112 C156 136 154 156 148 172 M110 150 V176" stroke="#4b331b" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M62 84 C78 70 98 74 106 86 C96 92 74 94 62 84 Z M158 84 C142 70 122 74 114 86 C124 92 146 94 158 84 Z" fill="#3f9f5f" />
          {eye(86, 104, "#ffe45c")}
          {eye(134, 104, "#ffe45c")}
          <path d="M84 130 C98 144 122 144 136 130 C130 156 90 156 84 130 Z" fill="#e8dcb9" />
          <path d="M92 138 C102 146 118 146 128 138" stroke="#b9a877" strokeWidth="3" fill="none" />
          <path d="M60 64 C70 52 84 50 92 56 C84 64 72 70 60 64 Z" fill="#57c877" />
        </>
      ) : id === "forge" ? (
        <>
          <path d="M34 96 L22 120 L28 160 L50 168 L60 140 L54 104 Z M186 96 L198 120 L192 160 L170 168 L160 140 L166 104 Z" fill="#513d3c" />
          <path d="M36 108 L44 128 L38 150" stroke="#ff9a30" strokeWidth="4" fill="none" />
          <path d="M184 108 L176 128 L182 150" stroke="#ff9a30" strokeWidth="4" fill="none" />
          <path d="M48 92 L70 66 L150 66 L172 92 L164 162 L140 184 L80 184 L56 162 Z" fill="#6b5450" />
          <path d="M110 66 L150 66 L172 92 L164 162 L140 184 L118 184 L130 130 Z" fill="#4f3c3a" />
          <path d="M110 118 L96 136 L108 146 L98 170 M110 118 L128 132 L122 152" stroke="#ffae3a" strokeWidth="6" strokeLinejoin="round" fill="none" className={asleep ? undefined : "guardian-glow"} />
          <circle cx="110" cy="122" r="15" fill={asleep ? "#7c5a4e" : "#ffc24a"} />
          <circle cx="110" cy="122" r="8" fill={asleep ? "#5f443c" : "#fff0b0"} />
          <path d="M66 30 L92 14 L128 14 L154 30 L158 66 L136 84 L84 84 L62 66 Z" fill="#7d6460" />
          <path d="M110 14 L128 14 L154 30 L158 66 L136 84 L116 84 L126 50 Z" fill="#5e4946" />
          <path d="M72 40 H148 L142 50 H78 Z" fill="#3a2a2a" />
          {eye(90, 54, "#ff9a2e")}
          {eye(130, 54, "#ff9a2e")}
          <path d="M92 72 H128" stroke="#2d2020" strokeWidth="5" strokeLinecap="round" />
          <path d="M26 86 l14 -18 l22 2 l8 18 l-16 14 l-20 -2 Z M194 86 l-14 -18 l-22 2 l-8 18 l16 14 l20 -2 Z" fill="#8c716b" />
          <path d="M84 14 L90 0 L98 13 Z M122 13 L130 0 L136 14 Z" fill="#ff8a2a" />
        </>
      ) : (
        <>
          <path d="M42 96 C18 112 16 154 36 180 C52 168 60 140 60 112 Z M178 96 C202 112 204 154 184 180 C168 168 160 140 160 112 Z" fill="#8f97dd" />
          <path d="M110 44 C152 44 174 78 174 120 C174 162 148 190 110 190 C72 190 46 162 46 120 C46 78 68 44 110 44 Z" fill="#eef0ff" />
          <path d="M110 44 C152 44 174 78 174 120 C174 162 148 190 110 190 C140 160 146 90 110 44 Z" fill="#cfd4f7" />
          <path d="M54 66 L46 34 L80 52 Z M166 66 L174 34 L140 52 Z" fill="#b5bcf0" />
          <path d="M80 138 l8 9 l8 -9 M104 138 l8 9 l8 -9 M128 138 l8 9 l8 -9 M92 156 l8 9 l8 -9 M116 156 l8 9 l8 -9" stroke="#a6aeea" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="86" cy="94" r="24" fill="#fff" />
          <circle cx="134" cy="94" r="24" fill="#fff" />
          {eye(86, 94, "#5f7bff", 10)}
          {eye(134, 94, "#5f7bff", 10)}
          <path d="M102 104 L118 104 L110 122 Z" fill="#ffb833" />
          <path d="M76 40 L72 10 L92 24 L110 2 L128 24 L148 10 L144 40 Z" fill="#ffc933" />
          <path d="M110 2 L128 24 L148 10 L144 40 H112 Z" fill="#e6a512" />
          <circle cx="110" cy="28" r="5" fill="#ff5f8f" />
          <path d="M88 188 l-4 8 M98 190 v8 M122 190 v8 M132 188 l4 8" stroke="#ffb833" strokeWidth="5" strokeLinecap="round" />
        </>
      )}
      {asleep ? (
        <g fill="#fff" fontWeight="800" className="guardian-zz">
          <text x="172" y="52" fontSize="20">z</text>
          <text x="186" y="34" fontSize="26">z</text>
        </g>
      ) : null}
    </svg>
  );
});
