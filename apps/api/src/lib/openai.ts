import OpenAI from "openai";
import { GoogleGenAI } from "@google/genai";
import { env } from "../env.js";

// ── Provider detection ──

function isGemini(model: string): boolean {
  return model.startsWith("gemini");
}

// ── OpenAI client ──

let openaiClient: OpenAI | null = null;

function getOpenAIClient(): OpenAI {
  if (!openaiClient) {
    if (!env.OPENAI_API_KEY) {
      throw new Error("OPENAI_API_KEY not configured");
    }
    openaiClient = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  }
  return openaiClient;
}

// ── Google GenAI client ──

let googleClient: GoogleGenAI | null = null;

function getGoogleClient(): GoogleGenAI {
  if (!googleClient) {
    if (!env.GOOGLE_API_KEY) {
      throw new Error("GOOGLE_API_KEY not configured");
    }
    googleClient = new GoogleGenAI({ apiKey: env.GOOGLE_API_KEY });
  }
  return googleClient;
}

// ── Provider-specific implementations ──

async function callOpenAI(
  model: string,
  systemPrompt: string,
  userMessage: string,
  options?: { temperature?: number; maxTokens?: number; jsonSchema?: JsonSchema }
): Promise<string> {
  const openai = getOpenAIClient();

  // Strict JSON schema constrains the model to a fixed shape (e.g. an enum slug).
  // Falls back to free-form json_object when no schema is supplied.
  const responseFormat = options?.jsonSchema
    ? {
        type: "json_schema" as const,
        json_schema: {
          name: options.jsonSchema.name,
          schema: options.jsonSchema.schema,
          strict: true,
        },
      }
    : { type: "json_object" as const };

  const response = await openai.chat.completions.create({
    model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ],
    temperature: options?.temperature ?? 0.1,
    max_completion_tokens: options?.maxTokens,
    response_format: responseFormat,
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error(`Empty response from ${model}`);
  }

  return content;
}

async function callGemini(
  model: string,
  systemPrompt: string,
  userMessage: string,
  options?: { temperature?: number; maxTokens?: number; jsonSchema?: JsonSchema }
): Promise<string> {
  const google = getGoogleClient();

  const response = await google.models.generateContent({
    model,
    contents: userMessage,
    config: {
      systemInstruction: systemPrompt,
      temperature: options?.temperature ?? 0.1,
      maxOutputTokens: options?.maxTokens,
      responseMimeType: "application/json",
      ...(options?.jsonSchema
        ? { responseSchema: options.jsonSchema.schema as Record<string, unknown> }
        : {}),
    },
  });

  const content = response.text;
  if (!content) {
    throw new Error(`Empty response from ${model}`);
  }

  return content;
}

// ── Public API ──

export interface JsonSchema {
  name: string;
  schema: Record<string, unknown>;
}

export async function chatCompletion(
  systemPrompt: string,
  userMessage: string,
  options?: {
    temperature?: number;
    maxTokens?: number;
    model?: string;
    jsonSchema?: JsonSchema;
  }
): Promise<string> {
  const model = options?.model ?? env.LLM_MODEL_POWER;

  if (isGemini(model)) {
    return callGemini(model, systemPrompt, userMessage, options);
  }
  return callOpenAI(model, systemPrompt, userMessage, options);
}
