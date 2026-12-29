"use client";

import { Caption, COLORS, DiagramFrame, Label, Part } from "@/components/diagrams/primitives";

// ---------------------------------------------------------------------------
// Fluid mosaic membrane
// ---------------------------------------------------------------------------

const MEMBRANE_LEFT = 40;
const MEMBRANE_RIGHT = 480;
const OUTER_HEAD_Y = 132;
const INNER_HEAD_Y = 208;
const HEAD_R = 6;
const SPACING = 14;
// x ranges where a protein sits instead of phospholipids
const GAPS: [number, number][] = [
  [138, 196], // channel protein
  [292, 348], // carrier protein
  [398, 436], // glycoprotein (outer half only)
];

// Leaves a little space either side of each protein so heads don't overlap it.
function inGap(x: number, includeOuterOnlyGaps: boolean) {
  return GAPS.some(([a, b], i) => (includeOuterOnlyGaps || i !== 2) && x > a - 6 && x < b + 6);
}

function Phospholipid({ x, y, flip }: { x: number; y: number; flip: boolean }) {
  const dir = flip ? -1 : 1;
  const tailStart = y + dir * HEAD_R;
  const tailEnd = y + dir * 30;
  return (
    <g>
      <Part id="hydrophobic-tail">
        <path
          d={`M ${x - 2.5} ${tailStart} q ${-2} ${dir * 8} 0 ${dir * 12} t 0 ${(tailEnd - tailStart - dir * 12)}`}
          fill="none"
          stroke={COLORS.tail}
          strokeWidth={1.4}
        />
        <path
          d={`M ${x + 2.5} ${tailStart} q ${2} ${dir * 8} 0 ${dir * 12} t 0 ${(tailEnd - tailStart - dir * 12)}`}
          fill="none"
          stroke={COLORS.tail}
          strokeWidth={1.4}
        />
      </Part>
      <Part id="hydrophilic-head">
        <circle cx={x} cy={y} r={HEAD_R} fill={COLORS.head} />
      </Part>
    </g>
  );
}

export function CellMembraneDiagram({ highlight }: { highlight: string[] }) {
  const outer: number[] = [];
  const inner: number[] = [];
  for (let x = MEMBRANE_LEFT; x <= MEMBRANE_RIGHT; x += SPACING) {
    if (!inGap(x, true)) outer.push(x);
    if (!inGap(x, false)) inner.push(x);
  }

  return (
    <DiagramFrame title="Fluid mosaic model of the cell membrane" highlight={highlight}>
      <text x={30} y={40} fontSize={11} fill={COLORS.label} opacity={0.8}>Outside the cell</text>
      <text x={30} y={268} fontSize={11} fill={COLORS.label} opacity={0.8}>Inside the cell (cytoplasm)</text>

      <Part id="phospholipid-bilayer">
        {outer.map((x) => (
          <Phospholipid key={`o${x}`} x={x} y={OUTER_HEAD_Y} flip={false} />
        ))}
        {inner.map((x) => (
          <Phospholipid key={`i${x}`} x={x} y={INNER_HEAD_Y} flip />
        ))}
      </Part>

      <Part id="cholesterol">
        {[96, 250, 376].map((x) => (
          <rect key={x} x={x - 3.5} y={150} width={7} height={22} rx={3.5} fill={COLORS.golgi} fillOpacity={0.85} />
        ))}
      </Part>

      <Part id="channel-protein">
        <path d="M 142 116 h 16 q 6 0 6 6 v 96 q 0 6 -6 6 h -16 q -6 0 -6 -6 v -96 q 0 -6 6 -6 z" fill={COLORS.protein} stroke={COLORS.proteinStroke} strokeWidth={1.5} />
        <path d="M 176 116 h 16 q 6 0 6 6 v 96 q 0 6 -6 6 h -16 q -6 0 -6 -6 v -96 q 0 -6 6 -6 z" fill={COLORS.protein} stroke={COLORS.proteinStroke} strokeWidth={1.5} />
      </Part>

      <Part id="carrier-protein">
        <path
          d="M 296 128 C 292 108 318 104 320 116 C 322 104 350 106 346 128 L 348 212 C 352 232 326 236 320 222 C 314 236 288 232 294 212 Z"
          fill={COLORS.protein}
          stroke={COLORS.proteinStroke}
          strokeWidth={1.5}
        />
      </Part>

      <Part id="glycoprotein">
        <path d="M 402 124 q 0 -8 8 -8 h 18 q 8 0 8 8 v 44 q 0 8 -8 8 h -18 q -8 0 -8 -8 z" fill={COLORS.protein} stroke={COLORS.proteinStroke} strokeWidth={1.5} />
        <path d="M 419 116 v -16 m 0 0 l -10 -12 m 10 12 l 10 -12 m -20 0 l -6 -10 m 26 10 l 6 -10" fill="none" stroke={COLORS.chloroStroke} strokeWidth={2} strokeLinecap="round" />
        {[[409, 88], [429, 88], [403, 78], [435, 78], [419, 100]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={3} fill={COLORS.chloroStroke} />
        ))}
      </Part>

      <Part id="glycolipid">
        <circle cx={250} cy={OUTER_HEAD_Y} r={HEAD_R + 1} fill={COLORS.head} stroke={COLORS.chloroStroke} strokeWidth={1.5} />
        <path d="M 250 125 v -14 l -7 -9 m 7 9 l 7 -9" fill="none" stroke={COLORS.chloroStroke} strokeWidth={2} strokeLinecap="round" />
        {[[250, 111], [243, 102], [257, 102]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={3} fill={COLORS.chloroStroke} />
        ))}
      </Part>

      {/* Labels above the membrane */}
      <Label part="channel-protein" text="Channel protein" x={167} y={40} toX={167} toY={114} anchor="middle" />
      <Label part="glycolipid" text="Glycolipid" x={250} y={60} toX={250} toY={98} anchor="middle" />
      <Label part="glycoprotein" text="Glycoprotein" x={440} y={40} toX={422} toY={76} anchor="middle" />

      {/* Labels below the membrane */}
      <Label part="hydrophilic-head" text="Hydrophilic head" x={70} y={300} toX={68} toY={212} anchor="middle" />
      <Label part="cholesterol" text="Cholesterol" x={250} y={300} toX={250} toY={172} anchor="middle" />
      <Label part="carrier-protein" text="Carrier protein" x={340} y={300} toX={322} toY={230} anchor="middle" />
      <Label part="hydrophobic-tail" text="Hydrophobic tails" x={450} y={300} toX={452} toY={190} anchor="middle" />

      <Label part="phospholipid-bilayer" text="Phospholipid bilayer" x={78} y={92} toX={62} toY={168} anchor="middle" />
    </DiagramFrame>
  );
}

// ---------------------------------------------------------------------------
// Enzyme action
// ---------------------------------------------------------------------------

// The enzyme as a rounded blob with the active site as a notch in the top.
// `fit` narrows the notch slightly to show induced fit around the substrate.
function enzymePath(cx: number, cy: number, fit = 0) {
  const top = cy - 34;
  const notch = 15 - fit;
  return [
    `M ${cx - 58} ${cy + 6}`,
    `C ${cx - 62} ${cy - 30} ${cx - 40} ${top} ${cx - notch - 10} ${top}`,
    `L ${cx - notch} ${top}`,
    `L ${cx - notch + 3} ${top + 20}`,
    `Q ${cx} ${top + 26} ${cx + notch - 3} ${top + 20}`,
    `L ${cx + notch} ${top}`,
    `L ${cx + notch + 10} ${top}`,
    `C ${cx + 40} ${top} ${cx + 62} ${cy - 30} ${cx + 58} ${cy + 6}`,
    `C ${cx + 54} ${cy + 40} ${cx - 54} ${cy + 40} ${cx - 58} ${cy + 6}`,
    "Z",
  ].join(" ");
}

function substratePath(cx: number, bottom: number, half: "both" | "left" | "right" = "both") {
  // A wedge whose lower end is complementary to the active site.
  const left = `M ${cx - 16} ${bottom - 36} L ${cx - 12} ${bottom - 18} L ${cx - 9} ${bottom - 1} Q ${cx - 4} ${bottom + 2} ${cx} ${bottom + 2}`;
  if (half === "left") return `${left} L ${cx} ${bottom - 36} Z`;
  const right = `M ${cx} ${bottom + 2} Q ${cx + 4} ${bottom + 2} ${cx + 9} ${bottom - 1} L ${cx + 12} ${bottom - 18} L ${cx + 16} ${bottom - 36} L ${cx} ${bottom - 36} Z`;
  if (half === "right") return right;
  return `M ${cx - 16} ${bottom - 36} L ${cx - 12} ${bottom - 18} L ${cx - 9} ${bottom - 1} Q ${cx} ${bottom + 4} ${cx + 9} ${bottom - 1} L ${cx + 12} ${bottom - 18} L ${cx + 16} ${bottom - 36} Z`;
}

export function EnzymeDiagram({ highlight }: { highlight: string[] }) {
  const cy = 190;
  const panels = [95, 260, 425];
  const siteBottom = cy - 34 + 23;
  const subFill = COLORS.golgi;

  return (
    <DiagramFrame title="Enzyme action, induced fit model" highlight={highlight}>
      {/* Arrows between stages */}
      {[177, 342].map((x) => (
        <path key={x} d={`M ${x - 12} ${cy} h 24`} stroke={COLORS.label} strokeWidth={1.8} markerEnd="url(#dg-arrow)" style={{ color: COLORS.label }} />
      ))}

      {/* 1: enzyme and substrate apart */}
      <Part id="enzyme">
        <path d={enzymePath(panels[0], cy)} fill={COLORS.protein} stroke={COLORS.proteinStroke} strokeWidth={1.8} />
      </Part>
      <Part id="active-site">
        <path
          d={`M ${panels[0] - 15} ${cy - 34} L ${panels[0] - 12} ${cy - 14} Q ${panels[0]} ${cy - 8} ${panels[0] + 12} ${cy - 14} L ${panels[0] + 15} ${cy - 34}`}
          fill="none"
          stroke={COLORS.glow}
          strokeWidth={2.4}
          strokeDasharray="4 3"
        />
      </Part>
      <Part id="substrate">
        <path d={substratePath(panels[0], siteBottom - 52)} fill={subFill} />
      </Part>

      {/* 2: enzyme-substrate complex */}
      <Part id="es-complex">
        <path d={enzymePath(panels[1], cy, 3)} fill={COLORS.protein} stroke={COLORS.proteinStroke} strokeWidth={1.8} />
        <path d={substratePath(panels[1], siteBottom)} fill={subFill} />
      </Part>

      {/* 3: products released, enzyme unchanged */}
      <Part id="enzyme">
        <path d={enzymePath(panels[2], cy)} fill={COLORS.protein} stroke={COLORS.proteinStroke} strokeWidth={1.8} />
      </Part>
      <Part id="products">
        <g transform={`translate(-14 -44) rotate(-18 ${panels[2] - 8} ${siteBottom - 18})`}>
          <path d={substratePath(panels[2], siteBottom, "left")} fill={subFill} />
        </g>
        <g transform={`translate(14 -44) rotate(18 ${panels[2] + 8} ${siteBottom - 18})`}>
          <path d={substratePath(panels[2], siteBottom, "right")} fill={subFill} />
        </g>
      </Part>

      <Label part="substrate" text="Substrate" x={40} y={70} toX={panels[0] - 6} toY={siteBottom - 70} anchor="middle" />
      <Label part="active-site" text="Active site" x={160} y={124} toX={panels[0] + 13} toY={cy - 26} anchor="middle" />
      <Label part="enzyme" text="Enzyme" x={panels[0]} y={262} toX={panels[0]} toY={cy + 24} anchor="middle" />
      <Label part="es-complex" text="Enzyme-substrate complex" x={panels[1]} y={262} toX={panels[1]} toY={cy + 24} anchor="middle" />
      <Label part="products" text="Products" x={panels[2]} y={70} toX={panels[2] - 22} toY={siteBottom - 72} anchor="middle" />

      <Caption x={panels[0]} y={290} text="1. Substrate collides with" />
      <Caption x={panels[0]} y={303} text="the active site" />
      <Caption x={panels[1]} y={290} text="2. Active site moulds" part="es-complex" />
      <Caption x={panels[1]} y={303} text="around it (induced fit)" part="es-complex" />
      <Caption x={panels[2]} y={290} text="3. Products released," part="products" />
      <Caption x={panels[2]} y={303} text="enzyme unchanged" part="products" />
    </DiagramFrame>
  );
}

// ---------------------------------------------------------------------------
// DNA structure
// ---------------------------------------------------------------------------

const BASE_COLORS: Record<string, string> = {
  A: "oklch(0.72 0.16 150)",
  T: "oklch(0.7 0.17 30)",
  G: "oklch(0.68 0.15 250)",
  C: "oklch(0.83 0.14 90)",
};
const PAIRS: [string, string][] = [
  ["A", "T"],
  ["C", "G"],
  ["T", "A"],
  ["G", "C"],
  ["A", "T"],
];

function Pentagon({ cx, cy, r = 11 }: { cx: number; cy: number; r?: number }) {
  const pts = Array.from({ length: 5 }, (_, i) => {
    const a = (-90 + i * 72) * (Math.PI / 180);
    return `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
  }).join(" ");
  return <polygon points={pts} fill={COLORS.sugar} fillOpacity={0.3} stroke={COLORS.sugar} strokeWidth={1.6} />;
}

export function DnaDiagram({ highlight }: { highlight: string[] }) {
  const leftX = 212;
  const rightX = 332;
  const ys = [62, 110, 158, 206, 254];

  return (
    <DiagramFrame title="Structure of DNA" highlight={highlight}>
      {/* Backbones */}
      <Part id="backbone">
        <line x1={leftX} y1={40} x2={leftX} y2={282} stroke={COLORS.outline} strokeWidth={2} />
        <line x1={rightX} y1={40} x2={rightX} y2={282} stroke={COLORS.outline} strokeWidth={2} />
      </Part>
      <Part id="phosphate">
        {[...ys.map((y) => y - 24), ys[ys.length - 1] + 24].map((y) => (
          <g key={y}>
            <circle cx={leftX} cy={y} r={7} fill={COLORS.lysosome} fillOpacity={0.4} stroke={COLORS.lysosome} strokeWidth={1.5} />
            <circle cx={rightX} cy={y} r={7} fill={COLORS.lysosome} fillOpacity={0.4} stroke={COLORS.lysosome} strokeWidth={1.5} />
          </g>
        ))}
      </Part>
      <Part id="deoxyribose">
        {ys.map((y) => (
          <g key={y}>
            <Pentagon cx={leftX} cy={y} />
            <Pentagon cx={rightX} cy={y} />
          </g>
        ))}
      </Part>

      {/* Bases and hydrogen bonds */}
      {PAIRS.map(([l, r], i) => {
        const y = ys[i];
        const bonds = l === "A" || l === "T" ? 2 : 3;
        return (
          <g key={i}>
            <Part id="bases">
              <rect x={leftX + 12} y={y - 9} width={40} height={18} rx={3} fill={BASE_COLORS[l]} fillOpacity={0.85} />
              <rect x={rightX - 52} y={y - 9} width={40} height={18} rx={3} fill={BASE_COLORS[r]} fillOpacity={0.85} />
              <text x={leftX + 32} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="oklch(0.18 0.03 255)">{l}</text>
              <text x={rightX - 32} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="oklch(0.18 0.03 255)">{r}</text>
            </Part>
            <Part id="hydrogen-bonds">
              {Array.from({ length: bonds }, (_, b) => {
                const offset = (b - (bonds - 1) / 2) * 5;
                return (
                  <line key={b} x1={leftX + 53} y1={y + offset} x2={rightX - 53} y2={y + offset} stroke={COLORS.labelActive} strokeWidth={1.2} strokeDasharray="2 2" />
                );
              })}
            </Part>
          </g>
        );
      })}

      {/* One base pair and one nucleotide outlined */}
      <Part id="base-pair">
        <rect x={leftX + 8} y={ys[1] - 13} width={rightX - leftX - 16} height={26} rx={6} fill="none" stroke={COLORS.glow} strokeWidth={1.4} strokeDasharray="5 3" />
      </Part>
      <Part id="nucleotide">
        <rect x={leftX - 14} y={ys[3] - 34} width={70} height={47} rx={7} fill="none" stroke={COLORS.golgi} strokeWidth={1.4} strokeDasharray="5 3" />
      </Part>

      {/* Antiparallel strands */}
      <Part id="antiparallel">
        <text x={leftX - 22} y={36} fontSize={11} fill={COLORS.label} textAnchor="middle">5′</text>
        <text x={leftX - 22} y={292} fontSize={11} fill={COLORS.label} textAnchor="middle">3′</text>
        <text x={rightX + 22} y={36} fontSize={11} fill={COLORS.label} textAnchor="middle">3′</text>
        <text x={rightX + 22} y={292} fontSize={11} fill={COLORS.label} textAnchor="middle">5′</text>
        <path d={`M ${leftX - 22} 50 v 220`} stroke={COLORS.label} strokeWidth={1} markerEnd="url(#dg-arrow)" style={{ color: COLORS.label }} />
        <path d={`M ${rightX + 22} 270 v -220`} stroke={COLORS.label} strokeWidth={1} markerEnd="url(#dg-arrow)" style={{ color: COLORS.label }} />
      </Part>

      <Label part="phosphate" text="Phosphate" x={162} y={42} toX={leftX - 7} toY={38} anchor="end" />
      <Label part="deoxyribose" text="Deoxyribose" x={162} y={114} toX={leftX - 11} toY={110} anchor="end" />
      <Label part="nucleotide" text="One nucleotide" x={162} y={186} toX={leftX - 14} toY={186} anchor="end" />
      <Label part="backbone" text="Sugar-phosphate backbone" x={162} y={240} toX={leftX - 2} toY={232} anchor="end" />
      <Label part="antiparallel" text="Antiparallel strands" x={162} y={290} toX={leftX - 26} toY={278} anchor="end" />

      <Label part="base-pair" text="Base pair" x={380} y={104} toX={rightX - 10} toY={ys[1] - 6} />
      <Label part="hydrogen-bonds" text="Hydrogen bonds" x={380} y={162} toX={272} toY={ys[2]} />
      <Label part="bases" text="Bases (A–T, C–G)" x={380} y={214} toX={rightX - 14} toY={ys[3] + 4} />
      <Caption x={448} y={262} text="A–T: 2 hydrogen bonds" anchor="middle" part="hydrogen-bonds" />
      <Caption x={448} y={276} text="C–G: 3 hydrogen bonds" anchor="middle" part="hydrogen-bonds" />
    </DiagramFrame>
  );
}
