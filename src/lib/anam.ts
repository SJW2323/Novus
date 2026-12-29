const ANAM_API_BASE = "https://api.anam.ai";

// Anam's own LLM is disabled with this special llmId - Claude drives every
// reply instead, pushed to the avatar via the client SDK's talk() method.
const CUSTOM_BRAIN_LLM_ID = "CUSTOMER_CLIENT_V1";

// How eagerly Anam decides the student has finished speaking (0-1, Anam's
// default is 0.5). Students pause mid-sentence while they think about
// biology, so lean towards waiting a little longer rather than cutting in.
// The browser also briefly holds each finished line in case they carry on.
const END_OF_SPEECH_SENSITIVITY = Number(process.env.ANAM_END_OF_SPEECH_SENSITIVITY ?? 0.35);

// Anam ends a session after 60 seconds of silence by default. Working
// through a question in your head can easily take longer than that.
const SILENCE_BEFORE_SESSION_END_SECONDS = 300;

export async function createAnamSessionToken({
  systemPrompt,
  maxSessionLengthSeconds,
}: {
  systemPrompt: string;
  maxSessionLengthSeconds: number;
}): Promise<string> {
  const avatarId = process.env.ANAM_AVATAR_ID;
  const voiceId = process.env.ANAM_VOICE_ID;

  if (!process.env.ANAM_API_KEY || !avatarId || !voiceId) {
    throw new Error(
      "Missing ANAM_API_KEY, ANAM_AVATAR_ID, or ANAM_VOICE_ID. Find avatar/voice IDs in the Anam dashboard.",
    );
  }

  const res = await fetch(`${ANAM_API_BASE}/v1/auth/session-token`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.ANAM_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      personaConfig: {
        name: "Novus",
        avatarId,
        voiceId,
        llmId: CUSTOM_BRAIN_LLM_ID,
        systemPrompt,
        languageCode: "en",
        maxSessionLengthSeconds,
        voiceDetectionOptions: {
          endOfSpeechSensitivity: END_OF_SPEECH_SENSITIVITY,
          silenceBeforeSessionEndSeconds: SILENCE_BEFORE_SESSION_END_SECONDS,
        },
      },
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Anam session-token request failed (${res.status}): ${body}`);
  }

  const data = (await res.json()) as { sessionToken: string };
  return data.sessionToken;
}
