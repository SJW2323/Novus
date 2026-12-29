"use client";

import { Caption, COLORS, DiagramFrame, Label, Part } from "@/components/diagrams/primitives";
import { TutorMitosisDiagram } from "@/components/tutor-mitosis-diagram";

// ---------------------------------------------------------------------------
// The heart (drawn as seen from the front, so the heart's right side is on
// the viewer's left - the convention exam diagrams use)
// ---------------------------------------------------------------------------

export function HeartDiagram({ highlight }: { highlight: string[] }) {
  const blue = COLORS.deoxygenated;
  const red = COLORS.oxygenated;
  return (
    <DiagramFrame title="Structure of the heart" highlight={highlight}>
      {/* Vessels */}
      <Part id="vena-cava">
        <rect x={172} y={30} width={24} height={66} rx={4} fill={blue} fillOpacity={0.55} stroke={blue} strokeWidth={1.5} />
      </Part>
      <Part id="pulmonary-artery">
        <path d="M 236 170 V 34 h 18 V 170" fill={blue} fillOpacity={0.55} stroke={blue} strokeWidth={1.5} />
        <path d="M 245 30 V 12" stroke={blue} strokeWidth={2} markerEnd="url(#dg-arrow)" style={{ color: blue }} />
      </Part>
      <Part id="aorta">
        <path d="M 266 170 V 52 Q 266 18 300 18 H 318 v 18 H 302 Q 284 36 284 54 V 170" fill={red} fillOpacity={0.55} stroke={red} strokeWidth={1.5} />
        <path d="M 320 27 H 336" stroke={red} strokeWidth={2} markerEnd="url(#dg-arrow)" style={{ color: red }} />
      </Part>
      <Part id="pulmonary-vein">
        <rect x={330} y={46} width={22} height={50} rx={4} fill={red} fillOpacity={0.55} stroke={red} strokeWidth={1.5} />
      </Part>

      {/* Chambers */}
      <Part id="right-atrium">
        <rect x={160} y={92} width={72} height={68} rx={14} fill={blue} fillOpacity={0.3} stroke={blue} strokeWidth={2.5} />
      </Part>
      <Part id="left-atrium">
        <rect x={288} y={92} width={72} height={68} rx={14} fill={red} fillOpacity={0.3} stroke={red} strokeWidth={2.5} />
      </Part>
      <Part id="right-ventricle">
        <path d="M 160 170 H 254 V 248 Q 252 286 212 284 Q 160 278 160 214 Z" fill={blue} fillOpacity={0.3} stroke={blue} strokeWidth={3} />
      </Part>
      <Part id="left-ventricle">
        {/* Thicker muscular wall: it pumps blood all round the body */}
        <path d="M 266 170 H 364 V 222 Q 362 288 300 294 Q 266 296 266 256 Z" fill={red} fillOpacity={0.3} stroke={red} strokeWidth={8} strokeLinejoin="round" />
      </Part>
      <Part id="septum">
        <rect x={254} y={168} width={12} height={116} rx={3} fill="oklch(0.6 0.08 330)" />
      </Part>

      {/* Valves */}
      <Part id="atrioventricular-valves">
        {[[176, 216], [304, 344]].map(([a, b]) => (
          <g key={a}>
            <path d={`M ${a} 162 L ${a + 14} 180`} stroke={COLORS.labelActive} strokeWidth={3} strokeLinecap="round" />
            <path d={`M ${b} 162 L ${b - 14} 180`} stroke={COLORS.labelActive} strokeWidth={3} strokeLinecap="round" />
          </g>
        ))}
      </Part>
      <Part id="semilunar-valves">
        {[236, 266].map((x) => (
          <path key={x} d={`M ${x + 1} 150 q 8 10 17 0`} fill="none" stroke={COLORS.labelActive} strokeWidth={2.5} strokeLinecap="round" />
        ))}
      </Part>

      <Label part="pulmonary-artery" text="Pulmonary artery (to lungs)" x={150} y={18} toX={236} toY={40} anchor="end" />
      <Label part="vena-cava" text="Vena cava" x={150} y={62} toX={172} toY={62} anchor="end" />
      <Label part="right-atrium" text="Right atrium" x={150} y={122} toX={162} toY={122} anchor="end" />
      <Label part="atrioventricular-valves" text="Atrioventricular valve" x={150} y={176} toX={183} toY={171} anchor="end" />
      <Label part="right-ventricle" text="Right ventricle" x={150} y={236} toX={162} toY={232} anchor="end" />

      <Label part="aorta" text="Aorta (to body)" x={378} y={20} toX={318} toY={24} />
      <Label part="pulmonary-vein" text="Pulmonary vein" x={378} y={70} toX={352} toY={68} />
      <Label part="left-atrium" text="Left atrium" x={378} y={122} toX={360} toY={122} />
      <Label part="semilunar-valves" text="Semilunar valves" x={378} y={166} toX={283} toY={152} />
      <Label part="left-ventricle" text="Left ventricle" x={378} y={232} toX={366} toY={228} />
      <Label part="septum" text="Septum" x={378} y={282} toX={262} toY={262} />

      <text x={196} y={312} textAnchor="middle" fontSize={10.5} fill={blue}>Right side: deoxygenated</text>
      <text x={330} y={312} textAnchor="middle" fontSize={10.5} fill={red}>Left side: oxygenated</text>
    </DiagramFrame>
  );
}

// ---------------------------------------------------------------------------
// Chloroplast
// ---------------------------------------------------------------------------

const GRANA = [
  { x: 168, y: 150 },
  { x: 232, y: 196 },
  { x: 296, y: 132 },
  { x: 356, y: 184 },
];

export function ChloroplastDiagram({ highlight }: { highlight: string[] }) {
  return (
    <DiagramFrame title="Structure of a chloroplast" highlight={highlight}>
      <Part id="envelope">
        <ellipse cx={262} cy={164} rx={178} ry={104} fill="none" stroke={COLORS.chloroStroke} strokeWidth={2.2} />
      </Part>
      <Part id="stroma">
        <ellipse cx={262} cy={164} rx={170} ry={96} fill={COLORS.chloro} stroke={COLORS.chloroStroke} strokeWidth={1.4} />
      </Part>

      <Part id="lamella">
        {GRANA.slice(0, -1).map((g, i) => {
          const next = GRANA[i + 1];
          return (
            <path
              key={i}
              d={`M ${g.x + 20} ${g.y + 6} C ${g.x + 40} ${g.y + 6} ${next.x - 40} ${next.y + 6} ${next.x - 20} ${next.y + 6}`}
              fill="none"
              stroke={COLORS.grana}
              strokeWidth={3}
            />
          );
        })}
      </Part>

      <Part id="granum">
        {GRANA.map((g, i) => (
          <g key={i}>
            {[0, 1, 2, 3, 4].map((k) => (
              <rect key={k} x={g.x - 20} y={g.y - 16 + k * 9} width={40} height={7} rx={3.5} fill={COLORS.grana} />
            ))}
          </g>
        ))}
      </Part>
      <Part id="thylakoid">
        <rect x={GRANA[2].x - 20} y={GRANA[2].y + 2} width={40} height={7} rx={3.5} fill="none" stroke={COLORS.labelActive} strokeWidth={1.4} />
      </Part>

      <Part id="starch-grain">
        <ellipse cx={210} cy={112} rx={20} ry={11} fill="oklch(0.92 0.02 90)" fillOpacity={0.85} />
      </Part>
      {/* Ribosomes and a loop of DNA in the stroma */}
      <circle cx={330} cy={92} r={2} fill={COLORS.ribosome} opacity={0.8} />
      <circle cx={338} cy={98} r={2} fill={COLORS.ribosome} opacity={0.8} />
      <circle cx={180} cy={208} r={2} fill={COLORS.ribosome} opacity={0.8} />
      <ellipse cx={300} cy={232} rx={14} ry={7} fill="none" stroke={COLORS.golgi} strokeWidth={1.2} opacity={0.8} />

      <Label part="envelope" text="Double membrane" x={84} y={62} toX={140} toY={92} anchor="middle" />
      <Label part="starch-grain" text="Starch grain" x={210} y={40} toX={210} toY={101} anchor="middle" />
      <Label part="thylakoid" text="Thylakoid" x={330} y={40} toX={306} toY={136} anchor="middle" />
      <Label part="granum" text="Granum" x={450} y={70} toX={372} toY={172} anchor="middle" />
      <Label part="lamella" text="Lamella" x={84} y={268} toX={196} toY={176} anchor="middle" />
      <Label part="stroma" text="Stroma" x={450} y={268} toX={392} toY={214} anchor="middle" />

      <Caption x={262} y={296} part="granum" text="Light-dependent reaction: thylakoid membranes of the grana" />
      <Caption x={262} y={311} part="stroma" text="Light-independent reaction (Calvin cycle): stroma" />
    </DiagramFrame>
  );
}

// ---------------------------------------------------------------------------
// Mitochondrion
// ---------------------------------------------------------------------------

export function MitochondrionDiagram({ highlight }: { highlight: string[] }) {
  const cx = 262;
  const cy = 156;
  const innerRx = 162;
  const innerRy = 74;
  // Cristae: folds of the inner membrane reaching into the matrix, from the
  // top and bottom alternately.
  const cristae = [-110, -66, -22, 22, 66, 110].map((dx, i) => {
    const x = cx + dx;
    const edge = innerRy * Math.sqrt(Math.max(0, 1 - (dx / innerRx) ** 2));
    const fromTop = i % 2 === 0;
    const depth = edge * 0.95;
    const y0 = fromTop ? cy - edge - 4 : cy + edge + 4;
    const y1 = fromTop ? y0 + depth : y0 - depth;
    return { x, y0, y1 };
  });

  return (
    <DiagramFrame title="Structure of a mitochondrion" highlight={highlight}>
      <Part id="intermembrane-space">
        <ellipse cx={cx} cy={cy} rx={176} ry={88} fill={COLORS.mito} />
      </Part>
      <Part id="outer-membrane">
        <ellipse cx={cx} cy={cy} rx={176} ry={88} fill="none" stroke={COLORS.mitoStroke} strokeWidth={2.6} />
      </Part>
      <Part id="matrix">
        <ellipse cx={cx} cy={cy} rx={innerRx} ry={innerRy} fill="oklch(0.55 0.12 50 / 0.22)" />
        {[[200, 150], [208, 158], [330, 160], [338, 152], [262, 120]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={2} fill={COLORS.ribosome} />
        ))}
        <ellipse cx={262} cy={186} rx={12} ry={6} fill="none" stroke={COLORS.golgi} strokeWidth={1.2} />
      </Part>
      <Part id="inner-membrane">
        <ellipse cx={cx} cy={cy} rx={innerRx} ry={innerRy} fill="none" stroke={COLORS.mitoStroke} strokeWidth={2} />
      </Part>
      <Part id="cristae">
        {cristae.map((c, i) => (
          <path
            key={i}
            d={`M ${c.x - 7} ${c.y0} L ${c.x - 7} ${c.y1} Q ${c.x} ${c.y1 + (c.y1 > c.y0 ? 10 : -10)} ${c.x + 7} ${c.y1} L ${c.x + 7} ${c.y0}`}
            fill={COLORS.mito}
            stroke={COLORS.mitoStroke}
            strokeWidth={2}
          />
        ))}
      </Part>

      <Label part="outer-membrane" text="Outer membrane" x={88} y={50} toX={150} toY={90} anchor="middle" />
      <Label part="intermembrane-space" text="Intermembrane space" x={262} y={36} toX={262} toY={74} anchor="middle" />
      <Label part="cristae" text="Cristae" x={440} y={50} toX={334} toY={104} anchor="middle" />
      <Label part="inner-membrane" text="Inner membrane" x={88} y={270} toX={140} toY={196} anchor="middle" />
      <Label part="matrix" text="Matrix" x={440} y={270} toX={340} toY={166} anchor="middle" />

      <Caption x={262} y={278} part="matrix" text="Link reaction and Krebs cycle: matrix" />
      <Caption x={262} y={293} part="cristae" text="Oxidative phosphorylation: inner membrane (cristae)" />
      <Caption x={262} y={308} text="Glycolysis happens in the cytoplasm, not the mitochondrion" />
    </DiagramFrame>
  );
}

// ---------------------------------------------------------------------------
// Cholinergic synapse
// ---------------------------------------------------------------------------

export function SynapseDiagram({ highlight }: { highlight: string[] }) {
  const membraneY = 172;
  const postY = 200;
  return (
    <DiagramFrame title="A cholinergic synapse" highlight={highlight}>
      <Part id="presynaptic-neurone">
        <path
          d={`M 230 0 V 40 C 230 70 150 80 150 130 C 150 158 170 ${membraneY} 200 ${membraneY} H 324 C 354 ${membraneY} 374 158 374 130 C 374 80 294 70 294 40 V 0`}
          fill="oklch(0.62 0.12 255 / 0.18)"
          stroke={COLORS.outline}
          strokeWidth={2.2}
        />
        <path d="M 262 8 V 34" stroke={COLORS.labelActive} strokeWidth={1.8} markerEnd="url(#dg-arrow)" style={{ color: COLORS.labelActive }} />
      </Part>

      <Part id="mitochondria">
        <ellipse cx={200} cy={110} rx={16} ry={7} fill={COLORS.mito} stroke={COLORS.mitoStroke} strokeWidth={1.4} transform="rotate(-20 200 110)" />
        <ellipse cx={326} cy={104} rx={16} ry={7} fill={COLORS.mito} stroke={COLORS.mitoStroke} strokeWidth={1.4} transform="rotate(25 326 104)" />
      </Part>

      <Part id="vesicles">
        {[[236, 112], [282, 118], [212, 146], [258, 146], [304, 148], [336, 140]].map(([x, y], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r={11} fill="none" stroke={COLORS.golgi} strokeWidth={1.6} />
            {[[-4, -3], [3, -4], [0, 3], [5, 3], [-4, 4]].map(([dx, dy], j) => (
              <circle key={j} cx={x + dx} cy={y + dy} r={1.5} fill={COLORS.golgi} />
            ))}
          </g>
        ))}
        {/* Acetylcholine released into the cleft */}
        {[[238, 182], [250, 188], [268, 184], [282, 190], [296, 183]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={1.8} fill={COLORS.golgi} />
        ))}
      </Part>

      <Part id="calcium-channels">
        {[176, 350].map((x) => (
          <g key={x}>
            <rect x={x - 8} y={membraneY - 12} width={6} height={18} rx={2} fill={COLORS.protein} stroke={COLORS.proteinStroke} />
            <rect x={x + 2} y={membraneY - 12} width={6} height={18} rx={2} fill={COLORS.protein} stroke={COLORS.proteinStroke} />
            <path d={`M ${x} ${membraneY + 22} V ${membraneY - 20}`} stroke={COLORS.er} strokeWidth={1.4} markerEnd="url(#dg-arrow)" style={{ color: COLORS.er }} />
          </g>
        ))}
        <text x={160} y={membraneY + 36} fontSize={10} fill={COLORS.er}>Ca²⁺</text>
        <text x={344} y={membraneY + 36} fontSize={10} fill={COLORS.er}>Ca²⁺</text>
      </Part>

      <Part id="synaptic-cleft">
        <rect x={196} y={membraneY + 2} width={132} height={postY - membraneY - 4} fill="oklch(0.7 0.08 250 / 0.08)" />
      </Part>

      <Part id="postsynaptic-neurone">
        <path d={`M 150 ${postY} H 374 V 300 H 150 Z`} fill="oklch(0.62 0.15 305 / 0.14)" />
        <path d={`M 150 ${postY} H 374`} stroke={COLORS.outline} strokeWidth={2.2} />
      </Part>

      <Part id="sodium-channels">
        {[228, 262, 296].map((x) => (
          <g key={x}>
            <rect x={x - 7} y={postY - 4} width={5} height={18} rx={2} fill={COLORS.protein} stroke={COLORS.proteinStroke} />
            <rect x={x + 2} y={postY - 4} width={5} height={18} rx={2} fill={COLORS.protein} stroke={COLORS.proteinStroke} />
            <path d={`M ${x} ${postY - 2} V ${postY + 34}`} stroke={COLORS.head} strokeWidth={1.4} markerEnd="url(#dg-arrow)" style={{ color: COLORS.head }} />
          </g>
        ))}
        <text x={306} y={postY + 34} fontSize={10} fill={COLORS.head}>Na⁺</text>
      </Part>
      <Part id="receptors">
        {[228, 262, 296].map((x) => (
          <path key={x} d={`M ${x - 9} ${postY - 10} q 0 8 9 8 q 9 0 9 -8`} fill="none" stroke={COLORS.chloroStroke} strokeWidth={2.2} strokeLinecap="round" />
        ))}
      </Part>

      <Label part="presynaptic-neurone" text="Presynaptic neurone" x={130} y={30} toX={232} toY={40} anchor="end" />
      <Label part="mitochondria" text="Mitochondria" x={130} y={92} toX={188} toY={108} anchor="end" />
      <Label part="vesicles" text="Vesicles (ACh)" x={130} y={140} toX={202} toY={146} anchor="end" />
      <Label part="calcium-channels" text="Ca²⁺ channels" x={130} y={186} toX={170} toY={172} anchor="end" />

      <Text x={302} y={24} text="Action potential arrives" />
      <Label part="synaptic-cleft" text="Synaptic cleft" x={392} y={176} toX={326} toY={186} />
      <Label part="receptors" text="Receptors" x={392} y={222} toX={305} toY={192} />
      <Label part="sodium-channels" text="Na⁺ channels" x={392} y={252} toX={300} toY={212} />
      <Label part="postsynaptic-neurone" text="Postsynaptic neurone" x={392} y={288} toX={352} toY={270} />
    </DiagramFrame>
  );
}

function Text({ x, y, text }: { x: number; y: number; text: string }) {
  return (
    <text x={x} y={y} fontSize={10.5} fill={COLORS.label} fontStyle="italic">
      {text}
    </text>
  );
}

// ---------------------------------------------------------------------------
// Mitosis (the animated diagram from the homepage, stepped by stage)
// ---------------------------------------------------------------------------

const STAGE_PROGRESS: Record<string, number> = {
  interphase: 0.07,
  prophase: 0.25,
  metaphase: 0.45,
  anaphase: 0.65,
  telophase: 0.9,
};

export function MitosisStageDiagram({ stage }: { highlight: string[]; stage?: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <div className="w-[70%] max-w-[320px]">
        <TutorMitosisDiagram progress={STAGE_PROGRESS[stage ?? "interphase"] ?? 0.07} />
      </div>
    </div>
  );
}
