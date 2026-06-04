import { SonioxNodeClient } from "@soniox/node";
import type { TranscriptSegment } from "@repo/db";
import { BRAND } from "@repo/shared";
import type { TranscriptionProvider } from "./index.js";

interface SonioxToken {
  text: string;
  speaker?: string;
  start_ms?: number;
  end_ms?: number;
  duration_ms?: number;
  confidence?: number;
}

export interface SonioxSegmentWithConfidence extends TranscriptSegment {
  avgConfidence: number;
  lowConfidenceTokens: number;
  totalTokens: number;
}

// Single source of truth for the Soniox model — exported so the system info
// endpoint can surface it without duplicating the literal.
export const SONIOX_MODEL = "stt-async-v4";

// ── Transcription hints (customize per project) ──────────────────────────
// Domain vocabulary + context fed to Soniox to improve recognition. The
// generic defaults below suit any contact center; replace `terms`/`text` with
// your industry's vocabulary (products, services, brand-specific phrases) for
// best accuracy. The setup prompt fills these from your project description.
const SONIOX_CONTEXT = {
  general: [
    { key: "domain", value: "Контакт-центр" },
    { key: "topic", value: "Телефонний дзвінок: консультація, обслуговування клієнта" },
    { key: "setting", value: "Телефонна розмова між оператором та клієнтом" },
    { key: "speakers", value: "2 speakers (1 оператор, 1 клієнт)" },
    { key: "organization", value: BRAND.name },
  ],
  terms: [
    BRAND.name,
    // Ролі
    "оператор",
    "менеджер",
    "консультант",
    // Загальні (замініть на лексику вашої галузі)
    "замовлення",
    "товар",
    "послуга",
    "ціна",
    "оплата",
    "доставка",
  ],
  text: `${BRAND.name} — контакт-центр. Оператори спілкуються з клієнтами по телефону. Типове привітання: 'Добрий день, ${BRAND.name}, [ім'я оператора], чим можу допомогти?'.`,
};

let client: SonioxNodeClient | null = null;

function getClient(): SonioxNodeClient {
  if (!client) {
    client = new SonioxNodeClient();
  }
  return client;
}

export function createSonioxProvider(): TranscriptionProvider {
  return {
    name: "soniox",

    async transcribeFromUrl(audioUrl: string): Promise<TranscriptSegment[]> {
      const result = await transcribeWithConfidence(audioUrl);
      return result.segments;
    },
  };
}

export async function transcribeWithConfidence(audioUrl: string): Promise<{
  segments: SonioxSegmentWithConfidence[];
  overallConfidence: number;
  lowConfidencePercent: number;
}> {
  const soniox = getClient();

  const transcription = await soniox.stt.transcribe({
    model: SONIOX_MODEL,
    audio_url: audioUrl,
    enable_speaker_diarization: true,
    language_hints: ["uk", "ru"],
    language_hints_strict: true,
    context: SONIOX_CONTEXT,
    wait: true,
  });

  if (!transcription.transcript?.tokens) {
    // No usable data — still clean up the job on Soniox side.
    await transcription.delete().catch((err) =>
      console.warn(`Soniox cleanup failed for ${transcription.id}:`, err),
    );
    return { segments: [], overallConfidence: 0, lowConfidencePercent: 100 };
  }

  const tokens = transcription.transcript.tokens as SonioxToken[];
  const segments = convertToSegmentsWithConfidence(tokens);

  // Calculate overall stats
  const allConfidences = tokens
    .filter((t) => t.confidence !== undefined && t.text.trim().length > 0)
    .map((t) => t.confidence!);

  const overallConfidence =
    allConfidences.length > 0
      ? allConfidences.reduce((a, b) => a + b, 0) / allConfidences.length
      : 0;

  const lowCount = allConfidences.filter((c) => c < 0.6).length;
  const lowConfidencePercent =
    allConfidences.length > 0 ? (lowCount / allConfidences.length) * 100 : 100;

  console.log(
    `Soniox: ${segments.length} segments, confidence: ${(overallConfidence * 100).toFixed(1)}%, low confidence tokens: ${lowConfidencePercent.toFixed(1)}%`
  );

  // Per-segment confidence log
  for (const [i, seg] of segments.entries()) {
    const flag = seg.avgConfidence < 0.6 ? " ⚠️" : "";
    console.log(
      `  [${i}] ${seg.speaker} | ${(seg.avgConfidence * 100).toFixed(0)}% (${seg.lowConfidenceTokens}/${seg.totalTokens} low)${flag} | "${seg.text.slice(0, 80)}${seg.text.length > 80 ? "..." : ""}"`
    );
  }

  // Clean up: delete the job on Soniox side so audio + transcript don't linger
  // in their storage (privacy + cost). Non-blocking — failure is logged only.
  await transcription.delete().catch((err) =>
    console.warn(`Soniox cleanup failed for ${transcription.id}:`, err),
  );

  return { segments, overallConfidence, lowConfidencePercent };
}

function convertToSegmentsWithConfidence(tokens: SonioxToken[]): SonioxSegmentWithConfidence[] {
  if (tokens.length === 0) return [];

  const firstSpeakerId = tokens[0]?.speaker || "1";
  const segments: SonioxSegmentWithConfidence[] = [];
  let currentSpeaker = firstSpeakerId;
  let currentText = "";
  let segmentStart = (tokens[0]?.start_ms || 0) / 1000;
  let segmentEnd = segmentStart;
  let segmentConfidences: number[] = [];
  let segmentLowCount = 0;
  let segmentTokenCount = 0;

  function pushSegment() {
    if (!currentText.trim()) return;

    const avgConfidence =
      segmentConfidences.length > 0
        ? segmentConfidences.reduce((a, b) => a + b, 0) / segmentConfidences.length
        : 0;

    segments.push({
      text: currentText.trim(),
      start_time: segmentStart,
      end_time: segmentEnd,
      speaker: `speaker_${currentSpeaker}`,
      avgConfidence,
      lowConfidenceTokens: segmentLowCount,
      totalTokens: segmentTokenCount,
    });
  }

  for (const token of tokens) {
    const speaker = token.speaker || "1";
    const startMs = token.start_ms || 0;
    const endMs = token.end_ms || token.start_ms || 0;

    if (speaker !== currentSpeaker && currentText.trim()) {
      pushSegment();
      currentText = "";
      currentSpeaker = speaker;
      segmentStart = startMs / 1000;
      segmentConfidences = [];
      segmentLowCount = 0;
      segmentTokenCount = 0;
    }

    currentText += token.text;
    segmentEnd = endMs / 1000;

    if (token.text.trim().length > 0) {
      segmentTokenCount++;
      if (token.confidence !== undefined) {
        segmentConfidences.push(token.confidence);
        if (token.confidence < 0.6) segmentLowCount++;
      }
    }
  }

  pushSegment();
  return segments;
}
