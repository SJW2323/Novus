"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";
import { DIAGRAMS_BY_ID, type FlowStep, type WhiteboardSlide, type WhiteboardVisual } from "@/lib/diagrams/catalog";
import { DIAGRAM_COMPONENTS } from "@/components/diagrams/registry";
import { cn } from "@/lib/utils";

// The big board beside the tutor's video. It shows whatever the slide
// picker chose for the latest turn: a hand-drawn diagram with the parts
// being discussed lit up, or a flowchart / cycle / comparison / equation
// built on the fly.

export function Whiteboard({ slide, className }: { slide: WhiteboardSlide | null; className?: string }) {
  const visualKey = slide?.visual ? visualIdentity(slide.visual) : "none";

  return (
    <div
      className={cn(
        "relative flex flex-col overflow-hidden rounded-3xl border border-border/70 bg-card shadow-lg",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
        <AnimatePresence mode="wait">
          <motion.h2
            key={slide?.heading ?? "empty"}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="truncate font-heading text-base font-semibold"
          >
            {slide?.heading ?? "Whiteboard"}
          </motion.h2>
        </AnimatePresence>
        {slide && slide.keywords.length > 0 && (
          <div className="hidden shrink-0 gap-1.5 sm:flex">
            {slide.keywords.map((k) => (
              <span key={k} className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-medium text-primary">
                {k}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="relative min-h-0 flex-1 p-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={visualKey}
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.25 }}
            className="flex h-full w-full items-center justify-center"
          >
            {slide?.visual ? (
              <Visual visual={slide.visual} />
            ) : slide ? (
              <KeywordCard slide={slide} />
            ) : (
              <EmptyBoard />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {slide && slide.keywords.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-t border-border/70 px-4 py-2 sm:hidden">
          {slide.keywords.map((k) => (
            <span key={k} className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-medium text-primary">
              {k}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// Changing only the highlighted parts or the active step keeps the same
// visual on screen (so it updates in place); a different diagram or a new
// set of steps swaps it.
function visualIdentity(visual: WhiteboardVisual): string {
  switch (visual.kind) {
    case "diagram":
      return `diagram:${visual.id}`;
    case "flow":
    case "cycle":
      return `${visual.kind}:${visual.steps.map((s) => s.label).join("|")}`;
    case "compare":
      return `compare:${visual.columns.join("|")}`;
    case "equation":
      return `equation:${visual.reactants.join("+")}>${visual.products.join("+")}`;
  }
}

function Visual({ visual }: { visual: WhiteboardVisual }) {
  switch (visual.kind) {
    case "diagram": {
      const Diagram = DIAGRAM_COMPONENTS[visual.id];
      if (!Diagram) return null;
      return (
        <div className="flex h-full w-full flex-col">
          <div className="min-h-0 flex-1">
            <Diagram highlight={visual.highlight} stage={visual.stage} />
          </div>
          {visual.stage && (
            <p className="mt-1 text-center text-xs text-muted-foreground">
              {DIAGRAMS_BY_ID.get(visual.id)?.title}
            </p>
          )}
        </div>
      );
    }
    case "flow":
      return <FlowVisual title={visual.title} steps={visual.steps} active={visual.active} />;
    case "cycle":
      return <CycleVisual title={visual.title} centre={visual.centre} steps={visual.steps} active={visual.active} />;
    case "compare":
      return <CompareVisual columns={visual.columns} rows={visual.rows} />;
    case "equation":
      return <EquationVisual {...visual} />;
  }
}

function StepBox({ step, index, active, compact }: { step: FlowStep; index: number; active: boolean; compact?: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.12, duration: 0.3 }}
      className={cn(
        "rounded-xl border px-3 py-2 transition-colors duration-300",
        compact ? "w-[9.5rem]" : "w-full",
        active
          ? "border-primary bg-primary/15 shadow-[0_0_18px_-4px_var(--glow-blue)]"
          : "border-border/80 bg-secondary/40",
      )}
    >
      <div className="flex items-baseline gap-2">
        <span className={cn("text-xs font-semibold", active ? "text-primary" : "text-muted-foreground")}>
          {index + 1}
        </span>
        <span className="text-sm font-semibold leading-snug">{step.label}</span>
      </div>
      {step.detail && <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{step.detail}</p>}
    </motion.div>
  );
}

function FlowVisual({ title, steps, active }: { title?: string; steps: FlowStep[]; active?: number }) {
  // Short processes read left to right; longer ones wrap into a grid.
  const columns = steps.length <= 3 ? steps.length : steps.length === 4 ? 2 : 3;
  return (
    <div className="flex w-full max-w-2xl flex-col items-center gap-4">
      {title && <p className="text-center text-sm font-medium text-muted-foreground">{title}</p>}
      <div className="grid w-full gap-x-6 gap-y-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {steps.map((step, i) => (
          <div key={step.label} className="relative flex items-center">
            <StepBox step={step} index={i} active={active === i} />
            {i < steps.length - 1 && (i + 1) % columns !== 0 && (
              <ArrowRight className="absolute -right-5 size-4 text-muted-foreground" aria-hidden />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// Server and browser print long decimals differently, which React reports
// as a mismatch, so positions are rounded before they go into styles.
function round(value: number) {
  return Math.round(value * 100) / 100;
}

function CycleVisual({
  title,
  centre,
  steps,
  active,
}: {
  title?: string;
  centre?: string;
  steps: FlowStep[];
  active?: number;
}) {
  const n = steps.length;
  // Positions round an ellipse, starting at the top and going clockwise.
  const points = steps.map((_, i) => {
    const angle = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return { x: round(50 + 38 * Math.cos(angle)), y: round(50 + 36 * Math.sin(angle)) };
  });

  return (
    <div className="flex h-full w-full flex-col items-center">
      {title && <p className="text-center text-sm font-medium text-muted-foreground">{title}</p>}
      <div className="relative min-h-0 w-full max-w-xl flex-1" style={{ aspectRatio: "16 / 10" }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
          <ellipse cx={50} cy={50} rx={38} ry={36} fill="none" stroke="var(--border)" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
        </svg>
        {/* Direction-of-travel arrows between each pair of steps */}
        {points.map((p, i) => {
          const next = points[(i + 1) % n];
          const midAngle = -Math.PI / 2 + ((i + 0.5) / n) * Math.PI * 2;
          const mx = round(50 + 38 * Math.cos(midAngle));
          const my = round(50 + 36 * Math.sin(midAngle));
          const rotation = round((Math.atan2(next.y - p.y, next.x - p.x) * 180) / Math.PI);
          return (
            <ArrowRight
              key={`a${i}`}
              className="absolute size-4 -translate-x-1/2 -translate-y-1/2 text-muted-foreground"
              style={{ left: `${mx}%`, top: `${my}%`, transform: `translate(-50%, -50%) rotate(${rotation}deg)` }}
              aria-hidden
            />
          );
        })}
        {points.map((p, i) => (
          <div
            key={steps[i].label}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
          >
            <StepBox step={steps[i]} index={i} active={active === i} compact />
          </div>
        ))}
        {centre && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center font-heading text-sm font-semibold text-muted-foreground">
            {centre}
          </div>
        )}
      </div>
    </div>
  );
}

function CompareVisual({ columns, rows }: { columns: [string, string]; rows: { aspect: string; a: string; b: string }[] }) {
  return (
    <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-border/80">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-secondary/50">
            <th className="w-1/4 px-3 py-2 text-left font-medium text-muted-foreground" />
            <th className="px-3 py-2 text-left font-heading font-semibold text-primary">{columns[0]}</th>
            <th className="px-3 py-2 text-left font-heading font-semibold text-accent">{columns[1]}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <motion.tr
              key={row.aspect}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: i * 0.1 }}
              className="border-t border-border/60"
            >
              <td className="px-3 py-2 font-medium text-muted-foreground">{row.aspect}</td>
              <td className="px-3 py-2">{row.a}</td>
              <td className="px-3 py-2">{row.b}</td>
            </motion.tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EquationVisual({ reactants, products, over, note }: { reactants: string[]; products: string[]; over?: string; note?: string }) {
  const term = (t: string, i: number, list: string[], delay: number) => (
    <motion.span
      key={`${t}${i}`}
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: delay + i * 0.1 }}
      className="flex items-center gap-2"
    >
      <span className="rounded-lg bg-secondary/60 px-2.5 py-1.5 font-medium">{t}</span>
      {i < list.length - 1 && <span className="text-muted-foreground">+</span>}
    </motion.span>
  );
  return (
    <div className="flex max-w-2xl flex-col items-center gap-4 text-center">
      <div className="flex flex-wrap items-center justify-center gap-2 text-base">
        {reactants.map((t, i) => term(t, i, reactants, 0))}
        <span className="flex flex-col items-center px-1">
          {over && <span className="text-xs text-primary">{over}</span>}
          <ArrowRight className="size-6 text-primary" aria-hidden />
        </span>
        {products.map((t, i) => term(t, i, products, 0.3))}
      </div>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
    </div>
  );
}

function KeywordCard({ slide }: { slide: WhiteboardSlide }) {
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <p className="font-heading text-2xl font-semibold text-balance">{slide.heading}</p>
      {slide.keywords.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2">
          {slide.keywords.map((k) => (
            <span key={k} className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-sm text-primary">
              {k}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function EmptyBoard() {
  return (
    <div className="flex max-w-xs flex-col items-center gap-3 text-center text-sm text-muted-foreground">
      <Sparkles className="size-6 text-primary" aria-hidden />
      <p>Diagrams and key points appear here as Novus explains.</p>
    </div>
  );
}
