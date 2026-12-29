"use client";

import { createContext, useContext, type ReactNode } from "react";

// Shared building blocks for the hand-drawn whiteboard diagrams. Each
// diagram wraps the things it draws in <Part id="..."> and names them with
// <Label part="..." />; when the tutor is talking about some parts, those
// light up and everything else fades back, so the student's eye goes
// straight to the right place.

export const COLORS = {
  outline: "oklch(0.78 0.05 250)",
  cytoplasm: "oklch(0.7 0.08 250 / 0.08)",
  nucleus: "oklch(0.62 0.18 305 / 0.28)",
  nucleusStroke: "oklch(0.72 0.17 305)",
  nucleolus: "oklch(0.52 0.2 305)",
  mito: "oklch(0.75 0.15 50 / 0.28)",
  mitoStroke: "oklch(0.78 0.15 50)",
  er: "oklch(0.8 0.11 180)",
  golgi: "oklch(0.85 0.14 90)",
  ribosome: "oklch(0.92 0.01 250)",
  lysosome: "oklch(0.72 0.17 10)",
  chloro: "oklch(0.72 0.17 150 / 0.3)",
  chloroStroke: "oklch(0.76 0.17 150)",
  grana: "oklch(0.62 0.17 150)",
  vacuole: "oklch(0.7 0.12 240 / 0.16)",
  vacuoleStroke: "oklch(0.75 0.12 240)",
  wall: "oklch(0.75 0.12 130)",
  oxygenated: "oklch(0.66 0.2 25)",
  deoxygenated: "oklch(0.62 0.15 260)",
  protein: "oklch(0.72 0.14 305 / 0.55)",
  proteinStroke: "oklch(0.78 0.14 305)",
  head: "oklch(0.8 0.12 220)",
  tail: "oklch(0.85 0.06 90)",
  sugar: "oklch(0.85 0.14 90)",
  label: "oklch(0.78 0.02 250)",
  labelActive: "oklch(0.97 0.01 250)",
  glow: "var(--glow-blue, oklch(0.68 0.16 255))",
};

const HighlightContext = createContext<Set<string>>(new Set());

function usePartState(id: string | undefined): "on" | "off" | "neutral" {
  const active = useContext(HighlightContext);
  if (active.size === 0 || !id) return "neutral";
  return active.has(id) ? "on" : "off";
}

export function DiagramFrame({
  title,
  highlight,
  viewBox = "0 0 520 320",
  children,
}: {
  title: string;
  highlight: string[];
  viewBox?: string;
  children: ReactNode;
}) {
  return (
    <HighlightContext.Provider value={new Set(highlight)}>
      <svg
        viewBox={viewBox}
        role="img"
        aria-label={title}
        className="h-full w-full"
        style={{ fontFamily: "var(--font-sans, system-ui, sans-serif)" }}
      >
        <defs>
          <filter id="dg-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <marker id="dg-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill="currentColor" />
          </marker>
        </defs>
        {children}
      </svg>
    </HighlightContext.Provider>
  );
}

export function Part({ id, children }: { id?: string; children: ReactNode }) {
  const state = usePartState(id);
  return (
    <g
      style={{
        opacity: state === "off" ? 0.28 : 1,
        filter: state === "on" ? "url(#dg-glow)" : undefined,
        transition: "opacity 400ms ease",
      }}
    >
      {children}
    </g>
  );
}

// A label with a thin leader line to the feature it names. (x, y) is where
// the text sits; (toX, toY) is the point on the drawing it refers to.
export function Label({
  part,
  text,
  x,
  y,
  toX,
  toY,
  anchor = "start",
}: {
  part?: string;
  text: string;
  x: number;
  y: number;
  toX: number;
  toY: number;
  anchor?: "start" | "end" | "middle";
}) {
  const state = usePartState(part);
  const lineStartX = anchor === "end" ? x + 4 : anchor === "start" ? x - 4 : x;
  const lineStartY = anchor === "middle" ? (toY > y ? y + 4 : y - 12) : y - 4;
  return (
    <g style={{ opacity: state === "off" ? 0.35 : 1, transition: "opacity 400ms ease" }}>
      <line
        x1={lineStartX}
        y1={lineStartY}
        x2={toX}
        y2={toY}
        stroke={state === "on" ? COLORS.glow : COLORS.label}
        strokeWidth={state === "on" ? 1.5 : 0.8}
        strokeOpacity={state === "on" ? 1 : 0.7}
      />
      <circle cx={toX} cy={toY} r={state === "on" ? 2.5 : 1.6} fill={state === "on" ? COLORS.glow : COLORS.label} />
      <text
        x={x}
        y={y}
        textAnchor={anchor}
        fontSize={state === "on" ? 12.5 : 11.5}
        fontWeight={state === "on" ? 650 : 450}
        fill={state === "on" ? COLORS.labelActive : COLORS.label}
      >
        {text}
      </text>
    </g>
  );
}

// A small caption under a drawing, for notes like "site of the Krebs cycle".
export function Caption({ x, y, text, part, anchor = "middle" }: { x: number; y: number; text: string; part?: string; anchor?: "start" | "middle" | "end" }) {
  const state = usePartState(part);
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      fontSize={10.5}
      fontStyle="italic"
      fill={state === "on" ? COLORS.labelActive : COLORS.label}
      style={{ opacity: state === "off" ? 0.35 : 0.9, transition: "opacity 400ms ease" }}
    >
      {text}
    </text>
  );
}
