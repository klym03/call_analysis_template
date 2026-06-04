import { z } from "zod";
import { eq } from "drizzle-orm";
import { prompts, type TranscriptSegment } from "@repo/db";
import { db } from "../lib/db.js";
import { chatCompletion, type JsonSchema } from "../lib/openai.js";
import { env } from "../env.js";

// Speaker identification only. Every answered call is scored against its
// direction's checklist (no call-type grouping), so the LLM's only job here is
// to decide which diarized speaker is the operator (agent) and fix the first
// few mislabelled segments. The actual scoring happens in analysis.service.

const speakerFixSchema = z.object({
  segment_index: z.number(),
  correct_speaker: z.string(),
  reason: z.string(),
});

const llmResponseSchema = z.object({
  agent_speaker: z.string(),
  speaker_fixes: z.array(speakerFixSchema).default([]),
});

export interface SpeakerFix {
  segment_index: number;
  correct_speaker: string;
  reason: string;
}

export interface SpeakerResult {
  agent_speaker: string;
  speaker_fixes: SpeakerFix[];
}

async function loadClassificationPrompt(): Promise<string> {
  const [row] = await db
    .select({ content: prompts.content })
    .from(prompts)
    .where(eq(prompts.slug, "classification"));

  if (!row) {
    throw new Error(
      'Speaker-identification prompt not found in DB (slug = "classification"). Run seed first.'
    );
  }

  return row.content;
}

function buildResponseSchema(): JsonSchema {
  return {
    name: "speaker_identification",
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["agent_speaker", "speaker_fixes"],
      properties: {
        agent_speaker: { type: "string", enum: ["A", "B", "C", "D"] },
        speaker_fixes: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["segment_index", "correct_speaker", "reason"],
            properties: {
              segment_index: { type: "integer", minimum: 0 },
              correct_speaker: { type: "string", enum: ["agent", "customer"] },
              reason: { type: "string" },
            },
          },
        },
      },
    },
  };
}

/**
 * Identify which diarized speaker is the operator. Returns the agent label
 * (mapped back to the original speaker id) plus any first-segment fixes.
 */
export async function identifySpeakers(
  transcript: TranscriptSegment[]
): Promise<SpeakerResult> {
  const promptTemplate = await loadClassificationPrompt();

  // Format transcript with NEUTRAL labels (A/B instead of speaker_1/speaker_2)
  // so the LLM judges roles by content, not by unreliable diarization labels.
  const speakerMap = new Map<string, string>();
  let labelCounter = 0;
  const labels = ["A", "B", "C", "D"];
  for (const seg of transcript) {
    if (!speakerMap.has(seg.speaker)) {
      speakerMap.set(seg.speaker, labels[labelCounter++] || `S${labelCounter}`);
    }
  }
  const reverseMap = new Map<string, string>();
  for (const [original, label] of speakerMap) {
    reverseMap.set(label, original);
  }

  const transcriptText = transcript
    .map((s, i) => `[${i}][${speakerMap.get(s.speaker)}] ${s.text}`)
    .join("\n");

  const response = await chatCompletion(
    promptTemplate,
    `Транскрипт дзвінка:\n\n${transcriptText}`,
    {
      model: env.LLM_MODEL_LIGHT,
      jsonSchema: buildResponseSchema(),
    }
  );

  const parsed = llmResponseSchema.safeParse(JSON.parse(response));

  if (!parsed.success) {
    console.error("Speaker identification parse error:", parsed.error);
    // Fall back to the first speaker as agent — analysis still runs.
    return { agent_speaker: transcript[0]?.speaker ?? "speaker_1", speaker_fixes: [] };
  }

  const agent_speaker =
    reverseMap.get(parsed.data.agent_speaker) || parsed.data.agent_speaker;

  if (parsed.data.speaker_fixes.length > 0) {
    console.log(
      `Speaker fixes: ${parsed.data.speaker_fixes.length} segment(s) relabelled`
    );
  }

  return { agent_speaker, speaker_fixes: parsed.data.speaker_fixes };
}
