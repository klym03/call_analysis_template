export type {
  TranscriptSegment,
  Violation,
  AnalysisResult,
  CallSummary,
} from "@repo/db";

// ── Inferred DB types ──
import type {
  users,
  criteria,
  calls,
  callCriteriaResults,
  settings,
  stages,
  prompts,
} from "@repo/db";

export type User = typeof users.$inferSelect;
export type UserInsert = typeof users.$inferInsert;
export type UserRole = User["role"];

export type Criteria = typeof criteria.$inferSelect;
export type CriteriaInsert = typeof criteria.$inferInsert;

export type Call = typeof calls.$inferSelect;
export type CallInsert = typeof calls.$inferInsert;

export type CallCriteriaResult = typeof callCriteriaResults.$inferSelect;
export type CallCriteriaResultInsert = typeof callCriteriaResults.$inferInsert;

export type Setting = typeof settings.$inferSelect;

export type Stage = typeof stages.$inferSelect;
export type StageInsert = typeof stages.$inferInsert;

export type Prompt = typeof prompts.$inferSelect;
export type PromptInsert = typeof prompts.$inferInsert;

// ── Extended types ──

export interface CallWithResults extends Call {
  criteriaResults: CallCriteriaResult[];
  manager?: Pick<User, "id" | "fullName" | "email"> | null;
}

export interface CallListItem
  extends Pick<
    Call,
    | "id"
    | "binotelCallId"
    | "externalNumber"
    | "direction"
    | "durationSeconds"
    | "status"
    | "overallScore"
    | "scoreZone"
    | "createdAt"
    | "analyzedAt"
    | "errorMessage"
  > {
  managerName: string | null;
}

// ── API types ──

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiError {
  success: false;
  error: string;
  message: string;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AnalyticsOverview {
  totalCalls: number;
  analyzedCalls: number;
  averageScore: number | null;
  callsThisWeek: number;
  scoreTrend: number | null;
}

export interface AnalyticsTrend {
  date: string;
  averageScore: number | null;
  count: number;
}

export interface CriteriaStats {
  criteriaId: string;
  criteriaName: string;
  category: string | null;
  averageScore: number | null;
  passRate: number | null;
  totalEvaluated: number;
}

export interface PollingState {
  isEnabled: boolean;
  intervalMinutes: number;
  lastPolledAt: string | null;
  lastError: string | null;
  maxCallsPerPoll: number;
}

export interface CallFilters {
  status?: string;
  callType?: string;
  managerId?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}
