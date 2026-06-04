import type { TranscriptSegment } from "@repo/db";
import { createSonioxProvider } from "./soniox.js";

export interface TranscriptionProvider {
  name: string;
  transcribeFromUrl(audioUrl: string): Promise<TranscriptSegment[]>;
}

export function getTranscriptionProvider(): TranscriptionProvider {
  return createSonioxProvider();
}
