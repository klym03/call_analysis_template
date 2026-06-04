import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16),
  PORT: z.coerce.number().default(3001),
  FRONTEND_URL: z.string().default("http://localhost:3000"),
  TRANSCRIPTION_PROVIDER: z.enum(["soniox"]).default("soniox"),
  SONIOX_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  GOOGLE_API_KEY: z.string().optional(),
  LLM_MODEL_LIGHT: z.string().default("gpt-5.4-mini"),
  LLM_MODEL_POWER: z.string().default("gpt-5.4"),
  BINOTEL_KEY: z.string().optional(),
  BINOTEL_SECRET: z.string().optional(),
  // Optional shared secret for the Binotel "CALL COMPLETED" webhook. When set,
  // the webhook URL must include ?secret=<value> (or x-webhook-secret header).
  BINOTEL_WEBHOOK_SECRET: z.string().optional(),
  SEED_EMAIL: z.string().email().optional(),
  SEED_PASSWORD: z.string().optional(),
});

export const env = envSchema.parse(process.env);
