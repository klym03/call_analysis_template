import {
  pgEnum,
  pgTable,
  text,
  integer,
  real,
  boolean,
  timestamp,
  jsonb,
  uuid,
  varchar,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

// ── Enums ──

export const userRoleEnum = pgEnum("user_role", [
  "owner",
  "admin",
  "manager",
  "analyst",
]);

export const callStatusEnum = pgEnum("call_status", [
  "pending",
  "processing",
  "completed",
  "failed",
]);

export const callDirectionEnum = pgEnum("call_direction", [
  "incoming",
  "outgoing",
]);

export const criteriaDirectionEnum = pgEnum("criteria_direction", [
  "all",
  "incoming",
  "outgoing",
]);

export const scoreZoneEnum = pgEnum("score_zone", [
  "green",
  "yellow",
  "red",
]);

// ── Types for JSONB columns ──

export interface TranscriptSegment {
  text: string;
  start_time: number;
  end_time: number;
  speaker: "agent" | "customer" | (string & {});
}

export interface Violation {
  type: "stop_word" | "diminutive" | "filler_phrase";
  word: string;
  timestamp: number;
  segmentIndex: number;
}

export interface CallSummary {
  positives: string;
  negatives: string;
  recommendation: string;
}

export interface AnalysisResult {
  criteria_results: Array<{
    criteria_id: string;
    score: number | null;
    passed: boolean | null;
    evidence: string | null;
    comment: string;
  }>;
  summary?: CallSummary;
}

// ── Users (incl. contact-center operators) ──

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: varchar("email", { length: 255 }).notNull(),
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    fullName: varchar("full_name", { length: 255 }).notNull(),
    role: userRoleEnum("role").notNull().default("analyst"),
    // Operator's internal Binotel extension (the `internalNumber` of an
    // answered call). Used to attribute a call to the operator who answered.
    // Null for non-operator users (owner/admin/analyst).
    sipNumber: varchar("sip_number", { length: 20 }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex("users_email_idx").on(t.email),
    // Partial-unique behaviour comes for free: Postgres allows many NULLs.
    uniqueIndex("users_sip_number_idx").on(t.sipNumber),
  ]
);

// ── Stages ──

export const stages = pgTable("stages", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 100 }).unique().notNull(),
  description: text("description"),
  // Importance coefficient. The stage's average criterion score is multiplied
  // by this weight, then combined into a weighted average for the overall call
  // score. 1 = neutral; >1 amplifies the stage; 0 excludes it. Editable in UI.
  weight: real("weight").notNull().default(1),
  sortOrder: integer("sort_order").default(0),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
});

// ── Prompts ──

export const prompts = pgTable("prompts", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: varchar("slug", { length: 100 }).unique().notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
});

// ── Criteria ──

export const criteria = pgTable(
  "criteria",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    stageId: uuid("stage_id").references(() => stages.id, {
      onDelete: "restrict",
    }),
    promptHint: text("prompt_hint"),
    appliesToDirection: criteriaDirectionEnum("applies_to_direction")
      .notNull()
      .default("all"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
  },
  (t) => [index("criteria_active_idx").on(t.isActive, t.sortOrder)]
);

// ── Calls ──

export const calls = pgTable(
  "calls",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    binotelCallId: varchar("binotel_call_id", { length: 100 }).notNull(),
    managerId: uuid("manager_id").references(() => users.id, {
      onDelete: "set null",
    }),
    externalNumber: varchar("external_number", { length: 50 }),
    direction: callDirectionEnum("direction"),
    durationSeconds: integer("duration_seconds"),
    status: callStatusEnum("status").notNull().default("pending"),
    overallScore: real("overall_score"),
    scoreZone: scoreZoneEnum("score_zone"),
    transcript: jsonb("transcript").$type<TranscriptSegment[]>(),
    analysisResult: jsonb("analysis_result").$type<AnalysisResult>(),
    violations: jsonb("violations").$type<Violation[]>(),
    binotelMetadata: jsonb("binotel_metadata").$type<Record<string, unknown>>(),
    retryCount: integer("retry_count").notNull().default(0),
    errorMessage: text("error_message"),
    analysisVersion: integer("analysis_version"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    analyzedAt: timestamp("analyzed_at", { withTimezone: true, mode: "date" }),
  },
  (t) => [
    uniqueIndex("calls_binotel_id_idx").on(t.binotelCallId),
    index("calls_status_idx").on(t.status),
    index("calls_created_idx").on(t.createdAt),
    index("calls_manager_idx").on(t.managerId),
  ]
);

// ── Call Criteria Results ──

export const callCriteriaResults = pgTable(
  "call_criteria_results",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    callId: uuid("call_id")
      .references(() => calls.id, { onDelete: "cascade" })
      .notNull(),
    criteriaId: uuid("criteria_id")
      .references(() => criteria.id, { onDelete: "restrict" })
      .notNull(),
    score: real("score"),
    passed: boolean("passed"),
    evidence: text("evidence"),
    aiComment: text("ai_comment"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex("call_criteria_unique_idx").on(t.callId, t.criteriaId),
    index("call_criteria_call_idx").on(t.callId),
  ]
);

// ── Settings (Key-Value) ──

export const settings = pgTable("settings", {
  key: varchar("key", { length: 255 }).primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, {
    onDelete: "set null",
  }),
});
