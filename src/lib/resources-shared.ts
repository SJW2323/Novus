// Library types and helpers that are safe to use in the browser.

export type ResourceBoard = "AQA" | "WJEC" | "ALL";
export type ResourceCategory = "topic" | "exam-technique" | "practical" | "maths";

export interface ResourceCheck {
  q: string;
  a: string;
}

export interface Resource {
  slug: string;
  board: ResourceBoard;
  category: ResourceCategory;
  unit: string | null;
  title: string;
  topic: string | null;
  summary: string;
  free: boolean;
  order: number;
  body: string;
  checks: ResourceCheck[];
  // Set when the admin area has changed this page.
  edited?: boolean;
  published?: boolean;
}

export const CATEGORY_LABELS: Record<ResourceCategory, string> = {
  topic: "Topic notes",
  "exam-technique": "Exam technique",
  practical: "Required practicals",
  maths: "Maths skills",
};

// "Check yourself" questions are kept at the end of the body when a page is
// edited in the admin area, in the same Q:/A: format as the source files.
export function splitChecks(body: string): { body: string; checks: ResourceCheck[] } {
  const index = body.search(/^## Check yourself\s*$/m);
  if (index === -1) return { body: body.trim(), checks: [] };
  const checks: ResourceCheck[] = [];
  let current: ResourceCheck | null = null;
  for (const line of body.slice(index).split("\n").slice(1)) {
    if (line.startsWith("Q:")) {
      current = { q: line.slice(2).trim(), a: "" };
      checks.push(current);
    } else if (line.startsWith("A:") && current) {
      current.a = line.slice(2).trim();
    } else if (current && line.trim()) {
      current.a += (current.a ? " " : "") + line.trim();
    }
  }
  return { body: body.slice(0, index).trim(), checks: checks.filter((c) => c.q && c.a) };
}

export function joinChecks(body: string, checks: ResourceCheck[]): string {
  if (checks.length === 0) return body;
  return `${body}\n\n## Check yourself\n${checks.map((c) => `Q: ${c.q}\nA: ${c.a}`).join("\n\n")}`;
}

