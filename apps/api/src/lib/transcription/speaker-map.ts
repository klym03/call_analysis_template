import type { TranscriptSegment } from "@repo/db";

/**
 * Remaps raw speaker IDs (e.g. "speaker_1", "speaker_2") to "agent" / "customer"
 * based on the agent_speaker ID determined by LLM classification.
 */
export function remapSpeakers(
  transcript: TranscriptSegment[],
  agentSpeaker: string
): TranscriptSegment[] {
  return transcript.map((segment) => ({
    ...segment,
    speaker: segment.speaker === agentSpeaker ? "agent" : "customer",
  }));
}
