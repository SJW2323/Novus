// Bundles the revision library in content/resources/**/*.md into
// src/content/resources.json, which the app reads. Run after editing any of
// the files:  node scripts/build-resources.mjs
//
// Each file starts with a header block of "key: value" lines between two
// "---" lines (slug, board, category, unit, title, topic, free, order,
// summary), followed by the page in Markdown. An optional final section
// "## Check yourself" holds "Q:" / "A:" pairs, shown as tap-to-reveal
// questions.
import { readFileSync, readdirSync, writeFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const SOURCE = join(ROOT, "content/resources");
const OUT = join(ROOT, "src/content/resources.json");
const BOARDS = new Set(["AQA", "WJEC", "ALL"]);
const CATEGORIES = new Set(["topic", "exam-technique", "practical", "maths"]);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : path.endsWith(".md") ? [path] : [];
  });
}

function parse(path) {
  const raw = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) throw new Error(`${relative(ROOT, path)}: missing --- header`);
  const header = Object.fromEntries(
    match[1].split("\n").filter(Boolean).map((line) => {
      const i = line.indexOf(":");
      // Values may be wrapped in quotes (needed when they contain a colon).
      return [line.slice(0, i).trim(), line.slice(i + 1).trim().replace(/^"(.*)"$/, "$1")];
    }),
  );
  let body = match[2].trim();
  const checks = [];
  const checkIndex = body.search(/^## Check yourself\s*$/m);
  if (checkIndex !== -1) {
    const section = body.slice(checkIndex).split("\n").slice(1);
    body = body.slice(0, checkIndex).trim();
    let current = null;
    for (const line of section) {
      if (line.startsWith("Q:")) {
        current = { q: line.slice(2).trim(), a: "" };
        checks.push(current);
      } else if (line.startsWith("A:") && current) {
        current.a = line.slice(2).trim();
      } else if (current && line.trim()) {
        current.a += (current.a ? " " : "") + line.trim();
      }
    }
  }

  const resource = {
    slug: header.slug,
    board: header.board,
    category: header.category,
    unit: header.unit || null,
    title: header.title,
    topic: header.topic || null,
    summary: header.summary || "",
    free: header.free === "true",
    order: Number(header.order ?? 0),
    body,
    checks,
  };
  const where = relative(ROOT, path);
  if (!resource.slug || !/^[a-z0-9-]+$/.test(resource.slug)) throw new Error(`${where}: bad slug`);
  if (!BOARDS.has(resource.board)) throw new Error(`${where}: bad board ${resource.board}`);
  if (!CATEGORIES.has(resource.category)) throw new Error(`${where}: bad category ${resource.category}`);
  if (!resource.title) throw new Error(`${where}: missing title`);
  if (checks.some((c) => !c.q || !c.a)) throw new Error(`${where}: a check question is missing its answer`);
  return resource;
}

const resources = walk(SOURCE).map(parse);
const slugs = new Set();
for (const r of resources) {
  if (slugs.has(r.slug)) throw new Error(`duplicate slug ${r.slug}`);
  slugs.add(r.slug);
}
resources.sort((a, b) => a.board.localeCompare(b.board) || a.category.localeCompare(b.category) || a.order - b.order);
writeFileSync(OUT, JSON.stringify(resources, null, 1) + "\n");
const words = resources.reduce((n, r) => n + r.body.split(/\s+/).length, 0);
console.log(`Bundled ${resources.length} resources (${words.toLocaleString()} words) into ${relative(ROOT, OUT)}`);
