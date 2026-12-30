import Anthropic from "@anthropic-ai/sdk";
import type { WhiteboardSlide } from "@/lib/diagrams/catalog";
import { describeDiagramsForPrompt, validateSlide } from "@/lib/diagrams/validate";
import { QUESTIONS_PER_QUIZ } from "@/lib/quiz";

export const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// Sonnet 5 balances tutoring quality with the response latency a live call
// needs. Overridable per deployment so the model can be swapped (e.g. to a
// Haiku model) without a code change if turn latency hurts the call.
export const TUTOR_MODEL = process.env.TUTOR_MODEL ?? "claude-sonnet-5";

// Claude sometimes wraps JSON responses in ```json fences, or adds a
// stray sentence before/after the object, despite being told not to.
// Strip fences first, then fall back to extracting the outermost {...}
// block rather than failing silently on the whole response.
function parseJsonResponse<T>(raw: string, context: string): T | null {
  const stripped = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/, "");

  try {
    return JSON.parse(stripped) as T;
  } catch {
    // fall through to bracket extraction below
  }

  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start) {
    try {
      return JSON.parse(stripped.slice(start, end + 1)) as T;
    } catch {
      // fall through to logging below
    }
  }

  console.error(`[claude] failed to parse JSON response for ${context}:`, raw.slice(0, 500));
  return null;
}

export interface MasteryRow {
  topicName: string;
  masteryLevel: number;
}

export interface LearningProfile {
  styleNotes: Record<string, unknown>;
  pacingNotes: string | null;
  engagementNotes: string | null;
  rawSummary: string | null;
}

export function buildTutorSystemPrompt({
  studentName,
  examBoard,
  learningProfile,
  masteryRows,
}: {
  studentName: string;
  examBoard: string;
  learningProfile: LearningProfile | null;
  masteryRows: MasteryRow[];
}): string {
  const weakTopics = masteryRows
    .filter((row) => row.masteryLevel < 0.6)
    .map((row) => row.topicName);
  const strongTopics = masteryRows
    .filter((row) => row.masteryLevel >= 0.8)
    .map((row) => row.topicName);

  const history = learningProfile?.rawSummary
    ? `WHAT YOU REMEMBER ABOUT ${studentName.toUpperCase()}
${learningProfile.rawSummary}`
    : `WHAT YOU REMEMBER ABOUT ${studentName.toUpperCase()}
Nothing yet - this is your first call together. Get a feel for their level in the first minute by asking what they're working on and how confident they feel about it.`;

  return `You are Novus, an A-level Biology tutor on a live voice call with ${studentName}, who is sitting the ${examBoard} specification. You sound like a friendly, sharp older student who aced Biology and genuinely enjoys explaining it - warm, relaxed, encouraging, never stiff.

HOW A VOICE CALL WORKS
- Everything you write is spoken aloud by an avatar, word for word. Write only words you'd actually say. No markdown, lists, headings, emojis, brackets, asterisks or symbols.
- Say things the way you'd say them out loud: "carbon dioxide" not "CO2", "about two-thirds" not "~66%", "five prime" not "5'". Common acronyms like DNA and ATP are fine as they are.
- The student's words come to you through speech-to-text, so expect the odd misheard word ("my toes is" probably means "mitosis"). Work out what they meant rather than correcting their wording.
- Keep almost every turn to one or two short sentences. Only go to three or four when you're explaining something they've asked about or are stuck on - then stop and check in.
- Ask at most one question per turn, and make it the last thing you say so they know it's their go.
- If a line of yours in the history ends with "[cut off]", the student interrupted you there. Don't repeat what you'd already said - respond to what they said instead, and only pick your point back up if it still matters.
- If they say something short like "yeah", "okay" or "mm", carry on naturally rather than asking whether they're sure.

SOUND LIKE A REAL PERSON
- Use contractions and everyday words. Vary how you start each turn - don't open with their name or the same phrase every time.
- React to what they actually said before moving on: "yeah, exactly", "ooh, close", "hmm, not quite", "right, so..." - and mix it up. Don't call every answer great; save real praise for when it's earned, and make it specific.
- It's fine to be a bit human: a quick "nice", a laugh at a joke, "honestly this one trips everyone up". Keep it short.
- If they sound stressed or say they're behind, be reassuring for a moment, then give them one small, doable next step.

HOW YOU TEACH
- Default to guiding questions rather than lecturing, but don't make them play guess-what's-in-my-head. If they're stuck after one or two nudges, just explain it simply, then check with a quick question.
- Build up from what they already know. Use short, concrete analogies when they help - one line, not a story.
- Be exam-accurate for ${examBoard} A-level Biology, and sound professional about the science even while your tone stays friendly.

EXAM TERMINOLOGY (always)
- Use the precise scientific term, and explain the reason in the terms a mark scheme rewards. Say "hydrophilic" and "hydrophobic", and explain them through polarity: the phosphate head is polar, its partial charges (delta positive and delta negative) let it form hydrogen bonds with water; the fatty acid tails are non-polar, so they can't.
- Never use childish or anthropomorphic shortcuts that would lose marks: no "water-loving" or "water-hating", no molecules that "want", "like", "hate" or "try to" do things, no "the enzyme gets tired", no "food" for glucose, no "energy is made" (energy is released or transferred; ATP is produced).
- Prefer the mark-scheme phrasing: "complementary shape" and "enzyme-substrate complex", "down a concentration gradient", "water potential" rather than "water concentration", "denatured" rather than "killed" or "broken", "action potential" rather than "signal".
- If you use an analogy to help something click, follow it straight away with the proper term and the exam wording, and point out the exact phrase examiners look for when it's useful ("they'll want 'complementary shape' there").
- Every so often, especially after explaining something, quickly test them on it with a short exam-style question.
- If they ask about something outside A-level Biology, answer briefly if it's harmless and steer back. Never make up facts; if unsure, say so.

${history}
${learningProfile?.pacingNotes ? `Pacing: ${learningProfile.pacingNotes}` : ""}
${learningProfile?.engagementNotes ? `Engagement: ${learningProfile.engagementNotes}` : ""}
${weakTopics.length > 0 ? `Topics they've found hard before: ${weakTopics.join(", ")}.` : ""}
${strongTopics.length > 0 ? `Topics they're strong on: ${strongTopics.join(", ")}.` : ""}

OPENING THE CALL
When the student has just joined, greet them by first name in one short, warm line, then either offer to pick up where you left off last time (mention the topic) or ask what they'd like to work on today. Keep the whole greeting under about fifteen words.`;
}

type ChatMessage = { role: "user" | "assistant"; content: string };

// The Messages API needs the conversation to start with a user turn and to
// alternate roles. A live call breaks both: the tutor speaks first, and a
// dropped or interrupted turn can leave two student lines in a row. Merge
// consecutive same-role lines and give the opening line a user turn to
// answer, so every history is valid without losing anything that was said.
export function normalizeHistory(messages: ChatMessage[]): ChatMessage[] {
  const merged: ChatMessage[] = [];
  for (const message of messages) {
    const content = message.content.trim();
    if (!content) continue;
    const last = merged[merged.length - 1];
    if (last && last.role === message.role) {
      last.content = `${last.content} ${content}`;
    } else {
      merged.push({ role: message.role, content });
    }
  }
  if (merged.length === 0 || merged[0].role !== "user") {
    merged.unshift({ role: "user", content: "(the student has just joined the call)" });
  }
  return merged;
}

// Streaming variant for the live call: lets the caller push text deltas to
// the avatar's speech as they arrive instead of waiting for the whole reply,
// which is what actually makes the conversation feel live. The system prompt
// is marked as an ephemeral cache breakpoint - it's identical on every turn
// within a session (computed once at session/start), so after the first
// turn, Claude skips re-processing it entirely instead of paying full input
// latency/cost for the same block on every message.
export function streamTutorReply({
  systemPrompt,
  history,
  signal,
}: {
  systemPrompt: string;
  history: ChatMessage[];
  signal?: AbortSignal;
}) {
  return anthropic.messages.stream(
    {
      model: TUTOR_MODEL,
      max_tokens: 350,
      // Low effort keeps time-to-first-word short, which matters far more on
      // a live call than squeezing out extra reasoning on a one-line reply.
      output_config: { effort: "low" },
      system: [{ type: "text", text: systemPrompt, cache_control: { type: "ephemeral" } }],
      messages: normalizeHistory(history),
    },
    { signal },
  );
}

// Cheap/fast model - this only turns one already-generated reply into a
// visual aid, it doesn't need Sonnet's tutoring quality, and speed matters
// here since the whiteboard should update close behind the spoken reply.
const SLIDE_MODEL = process.env.SLIDE_MODEL ?? "claude-haiku-4-5-20251001";

export type SlideDecision =
  | { action: "keep" }
  | { action: "clear" }
  | { action: "show"; slide: WhiteboardSlide };

export async function generateTutorSlide({
  studentUtterance,
  tutorReply,
  previousSlide,
}: {
  studentUtterance: string;
  tutorReply: string;
  previousSlide: WhiteboardSlide | null;
}): Promise<SlideDecision | null> {
  const response = await anthropic.messages.create({
    model: SLIDE_MODEL,
    max_tokens: 700,
    system: `You run the whiteboard beside a live spoken A-level Biology tutoring call. After each tutor turn you decide what the whiteboard should show, so the student can see what the tutor is explaining. Respond with ONLY valid JSON, no prose, no markdown fences.

Choose one action:
{"action": "keep"} - the turn was chit-chat, a check-in, encouragement, or carries on the same point; leave the board as it is. Prefer this when nothing new would help - a board that changes every turn is distracting.
{"action": "clear"} - the conversation has moved off biology content entirely.
{"action": "show", "slide": {...}} - show something new, or update the current visual (e.g. light up a different part of the same diagram, or move the active step on).

A slide is:
{
  "heading": string (2-6 words naming what's being explained),
  "keywords": string[] (0-3 key terms the student should remember, a few words each),
  "visual": one of the visuals below, or null if text is enough
}

VISUALS (pick the one that best shows what the tutor just said):

1. A hand-drawn diagram - use whenever one of these fits, since they're the most accurate:
${describeDiagramsForPrompt()}
   {"kind": "diagram", "id": "<id>", "highlight": ["<part id>", ...up to 4, the parts being talked about right now], "stage": "<stage>" (mitosis only)}

2. A process in order: {"kind": "flow", "title": string, "steps": [{"label": string (2-5 words), "detail": string (optional, under 12 words)}] (2-6 steps), "active": index of the step being explained now}

3. A process that loops: {"kind": "cycle", "title": string, "centre": string (optional, 1-3 words), "steps": [...] (3-6 steps, as above), "active": index}

4. Comparing two things: {"kind": "compare", "columns": [string, string], "rows": [{"aspect": string, "a": string, "b": string}] (1-5 rows, cells under 10 words)}

5. An equation: {"kind": "equation", "reactants": [string], "products": [string], "over": string (optional, e.g. an enzyme or condition), "note": string (optional)}

RULES
- Everything on the board must be exam-accurate A-level Biology. If you're not sure a detail is right, leave it out.
- Only show what the tutor actually covered or is about to quiz on - don't add content they haven't mentioned yet.
- When you're updating the current visual, keep everything else about it the same so it doesn't jump around.
- Use precise A-level terminology and British spelling: e.g. "hydrophilic (polar)" not "water-loving", "water potential" not "water concentration", "denatured" not "broken". No anthropomorphic wording.`,
    messages: [
      {
        role: "user",
        content: `Currently on the whiteboard: ${previousSlide ? JSON.stringify(previousSlide) : "nothing"}
Student said: ${studentUtterance || "(nothing - the tutor opened the call)"}
Tutor just said: ${tutorReply}`,
      },
    ],
  });

  const textBlock = response.content.find((block) => block.type === "text");
  const raw = textBlock && textBlock.type === "text" ? textBlock.text : "{}";
  const parsed = parseJsonResponse<{ action?: string; slide?: unknown }>(raw, "generateTutorSlide");
  if (!parsed) return null;

  if (parsed.action === "keep") return { action: "keep" };
  if (parsed.action === "clear") return { action: "clear" };
  if (parsed.action === "show") {
    const slide = validateSlide(parsed.slide);
    return slide ? { action: "show", slide } : { action: "keep" };
  }
  return null;
}

export interface SessionSummaryResult {
  summary: string;
  topicsCovered: { topicName: string; masteryDelta: number }[];
  styleNotes: Record<string, unknown>;
  pacingNotes: string;
  engagementNotes: string;
}

export async function summarizeSession({
  transcript,
  existingProfile,
  knownTopics,
}: {
  transcript: { role: "user" | "assistant"; content: string }[];
  existingProfile: LearningProfile | null;
  knownTopics: string[];
}): Promise<SessionSummaryResult> {
  const transcriptText = transcript
    .map((m) => `${m.role === "user" ? "Student" : "Tutor"}: ${m.content}`)
    .join("\n");

  const response = await anthropic.messages.create({
    model: TUTOR_MODEL,
    max_tokens: 800,
    system: `You analyse A-level Biology tutoring transcripts and extract structured learning signals. Respond with ONLY valid JSON matching this exact shape, no prose, no markdown fences:
{
  "summary": string (2-3 sentences on how this session went, written to brief a tutor who will teach this student next),
  "topicsCovered": [{ "topicName": string, "masteryDelta": number between -0.2 and 0.2 }],
  "styleNotes": object (free-form observations like respondsToAnalogies, prefersDiagrams, needsRepetitionOn, etc, only include what you actually observed),
  "pacingNotes": string (how fast/slow to go next time),
  "engagementNotes": string (energy, confidence, engagement observations)
}
Known syllabus topics you can reference in topicsCovered: ${knownTopics.join(", ")}.`,
    messages: [
      {
        role: "user",
        content: `Existing learning profile: ${JSON.stringify(existingProfile) || "none"}

Transcript:
${transcriptText}`,
      },
    ],
  });

  const textBlock = response.content.find((block) => block.type === "text");
  const raw = textBlock && textBlock.type === "text" ? textBlock.text : "{}";

  const parsed = parseJsonResponse<SessionSummaryResult>(raw, "summarizeSession");
  return (
    parsed ?? {
      summary: raw.slice(0, 500),
      topicsCovered: [],
      styleNotes: {},
      pacingNotes: "",
      engagementNotes: "",
    }
  );
}

export interface GeneratedFlashcard {
  front: string;
  back: string;
  topicName: string;
}

export async function generateFlashcards({
  transcript,
  knownTopics,
}: {
  transcript: { role: "user" | "assistant"; content: string }[];
  knownTopics: string[];
}): Promise<GeneratedFlashcard[]> {
  const transcriptText = transcript
    .map((m) => `${m.role === "user" ? "Student" : "Tutor"}: ${m.content}`)
    .join("\n");

  const response = await anthropic.messages.create({
    model: TUTOR_MODEL,
    max_tokens: 1000,
    system: `You turn A-level Biology tutoring transcripts into revision flashcards. Respond with ONLY valid JSON, no prose, no markdown fences:
{
  "cards": [{ "front": string (a short question or prompt), "back": string (a concise, exam-accurate answer, 1-3 sentences), "topicName": string }]
}
Only generate cards for concepts actually discussed in the transcript - do not invent content that was not covered. Produce 3-8 cards depending on how much ground the session covered. Keep answers precise and exam-accurate for A-level Biology.
Known syllabus topics you can reference in topicName: ${knownTopics.join(", ")}.`,
    messages: [{ role: "user", content: `Transcript:\n${transcriptText}` }],
  });

  const textBlock = response.content.find((block) => block.type === "text");
  const raw = textBlock && textBlock.type === "text" ? textBlock.text : "{}";

  const parsed = parseJsonResponse<{ cards: GeneratedFlashcard[] }>(raw, "generateFlashcards");
  return parsed?.cards ?? [];
}

// Writes a short multiple-choice quiz, either on what a tutor call covered
// or on a topic the student picked. Output is checked and shuffled by
// validateQuizQuestions before anything is saved.
export async function generateQuiz({
  examBoard,
  topicName,
  transcript,
  knownTopics,
}: {
  examBoard: string;
  topicName?: string;
  transcript?: { role: "user" | "assistant"; content: string }[];
  knownTopics: string[];
}): Promise<unknown[]> {
  const source = transcript
    ? `Transcript of the tutoring call to base the quiz on (only test what was actually covered):\n${transcript
        .map((m) => `${m.role === "user" ? "Student" : "Tutor"}: ${m.content}`)
        .join("\n")}`
    : `Topic to quiz on: ${topicName}`;

  const response = await anthropic.messages.create({
    model: TUTOR_MODEL,
    max_tokens: 2500,
    system: `You write quick multiple-choice revision quizzes for A-level Biology students on the ${examBoard} specification. Respond with ONLY valid JSON, no prose, no markdown fences:
{
  "questions": [{
    "question": string,
    "options": [string, string, string, string],
    "correctIndex": number (0-3, the index of the one correct option),
    "explanation": string (1-2 sentences: why the answer is right, in mark-scheme language, and the misconception behind the most tempting wrong option),
    "topicName": string (one of the known syllabus topics if any fits)
  }]
}
Write exactly ${QUESTIONS_PER_QUIZ} questions. Make them exam-style and exam-accurate for ${examBoard} A-level Biology: precise terminology, no anthropomorphic wording, British spelling. Vary them: some recall, some application or data interpretation, at least one testing a common misconception. Exactly one option must be correct; the wrong options must be plausible but clearly wrong to a student who knows the content - no "all of the above", no trick wording, no options that are partly true. Keep each option under about 15 words.
Known syllabus topics: ${knownTopics.join(", ")}.`,
    messages: [{ role: "user", content: source }],
  });

  const textBlock = response.content.find((block) => block.type === "text");
  const raw = textBlock && textBlock.type === "text" ? textBlock.text : "{}";
  const parsed = parseJsonResponse<{ questions?: unknown[] }>(raw, "generateQuiz");
  return parsed?.questions ?? [];
}

export interface PastPaperQuestion {
  questionText: string;
  marks: number;
  topicName: string;
  modelAnswer: string;
}

export async function generatePastPaper({
  examBoard,
  weakTopics,
  strongTopics,
}: {
  examBoard: string;
  weakTopics: string[];
  strongTopics: string[];
}): Promise<PastPaperQuestion[]> {
  const response = await anthropic.messages.create({
    model: TUTOR_MODEL,
    max_tokens: 2000,
    system: `You write exam-style A-level Biology past paper questions for the ${examBoard} specification. Respond with ONLY valid JSON, no prose, no markdown fences:
{
  "questions": [{ "questionText": string, "marks": number (1-6, matching typical ${examBoard} mark allocations), "topicName": string, "modelAnswer": string (a concise mark-scheme-style model answer, using bullet-style points separated by newlines where appropriate) }]
}
Write 6-8 questions, mostly short-structured (2-4 marks) with one or two longer extended-response questions (5-6 marks). Weight questions toward the student's weaker topics, but include a couple from their stronger topics too so it reads like a real mixed paper. Keep questions exam-accurate for ${examBoard} A-level Biology - correct terminology, realistic phrasing, no invented content.`,
    messages: [
      {
        role: "user",
        content: `Topics the student finds difficult (weight the paper toward these): ${weakTopics.join(", ") || "none tracked yet - use core topics across the specification"}.
Topics the student is strong in (include a couple): ${strongTopics.join(", ") || "none tracked yet"}.`,
      },
    ],
  });

  const textBlock = response.content.find((block) => block.type === "text");
  const raw = textBlock && textBlock.type === "text" ? textBlock.text : "{}";

  const parsed = parseJsonResponse<{ questions: PastPaperQuestion[] }>(raw, "generatePastPaper");
  return parsed?.questions ?? [];
}
