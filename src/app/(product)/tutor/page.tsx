"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  createClient as createAnamClient,
  AnamEvent,
  MessageRole,
  type AnamClient,
} from "@anam-ai/js-sdk";
import { Button } from "@/components/ui/button";
import { Mic, MicOff, PhoneOff } from "lucide-react";
import { Whiteboard } from "@/components/whiteboard";
import type { WhiteboardSlide } from "@/lib/diagrams/catalog";
import { cn } from "@/lib/utils";

const VIDEO_ELEMENT_ID = "novus-avatar-video";

// After Anam reports the end of a student's sentence, wait this long before
// answering in case they're only pausing for breath. If they start talking
// again inside the window, both parts go to the tutor as one turn - this is
// what stops the tutor jumping in on half a thought.
const MERGE_WINDOW_MS = 700;

type CallStatus = "idle" | "connecting" | "live" | "ended" | "error" | "trial-ended" | "time-up";

// What the tutor is doing right now, shown to the student so a short pause
// reads as "thinking" rather than "broken".
type TurnPhase = "listening" | "thinking" | "speaking";

interface TranscriptLine {
  id: string;
  role: "student" | "tutor";
  content: string;
}

export default function TutorPage() {
  const router = useRouter();
  const [status, setStatus] = useState<CallStatus>("idle");
  const [phase, setPhase] = useState<TurnPhase>("listening");
  const [muted, setMuted] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsSubscription, setNeedsSubscription] = useState(false);
  const [trialSecondsLeft, setTrialSecondsLeft] = useState<number | null>(null);
  const [slide, setSlide] = useState<WhiteboardSlide | null>(null);
  // The board's current contents, readable from inside the call's event
  // handlers (which are set up once and would otherwise see a stale value).
  const slideRef = useRef<WhiteboardSlide | null>(null);

  const clientRef = useRef<AnamClient | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const startedRef = useRef(false);
  const endedRef = useRef(false);
  const trialTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isTrialCall, setIsTrialCall] = useState(false);
  const trialIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const clearTrialTimers = useCallback(() => {
    if (trialTimeoutRef.current) clearTimeout(trialTimeoutRef.current);
    if (trialIntervalRef.current) clearInterval(trialIntervalRef.current);
    trialTimeoutRef.current = null;
    trialIntervalRef.current = null;
  }, []);

  const endCall = useCallback(
    async (redirect: boolean, finalStatus: CallStatus = "ended") => {
      if (endedRef.current) {
        if (redirect) router.push("/dashboard");
        return;
      }
      endedRef.current = true;
      clearTrialTimers();
      const client = clientRef.current;
      clientRef.current = null;
      if (client) {
        try {
          await client.stopStreaming();
        } catch {
          // already stopped
        }
      }

      // Keep an error (e.g. no microphone) on screen rather than replacing
      // it with "call ended" when the connection closes behind it.
      setStatus((s) => (s === "error" ? s : finalStatus));

      const sessionId = sessionIdRef.current;
      if (sessionId) {
        // Don't keep the student waiting on the wrap-up (summary, memory,
        // flashcards) - it carries on server-side either way.
        const wrapUp = fetch("/api/session/end", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId }),
          keepalive: true,
        }).catch(() => {});
        if (!redirect) await wrapUp;
      }

      if (redirect) router.push("/dashboard");
    },
    [router, clearTrialTimers],
  );

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [transcript]);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    // ---- turn-taking state (refs, so event handlers always see the latest) ----
    let pendingText = "";
    let mergeTimer: ReturnType<typeof setTimeout> | null = null;
    let turnAbort: AbortController | null = null;
    let currentCorrelationId: string | null = null;
    let tutorSpeaking = false;
    let lastReplyInterrupted = false;
    let turnCounter = 0;

    function cancelMergeTimer() {
      if (mergeTimer) clearTimeout(mergeTimer);
      mergeTimer = null;
    }

    // Stop whatever the tutor is doing for the current turn - used when the
    // student starts talking over it.
    function interruptCurrentTurn() {
      if (turnAbort) {
        turnAbort.abort();
        turnAbort = null;
      }
      if (tutorSpeaking) {
        lastReplyInterrupted = true;
        tutorSpeaking = false;
        try {
          clientRef.current?.interruptPersona();
        } catch {
          // nothing was playing
        }
      }
      currentCorrelationId = null;
      setPhase("listening");
    }

    // Slide requests can finish out of order if turns come quickly; only
    // the newest one is allowed to change the board.
    let slideRequestCounter = 0;

    async function fetchSlide(sessionId: string, studentUtterance: string, tutorReply: string) {
      const requestId = ++slideRequestCounter;
      try {
        const res = await fetch("/api/tutor/slide", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            studentUtterance,
            tutorReply,
            previousSlide: slideRef.current,
          }),
        });
        if (!res.ok || requestId !== slideRequestCounter) return;
        const decision = (await res.json()) as
          | { action: "keep" }
          | { action: "clear" }
          | { action: "show"; slide: WhiteboardSlide };
        if (requestId !== slideRequestCounter) return;
        if (decision.action === "show") {
          slideRef.current = decision.slide;
          setSlide(decision.slide);
        } else if (decision.action === "clear") {
          slideRef.current = null;
          setSlide(null);
        }
      } catch {
        // the whiteboard is a supplementary visual aid - failing silently is fine
      }
    }

    async function runTurn(
      client: AnamClient,
      sessionId: string,
      studentUtterance: string | null,
    ) {
      interruptCurrentTurn();

      const turnId = ++turnCounter;
      const correlationId = `turn-${sessionId}-${turnId}`;
      const abort = new AbortController();
      turnAbort = abort;
      currentCorrelationId = correlationId;
      const previousReplyInterrupted = lastReplyInterrupted;
      lastReplyInterrupted = false;
      setPhase("thinking");

      let fullReply = "";
      let wasCutOff = false;

      try {
        const res = await fetch("/api/tutor/turn", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            studentUtterance === null
              ? { sessionId, kickoff: true }
              : { sessionId, studentUtterance, previousReplyInterrupted },
          ),
          signal: abort.signal,
        });

        if (!res.ok || !res.body) {
          if (res.status === 409 || res.status === 429) {
            const body = await res.json().catch(() => ({}));
            setErrorMessage(body.error ?? "This session has ended.");
          }
          return;
        }

        // Stream text straight into the avatar's speech as it arrives from
        // Claude, instead of waiting for the whole reply.
        const talkStream = client.createTalkMessageStream(correlationId);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (turnId !== turnCounter || !talkStream.isActive()) {
            // The student talked over this reply - stop feeding it.
            wasCutOff = true;
            abort.abort();
            break;
          }
          const chunk = decoder.decode(value, { stream: true });
          if (!chunk) continue;
          if (!fullReply) {
            tutorSpeaking = true;
            setPhase("speaking");
          }
          fullReply += chunk;
          await talkStream.streamMessageChunk(chunk, false);
        }

        if (talkStream.isActive()) {
          await talkStream.endMessage();
          // Anam normally tells us when the avatar finishes speaking; this
          // is a fallback so the indicator can't get stuck on "Speaking"
          // if that event never arrives (roughly 2.7 spoken words a second).
          const words = fullReply.split(/\s+/).filter(Boolean).length;
          setTimeout(() => {
            if (turnId === turnCounter && tutorSpeaking) {
              tutorSpeaking = false;
              setPhase("listening");
            }
          }, words * 370 + 1500);
        }
      } catch {
        // An aborted or dropped turn shouldn't kill the call - the student
        // can just keep talking.
        wasCutOff = wasCutOff || abort.signal.aborted;
      } finally {
        if (turnAbort === abort) turnAbort = null;
        if (turnId === turnCounter && !fullReply) setPhase("listening");
      }

      if (fullReply.trim()) {
        setTranscript((prev) => [
          ...prev,
          {
            id: correlationId,
            role: "tutor",
            content: wasCutOff ? `${fullReply.trim()}…` : fullReply.trim(),
          },
        ]);
        if (!wasCutOff) {
          // Don't block the call on this - the slide can lag a beat behind
          // speech, it's a supplementary visual aid, not the conversation.
          fetchSlide(sessionId, studentUtterance ?? "", fullReply);
        }
      }
    }

    function flushStudentTurn(client: AnamClient, sessionId: string) {
      cancelMergeTimer();
      const text = pendingText.trim();
      pendingText = "";
      if (!text) return;
      setTranscript((prev) => [
        ...prev,
        { id: `student-${Date.now()}`, role: "student", content: text },
      ]);
      runTurn(client, sessionId, text);
    }

    async function start() {
      setStatus("connecting");
      try {
        const res = await fetch("/api/session/start", { method: "POST" });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          if (body.code === "NO_SUBSCRIPTION" || body.code === "LIMIT_REACHED") {
            setNeedsSubscription(true);
          }
          throw new Error(body.error ?? "Failed to start session");
        }
        const { sessionToken, sessionId, isTrial, trialSeconds, callSeconds } = (await res.json()) as {
          sessionToken: string;
          sessionId: string;
          isTrial?: boolean;
          trialSeconds?: number;
          callSeconds?: number;
        };
        sessionIdRef.current = sessionId;

        const client = createAnamClient(sessionToken);
        clientRef.current = client;

        client.addListener(AnamEvent.SESSION_READY, () => {
          setStatus("live");
          // The tutor opens the call, like a real tutor would, instead of
          // sitting in silence until the student speaks.
          runTurn(client, sessionId, null);

          // Every call has a time allowance (the trial's 2 minutes, or what's
          // left of the plan's weekly minutes). Count it down and end the
          // call cleanly when it runs out.
          const limitSeconds = isTrial ? trialSeconds : callSeconds;
          setIsTrialCall(!!isTrial);
          if (limitSeconds) {
            setTrialSecondsLeft(limitSeconds);
            trialIntervalRef.current = setInterval(() => {
              setTrialSecondsLeft((s) => (s !== null ? Math.max(0, s - 1) : s));
            }, 1000);
            trialTimeoutRef.current = setTimeout(() => {
              endCall(false, isTrial ? "trial-ended" : "time-up");
            }, limitSeconds * 1000);
          }
        });

        client.addListener(AnamEvent.MIC_PERMISSION_DENIED, () => {
          setErrorMessage(
            "Novus needs your microphone to hear you. Allow microphone access in your browser, then refresh this page.",
          );
          setStatus("error");
        });

        client.addListener(AnamEvent.CONNECTION_CLOSED, () => {
          setStatus((s) => (s === "ended" || s === "trial-ended" || s === "time-up" || s === "error" ? s : "ended"));
          endCall(false);
        });

        // Fires the moment the student starts making sound, before any
        // transcription - the earliest signal that it's their turn now.
        client.addListener(AnamEvent.USER_SPEECH_STARTED, () => {
          // They're carrying on from a pause: hold the turn open.
          cancelMergeTimer();
          // They're talking over the tutor (or over its thinking time).
          if (turnAbort || tutorSpeaking) interruptCurrentTurn();
        });

        client.addListener(AnamEvent.TALK_STREAM_INTERRUPTED, (correlationId) => {
          if (correlationId === currentCorrelationId) interruptCurrentTurn();
        });

        client.addListener(AnamEvent.MESSAGE_STREAM_EVENT_RECEIVED, (event) => {
          if (event.role === MessageRole.PERSONA) {
            // The avatar has finished saying its line out loud.
            if (event.endOfSpeech) {
              tutorSpeaking = false;
              if (!turnAbort) setPhase("listening");
            }
            return;
          }

          if (event.role !== MessageRole.USER || !event.endOfSpeech) return;
          const text = event.content.trim();
          if (!text) return;

          pendingText = pendingText ? `${pendingText} ${text}` : text;
          cancelMergeTimer();
          mergeTimer = setTimeout(() => flushStudentTurn(client, sessionId), MERGE_WINDOW_MS);
        });

        await client.streamToVideoElement(VIDEO_ELEMENT_ID);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : "Something went wrong");
        setStatus("error");
      }
    }

    // Closing the tab or navigating away still wraps the session up, so the
    // student's memory and flashcards update even without pressing hang up.
    function handlePageHide() {
      const sessionId = sessionIdRef.current;
      if (!sessionId || endedRef.current) return;
      endedRef.current = true;
      navigator.sendBeacon(
        "/api/session/end",
        new Blob([JSON.stringify({ sessionId })], { type: "text/plain" }),
      );
    }
    window.addEventListener("pagehide", handlePageHide);

    start();

    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      cancelMergeTimer();
      turnAbort?.abort();
      clearTrialTimers();
      handlePageHide();
      if (clientRef.current) {
        clientRef.current.stopStreaming().catch(() => {});
      }
    };
  }, [endCall, clearTrialTimers]);

  function toggleMute() {
    const client = clientRef.current;
    if (!client) return;
    if (muted) {
      client.unmuteInputAudio();
      setMuted(false);
    } else {
      client.muteInputAudio();
      setMuted(true);
    }
  }

  // Time left on this call, shown in the header once it's under 10 minutes
  // (always on the trial), so the end never comes as a surprise.
  const clock =
    trialSecondsLeft !== null
      ? `${Math.floor(trialSecondsLeft / 60)}:${String(trialSecondsLeft % 60).padStart(2, "0")}`
      : "";
  const showClock = trialSecondsLeft !== null && (isTrialCall || trialSecondsLeft <= 600);
  const trialLabel = showClock ? ` · ${isTrialCall ? "trial " : ""}${clock} left` : "";
  const lowTime = trialSecondsLeft !== null && trialSecondsLeft <= 120 && !isTrialCall;

  const phaseLabel = muted
    ? "You're muted"
    : phase === "thinking"
      ? "Thinking…"
      : phase === "speaking"
        ? "Speaking"
        : "Listening";

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 py-6 sm:px-6 lg:py-8">
      {/* The call and the whiteboard side by side, at the same height, so
          the student can watch the tutor and the diagram together. */}
      <div className="grid gap-4 lg:grid-cols-2 lg:items-stretch">
        <div className="relative flex flex-col overflow-hidden rounded-3xl border border-border/70 bg-card shadow-lg">
          <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
            <div className="flex items-center gap-2 text-sm">
              <span
                className={cn(
                  "size-2 rounded-full",
                  status === "live"
                    ? "bg-primary"
                    : status === "error" || status === "trial-ended" || status === "time-up"
                      ? "bg-destructive"
                      : "bg-muted-foreground",
                )}
              />
              <span className="text-muted-foreground">
                {status === "connecting" && "Connecting…"}
                {status === "live" && `Live with Novus${trialLabel}`}
                {status === "ended" && "Call ended"}
                {status === "trial-ended" && "Trial ended"}
                {status === "time-up" && "Call time used"}
                {status === "error" && "Couldn't connect"}
                {status === "idle" && "Starting…"}
              </span>
            </div>
            {status === "live" && (
              <span
                aria-live="polite"
                className={cn(
                  "flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium",
                  phase === "speaking"
                    ? "bg-primary/15 text-primary"
                    : phase === "thinking"
                      ? "bg-accent/15 text-accent"
                      : "bg-secondary text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full bg-current",
                    phase !== "listening" && "animate-pulse",
                  )}
                />
                {phaseLabel}
              </span>
            )}
          </div>

          <div className="relative aspect-video w-full bg-secondary/40">
            <video
              id={VIDEO_ELEMENT_ID}
              autoPlay
              playsInline
              className="h-full w-full object-cover"
            />
            {status !== "live" && status !== "error" && status !== "trial-ended" && status !== "ended" && status !== "time-up" && (
              <div className="absolute inset-0 flex items-center justify-center bg-secondary/60 text-muted-foreground">
                Connecting to your tutor…
              </div>
            )}
            {status === "ended" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-secondary/60 px-6 text-center">
                <p className="font-heading text-xl font-semibold">Nice work today</p>
                <p className="max-w-xs text-sm text-muted-foreground">
                  Novus is saving what you covered so next time picks up where you left off.
                </p>
                <Button render={<Link href="/dashboard" />}>Back to dashboard</Button>
              </div>
            )}
            {status === "error" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-secondary/60 px-6 text-center text-sm text-destructive">
                {errorMessage}
                {needsSubscription && (
                  <Button size="sm" render={<Link href="/pricing" />}>
                    View plans
                  </Button>
                )}
              </div>
            )}
            {lowTime && status === "live" && (
              <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
                <span className="rounded-full bg-background/85 px-3 py-1 text-xs font-medium text-foreground shadow">
                  Under 2 minutes left on this call
                </span>
              </div>
            )}
            {status === "time-up" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-secondary/60 px-6 text-center">
                <p className="font-heading text-xl font-semibold">That&apos;s this call&apos;s time</p>
                <p className="max-w-xs text-sm text-muted-foreground">
                  Novus has saved what you covered. Your quiz and flashcards from this call are on the way.
                </p>
                <Button render={<Link href="/dashboard" />}>Back to dashboard</Button>
              </div>
            )}
            {status === "trial-ended" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-secondary/60 px-6 text-center">
                <p className="font-heading text-xl font-semibold">Your free trial has ended</p>
                <p className="max-w-xs text-sm text-muted-foreground">
                  That was your one free 2-minute session. Subscribe to keep
                  talking to Novus whenever you&apos;re stuck.
                </p>
                <Button render={<Link href="/pricing" />}>View plans</Button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-center gap-4 px-4 py-4">
            <Button
              variant={muted ? "secondary" : "outline"}
              size="icon"
              onClick={toggleMute}
              disabled={status !== "live"}
              aria-label={muted ? "Unmute" : "Mute"}
            >
              {muted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
            </Button>
            <Button
              variant="destructive"
              size="icon"
              onClick={() => endCall(true)}
              disabled={status === "ended" || status === "trial-ended" || status === "time-up"}
              aria-label="End call"
            >
              <PhoneOff className="size-4" />
            </Button>
          </div>
        </div>

        <Whiteboard slide={slide} className="aspect-[4/3] sm:aspect-video lg:aspect-auto lg:h-full" />
      </div>

      {errorMessage && status === "live" && (
          <p className="text-center text-sm text-destructive">{errorMessage}</p>
        )}

        {transcript.length > 0 && (
          <div className="max-h-64 space-y-2 overflow-y-auto rounded-2xl border border-border/70 bg-card p-4 text-sm">
            {transcript.map((line) => (
              <p key={line.id}>
                <span className="font-medium">
                  {line.role === "student" ? "You: " : "Novus: "}
                </span>
                <span className="text-muted-foreground">{line.content}</span>
              </p>
            ))}
            <div ref={transcriptEndRef} />
          </div>
        )}
    </div>
  );
}
