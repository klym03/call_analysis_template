import { z } from "zod";
import { eq, and } from "drizzle-orm";
import {
  calls,
  prompts,
  users,
  type TranscriptSegment,
} from "@repo/db";
import { db } from "../lib/db.js";
import { chatCompletion } from "../lib/openai.js";
import { env } from "../env.js";

// ── LLM response schema ──

const llmResponseSchema = z.object({
  manager_id: z.string().nullable(),
  confidence: z.number().min(0).max(1),
});

// ── Constants ──

const MAX_GREETING_SEGMENTS = 5;
const PROMPT_SLUG = "manager-identification";

// ── DB loaders ──

async function loadManagerIdentificationPrompt(): Promise<string> {
  const [row] = await db
    .select({ content: prompts.content })
    .from(prompts)
    .where(eq(prompts.slug, PROMPT_SLUG));

  if (!row) {
    throw new Error(
      `Manager identification prompt not found in DB (slug = "${PROMPT_SLUG}"). Run seed first.`
    );
  }

  return row.content;
}

interface ManagerRecord {
  id: string;
  fullName: string;
}

async function loadOperators(): Promise<ManagerRecord[]> {
  const rows = await db
    .select({ id: users.id, fullName: users.fullName })
    .from(users)
    .where(and(eq(users.role, "manager"), eq(users.isActive, true)));

  return rows;
}

// ── Main entry point ──

export async function identifyManager(
  callId: string,
  transcript: TranscriptSegment[]
): Promise<string | null> {
  // Candidate operators (active users with the "manager" role).
  const managers = await loadOperators();

  if (managers.length === 0) {
    console.log(`Call ${callId}: no active operators, skipping identification`);
    return null;
  }

  // Take first N agent segments only — manager introduces themselves on the agent side.
  // Filtering out customer noise gives the LLM a much cleaner signal.
  const greetingSegments = transcript
    .filter((s) => s.speaker === "agent")
    .slice(0, MAX_GREETING_SEGMENTS);

  if (greetingSegments.length === 0) {
    console.log(`Call ${callId}: no agent segments, skipping manager identification`);
    return null;
  }

  // Load prompt template
  const promptTemplate = await loadManagerIdentificationPrompt();

  // Build manager list for prompt: "<uuid> - <fullName>" per line
  const managerList = managers
    .map((m) => `${m.id} - ${m.fullName}`)
    .join("\n");

  // Build transcript text — only agent lines, so the LLM doesn't get confused
  // by the customer interjecting their own name.
  const transcriptText = greetingSegments
    .map((s, i) => `[${i}][agent] ${s.text}`)
    .join("\n");

  // Fill prompt template
  const systemPrompt = promptTemplate
    .replace("{{managers}}", managerList)
    .replace("{{transcript}}", transcriptText);

  // Call LLM (light model — cheap and fast)
  const response = await chatCompletion(systemPrompt, transcriptText, {
    model: env.LLM_MODEL_LIGHT,
    temperature: 0.1,
    maxTokens: 256,
  });

  const parsed = llmResponseSchema.safeParse(JSON.parse(response));

  if (!parsed.success) {
    console.error(`Call ${callId}: manager identification parse error:`, parsed.error);
    return null;
  }

  const { manager_id, confidence } = parsed.data;

  if (!manager_id) {
    console.log(
      `Call ${callId}: LLM could not identify manager (confidence: ${confidence})`
    );
    return null;
  }

  // Verify the LLM returned an id that's actually in our list (no hallucinations)
  const matched = managers.find((m) => m.id === manager_id);

  if (!matched) {
    console.log(
      `Call ${callId}: LLM returned id "${manager_id}" which is not in the operator list`
    );
    return null;
  }

  console.log(
    `Call ${callId}: identified manager "${matched.fullName}" (confidence: ${confidence})`
  );

  // Update call with managerId
  await db
    .update(calls)
    .set({ managerId: matched.id })
    .where(eq(calls.id, callId));

  return matched.id;
}
