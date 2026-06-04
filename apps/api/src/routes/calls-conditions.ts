import { eq, or, gte, lte, like, inArray, isNull, type SQL } from "drizzle-orm";
import { calls } from "@repo/db";

export interface CallFilterQuery {
  status?: string;
  managerId?: string;
  direction?: "incoming" | "outgoing";
  dateFrom?: string;
  dateTo?: string;
  scoreFrom?: number;
  scoreTo?: number;
  search?: string;
}

type CallStatus = "pending" | "processing" | "completed" | "failed";

// Shared WHERE-builder for the calls list and the CSV export — keeps both
// reading the same filters (status / manager / direction / date / score /
// search). Imports only the schema + drizzle operators (no db connection), so
// it is unit-testable. The `__null__` manager sentinel matches unassigned calls.
export function buildCallConditions(q: CallFilterQuery): SQL[] {
  const conditions: SQL[] = [];
  if (q.status) {
    const statuses = q.status.split(",").filter(Boolean);
    conditions.push(
      statuses.length === 1
        ? eq(calls.status, statuses[0] as CallStatus)
        : inArray(calls.status, statuses as CallStatus[])
    );
  }
  if (q.managerId) {
    const raw = q.managerId.split(",").filter(Boolean);
    const includeNull = raw.includes("__null__");
    const realIds = raw.filter((v) => v !== "__null__");
    const nullCond = includeNull ? [isNull(calls.managerId)] : [];
    const idCond =
      realIds.length === 0
        ? []
        : [realIds.length === 1 ? eq(calls.managerId, realIds[0]!) : inArray(calls.managerId, realIds)];
    const combined = [...idCond, ...nullCond];
    if (combined.length === 1) conditions.push(combined[0]!);
    else if (combined.length > 1) conditions.push(or(...combined) as SQL);
  }
  if (q.direction) conditions.push(eq(calls.direction, q.direction));
  if (q.dateFrom) conditions.push(gte(calls.createdAt, new Date(q.dateFrom)));
  if (q.dateTo) conditions.push(lte(calls.createdAt, new Date(q.dateTo)));
  if (q.scoreFrom !== undefined) conditions.push(gte(calls.overallScore, q.scoreFrom));
  if (q.scoreTo !== undefined) conditions.push(lte(calls.overallScore, q.scoreTo));
  if (q.search) conditions.push(like(calls.externalNumber, `%${q.search}%`));
  return conditions;
}
