# Novus

An AI tutor for A-level Biology that students talk to like a video call. Anam
renders the face and voice; Claude is the brain deciding what the tutor says;
Supabase stores accounts and the per-student learning memory that makes each
session more personalized than the last.

## Stack

- Next.js 16 (App Router, TypeScript, Tailwind, shadcn/ui on Base UI)
- Supabase (Postgres + Auth + RLS)
- Anthropic Claude (`@anthropic-ai/sdk`) — the tutor's brain
- Anam AI (`@anam-ai/js-sdk`) — the realistic talking avatar, driven entirely
  by Claude's text via `anamClient.talk()` (Anam's own LLM is disabled)

## Setup

See [DEPLOY.md](DEPLOY.md) for the full step-by-step setup (Supabase,
Anthropic, Anam, Stripe, Vercel) and a checklist for testing a live call.
For local development, copy `.env.example` to `.env.local`, fill it in, then
run `npm install` and `npm run dev`.

## How a session works

1. `/tutor` calls `POST /api/session/start`, which checks the student's plan,
   builds Claude's system prompt from their `learning_profile` and
   `student_topic_mastery`, and mints an Anam session token (Anam's own LLM
   is off; voice-detection settings are passed here).
2. Once the avatar is connected the browser sends a `kickoff` turn, so the
   tutor greets the student first.
3. Anam's speech-to-text hands the browser each finished line. The browser
   holds it for a moment (`MERGE_WINDOW_MS`) in case the student carries on,
   then sends it to `POST /api/tutor/turn`, which saves it, streams Claude's
   reply back, and saves the reply.
4. The browser streams the reply into `createTalkMessageStream()` as it
   arrives. If the student starts talking (`USER_SPEECH_STARTED`), the turn
   is aborted and the avatar interrupted; the cut-short reply is saved with
   a `[cut off]` marker so Claude knows what the student actually heard.
5. Hanging up, closing the tab (a `sendBeacon`), or the next session start
   (for calls left open over two hours) runs `finalizeSession` once: it
   summarises the call, updates the learning profile and topic mastery, and
   generates flashcards on Silver and Gold.
