import {
  DIAGRAMS,
  DIAGRAMS_BY_ID,
  type FlowStep,
  type WhiteboardSlide,
  type WhiteboardVisual,
} from "@/lib/diagrams/catalog";

// Claude's choice of slide is checked here before it reaches a student's
// screen: anything that isn't a known diagram, part or shape is dropped, and
// every piece of text is trimmed to a length the whiteboard can show. A bad
// reply degrades to "no visual" rather than a broken or overflowing board.

const MAX = { heading: 48, keyword: 28, label: 34, detail: 70, cell: 60, term: 32 };

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const clean = value.replace(/\s+/g, " ").trim();
  if (!clean) return null;
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

function steps(value: unknown, maxSteps: number): FlowStep[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((s) => {
      const label = text((s as FlowStep)?.label, MAX.label);
      if (!label) return null;
      const detail = text((s as FlowStep)?.detail, MAX.detail);
      return detail ? { label, detail } : { label };
    })
    .filter((s): s is FlowStep => s !== null)
    .slice(0, maxSteps);
}

function activeIndex(value: unknown, length: number): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < length
    ? value
    : undefined;
}

function terms(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((t) => text(t, MAX.term))
    .filter((t): t is string => t !== null)
    .slice(0, 4);
}

export function validateVisual(raw: unknown): WhiteboardVisual | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;

  switch (v.kind) {
    case "diagram": {
      const spec = typeof v.id === "string" ? DIAGRAMS_BY_ID.get(v.id) : undefined;
      if (!spec) return null;
      const partIds = new Set(spec.parts.map((p) => p.id));
      const highlight = Array.isArray(v.highlight)
        ? v.highlight.filter((h): h is string => typeof h === "string" && partIds.has(h)).slice(0, 4)
        : [];
      const stage =
        typeof v.stage === "string" && spec.stages?.includes(v.stage) ? v.stage : spec.stages?.[0];
      return stage ? { kind: "diagram", id: spec.id, highlight, stage } : { kind: "diagram", id: spec.id, highlight };
    }
    case "flow":
    case "cycle": {
      const list = steps(v.steps, v.kind === "flow" ? 6 : 6);
      if (list.length < 2) return null;
      const title = text(v.title, MAX.heading) ?? undefined;
      const active = activeIndex(v.active, list.length);
      if (v.kind === "flow") return { kind: "flow", title, steps: list, active };
      const centre = text(v.centre, MAX.term) ?? undefined;
      return { kind: "cycle", title, centre, steps: list, active };
    }
    case "compare": {
      const cols = Array.isArray(v.columns) ? v.columns : [];
      const a = text(cols[0], MAX.label);
      const b = text(cols[1], MAX.label);
      if (!a || !b) return null;
      const rows = (Array.isArray(v.rows) ? v.rows : [])
        .map((r) => {
          const row = r as Record<string, unknown>;
          const aspect = text(row?.aspect, MAX.label);
          const ra = text(row?.a, MAX.cell);
          const rb = text(row?.b, MAX.cell);
          return aspect && ra && rb ? { aspect, a: ra, b: rb } : null;
        })
        .filter((r): r is { aspect: string; a: string; b: string } => r !== null)
        .slice(0, 5);
      if (rows.length === 0) return null;
      return { kind: "compare", columns: [a, b], rows };
    }
    case "equation": {
      const reactants = terms(v.reactants);
      const products = terms(v.products);
      if (reactants.length === 0 || products.length === 0) return null;
      const over = text(v.over, MAX.term) ?? undefined;
      const note = text(v.note, MAX.detail) ?? undefined;
      return { kind: "equation", reactants, products, over, note };
    }
    default:
      return null;
  }
}

export function validateSlide(raw: unknown): WhiteboardSlide | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  const heading = text(s.heading, MAX.heading);
  if (!heading) return null;
  const keywords = Array.isArray(s.keywords)
    ? s.keywords
        .map((k) => text(k, MAX.keyword))
        .filter((k): k is string => k !== null)
        .slice(0, 3)
    : [];
  return { heading, keywords, visual: validateVisual(s.visual) };
}

// The menu of hand-built diagrams, written for Claude.
export function describeDiagramsForPrompt(): string {
  return DIAGRAMS.map((d) => {
    const parts = d.parts.length > 0 ? ` parts: ${d.parts.map((p) => p.id).join(", ")}` : "";
    const stages = d.stages ? ` stages: ${d.stages.join(", ")}` : "";
    return `- "${d.id}" (${d.useFor})${parts}${stages}`;
  }).join("\n");
}
