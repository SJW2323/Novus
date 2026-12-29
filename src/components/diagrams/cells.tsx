"use client";

import { COLORS, DiagramFrame, Label, Part } from "@/components/diagrams/primitives";

function Mitochondrion({ cx, cy, rx = 30, ry = 13, rotate = 0 }: { cx: number; cy: number; rx?: number; ry?: number; rotate?: number }) {
  // Inner membrane folded into cristae, drawn as a zig-zag inside the outer one.
  const left = cx - rx + 7;
  const width = (rx - 7) * 2;
  const folds = 6;
  const step = width / folds;
  let d = `M ${left} ${cy}`;
  for (let i = 0; i < folds; i++) {
    const x = left + step * (i + 0.5);
    const y = i % 2 === 0 ? cy - ry + 5 : cy + ry - 5;
    d += ` L ${x} ${y}`;
  }
  d += ` L ${left + width} ${cy}`;
  return (
    <g transform={`rotate(${rotate} ${cx} ${cy})`}>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={COLORS.mito} stroke={COLORS.mitoStroke} strokeWidth={1.6} />
      <path d={d} fill="none" stroke={COLORS.mitoStroke} strokeWidth={1.2} strokeLinejoin="round" />
    </g>
  );
}

function Golgi({ x, y }: { x: number; y: number }) {
  return (
    <g>
      {[0, 1, 2, 3].map((i) => (
        <path
          key={i}
          d={`M ${x} ${y + i * 9} q 26 -${12 - i} 52 0`}
          fill="none"
          stroke={COLORS.golgi}
          strokeWidth={4.5}
          strokeLinecap="round"
        />
      ))}
      <circle cx={x + 60} cy={y + 6} r={3.5} fill="none" stroke={COLORS.golgi} strokeWidth={1.5} />
      <circle cx={x + 58} cy={y + 30} r={3} fill="none" stroke={COLORS.golgi} strokeWidth={1.5} />
    </g>
  );
}

export function AnimalCellDiagram({ highlight }: { highlight: string[] }) {
  // Rough ER: membranes curving around the nucleus, studded with ribosomes.
  const rerArcs = [58, 68, 78].map((r) => {
    const a0 = (125 * Math.PI) / 180;
    const a1 = (215 * Math.PI) / 180;
    const cx = 245;
    const cy = 160;
    return {
      d: `M ${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)} A ${r} ${r} 0 0 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)}`,
      dots: [0.1, 0.3, 0.5, 0.7, 0.9].map((t) => {
        const a = a0 + (a1 - a0) * t;
        return { x: cx + (r + 3) * Math.cos(a), y: cy + (r + 3) * Math.sin(a) };
      }),
    };
  });

  return (
    <DiagramFrame title="Animal cell" highlight={highlight}>
      <Part id="cytoplasm">
        <ellipse cx={260} cy={160} rx={132} ry={118} fill={COLORS.cytoplasm} />
      </Part>
      <Part id="cell-membrane">
        <ellipse cx={260} cy={160} rx={132} ry={118} fill="none" stroke={COLORS.outline} strokeWidth={2.5} />
      </Part>

      <Part id="rough-er">
        {rerArcs.map((arc, i) => (
          <g key={i}>
            <path d={arc.d} fill="none" stroke={COLORS.er} strokeWidth={2} strokeLinecap="round" />
            {arc.dots.map((dot, j) => (
              <circle key={j} cx={dot.x} cy={dot.y} r={1.9} fill={COLORS.ribosome} />
            ))}
          </g>
        ))}
      </Part>

      <Part id="nucleus">
        <circle cx={245} cy={160} r={44} fill={COLORS.nucleus} stroke={COLORS.nucleusStroke} strokeWidth={2} />
        <circle cx={245} cy={160} r={40} fill="none" stroke={COLORS.nucleusStroke} strokeWidth={0.8} strokeDasharray="10 4" />
      </Part>
      <Part id="nucleolus">
        <circle cx={255} cy={152} r={13} fill={COLORS.nucleolus} />
      </Part>

      <Part id="mitochondrion">
        <Mitochondrion cx={205} cy={78} rotate={-12} />
        <Mitochondrion cx={300} cy={250} rx={26} ry={11} rotate={18} />
      </Part>

      <Part id="golgi">
        <Golgi x={312} y={132} />
      </Part>

      <Part id="smooth-er">
        {[0, 9].map((offset) => (
          <path
            key={offset}
            d={`M 200 ${238 + offset} q 10 -10 20 0 t 20 0 t 20 0`}
            fill="none"
            stroke={COLORS.er}
            strokeWidth={2}
            strokeLinecap="round"
          />
        ))}
      </Part>

      <Part id="lysosome">
        <circle cx={330} cy={88} r={11} fill={COLORS.lysosome} fillOpacity={0.35} stroke={COLORS.lysosome} strokeWidth={1.6} />
      </Part>

      <Part id="ribosomes">
        {[
          [290, 105], [298, 112], [175, 245], [182, 252], [355, 200], [348, 207], [222, 220], [310, 195],
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={2.1} fill={COLORS.ribosome} />
        ))}
      </Part>

      {/* Labels: left column */}
      <Label part="mitochondrion" text="Mitochondrion" x={118} y={52} toX={190} toY={76} anchor="end" />
      <Label part="cell-membrane" text="Cell membrane" x={118} y={110} toX={140} toY={112} anchor="end" />
      <Label part="rough-er" text="Rough ER" x={118} y={170} toX={183} toY={180} anchor="end" />
      <Label part="cytoplasm" text="Cytoplasm" x={118} y={225} toX={160} toY={215} anchor="end" />
      <Label part="smooth-er" text="Smooth ER" x={118} y={275} toX={202} toY={242} anchor="end" />

      {/* Labels: right column */}
      <Label part="lysosome" text="Lysosome" x={404} y={62} toX={337} toY={80} />
      <Label part="nucleus" text="Nucleus" x={404} y={104} toX={268} toY={123} />
      <Label part="golgi" text="Golgi apparatus" x={404} y={146} toX={364} toY={140} />
      <Label part="nucleolus" text="Nucleolus" x={404} y={186} toX={262} toY={156} />
      <Label part="ribosomes" text="Ribosomes" x={404} y={226} toX={356} toY={202} />
    </DiagramFrame>
  );
}

function Chloroplast({ cx, cy, rotate = 0 }: { cx: number; cy: number; rotate?: number }) {
  return (
    <g transform={`rotate(${rotate} ${cx} ${cy})`}>
      <ellipse cx={cx} cy={cy} rx={24} ry={12} fill={COLORS.chloro} stroke={COLORS.chloroStroke} strokeWidth={1.5} />
      {[-12, 0, 12].map((dx) => (
        <g key={dx}>
          {[-4, 0, 4].map((dy) => (
            <rect key={dy} x={cx + dx - 4} y={cy + dy - 1.3} width={8} height={2.6} rx={1} fill={COLORS.grana} />
          ))}
        </g>
      ))}
    </g>
  );
}

export function PlantCellDiagram({ highlight }: { highlight: string[] }) {
  return (
    <DiagramFrame title="Plant cell" highlight={highlight}>
      <Part id="cell-wall">
        <rect x={136} y={34} width={248} height={252} rx={18} fill="none" stroke={COLORS.wall} strokeWidth={9} />
      </Part>
      <Part id="plasmodesmata">
        {[[260, 34], [384, 160], [210, 286]].map(([x, y], i) => (
          <rect
            key={i}
            x={x - (y === 160 ? 5 : 3)}
            y={y - (y === 160 ? 3 : 5)}
            width={y === 160 ? 10 : 6}
            height={y === 160 ? 6 : 10}
            fill="oklch(0.21 0.035 255)"
          />
        ))}
      </Part>
      <Part id="cell-membrane">
        <rect x={146} y={44} width={228} height={232} rx={12} fill={COLORS.cytoplasm} stroke={COLORS.outline} strokeWidth={1.8} />
      </Part>
      <Part id="vacuole">
        <path
          d="M 205 92 C 240 70 330 72 345 110 C 360 150 352 215 320 238 C 285 262 220 255 200 225 C 180 195 175 115 205 92 Z"
          fill={COLORS.vacuole}
        />
      </Part>
      <Part id="tonoplast">
        <path
          d="M 205 92 C 240 70 330 72 345 110 C 360 150 352 215 320 238 C 285 262 220 255 200 225 C 180 195 175 115 205 92 Z"
          fill="none"
          stroke={COLORS.vacuoleStroke}
          strokeWidth={2}
        />
      </Part>
      <Part id="nucleus">
        <circle cx={172} cy={88} r={20} fill={COLORS.nucleus} stroke={COLORS.nucleusStroke} strokeWidth={1.8} />
        <circle cx={176} cy={85} r={6} fill={COLORS.nucleolus} />
      </Part>
      <Part id="chloroplast">
        <Chloroplast cx={176} cy={160} rotate={80} />
        <Chloroplast cx={205} cy={262} rotate={-10} />
        <Chloroplast cx={355} cy={64} rotate={10} />
        <Chloroplast cx={360} cy={250} rotate={60} />
      </Part>
      <Part id="mitochondrion">
        <Mitochondrion cx={176} cy={222} rx={19} ry={9} rotate={70} />
        <Mitochondrion cx={290} cy={62} rx={19} ry={9} rotate={-8} />
      </Part>

      <Label part="cell-wall" text="Cell wall" x={118} y={48} toX={140} toY={60} anchor="end" />
      <Label part="nucleus" text="Nucleus" x={118} y={100} toX={156} toY={96} anchor="end" />
      <Label part="chloroplast" text="Chloroplast" x={118} y={160} toX={166} toY={160} anchor="end" />
      <Label part="mitochondrion" text="Mitochondrion" x={118} y={222} toX={170} toY={222} anchor="end" />
      <Label part="cell-membrane" text="Cell membrane" x={118} y={282} toX={150} toY={268} anchor="end" />

      <Label part="plasmodesmata" text="Plasmodesmata" x={404} y={40} toX={264} toY={36} />
      <Label part="vacuole" text="Vacuole (cell sap)" x={404} y={140} toX={300} toY={150} />
      <Label part="tonoplast" text="Tonoplast" x={404} y={200} toX={350} toY={190} />
    </DiagramFrame>
  );
}
