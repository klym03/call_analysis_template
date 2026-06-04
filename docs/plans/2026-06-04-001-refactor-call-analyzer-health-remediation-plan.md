---
title: "Health remediation: test safety net, dead-code removal, calls page split"
type: refactor
status: completed
date: 2026-06-04
---

# ♻️ Health remediation: test safety net → dead-code removal → calls page split

## Overview

The `fartrun` health scan (2026-06-04, report `.fartrun/reports/HEALTH-REPORT-2026-06-04.md`)
surfaced **93 findings (1 high · 39 medium · 37 low · 15 info)**. After filtering scanner noise
(false-positive `then_no_catch` on TanStack Query hooks, vendor PHP samples under
`docs/binotel-…-samples/`), three real, high-value remediations remain. This plan executes all
three **in sequence**, in the order that minimizes risk:

1. **Phase 1 — Test safety net (closes the only HIGH finding).** The project has **zero** test
   tooling and **zero** tests. Before we touch anything else, stand up Vitest and pin the
   behaviour we shipped this session (stage-weighted scoring, recompute-on-weight-change, CSV
   export, SIP→operator attribution) with fast, mostly-pure unit tests.
2. **Phase 2 — Remove confirmed dead code.** Delete the leftover components/hooks/utils orphaned
   by earlier decommissions (locations, call-type groups, upload flow, BM/KC roles). Each symbol
   below was **verified unused** by repo-wide grep, not trusted from the scanner.
3. **Phase 3 — Split the monster `calls/page.tsx`** (1004 lines, ~75 functions) into focused
   components and hooks, with **zero behaviour change**, guarded by the Phase 1 tests.

Tests come first deliberately: they are the safety net that makes Phases 2 and 3 safe to do
quickly.

## Problem Statement / Motivation

- **No tests = every change is a gamble (HIGH).** We just shipped a non-trivial scoring formula
  (per-stage weighted average) and a destructive-looking recompute that rewrites `overall_score`
  for *every* call on each weight edit. There is nothing protecting that math from a future
  regression. The recompute SQL also **duplicates** the zone thresholds from
  `getScoreZone()` (`packages/shared/src/utils/index.ts`) — a classic drift hazard with no test
  to catch divergence.
- **Dead code misleads humans and AI.** ~13 functions/components and 3 shared utils are defined
  but never referenced. They are residue from removed features (locations, call-type groups,
  upload-call dialog, BM/KC manager roles — see related plan
  `docs/plans/2026-06-02-001-refactor-decommission-bm-kc-roles-plan.md` and brainstorm
  `docs/brainstorms/2026-06-02-km-cleanup-brainstorm.md`). They inflate the surface area Claude
  must reason about and create false duplicate-code signals.
- **`calls/page.tsx` is a monster.** At 1004 lines it exceeds the context window comfort zone,
  mixes filter-state/URL-sync, bulk actions, export, and two full render paths (table + cards)
  in one file. It is the single hardest file in the repo to edit safely — and the one we edit
  most.

## Proposed Solution

Execute the three phases in order. Phase 1 must be green before starting Phase 2; Phase 2 before
Phase 3. Each phase ends with `pnpm test` + `pnpm -w typecheck` + a green local prod build, then a
separate commit (and, since `main` auto-deploys, a deliberate push per phase).

### Research decision

External research **skipped** — internal refactor + tests, strong local context, no
security/payments/new-external-API surface. Test stack choice (**Vitest**) follows the modern
default for a pnpm + Turborepo + TS + ESM stack that already runs on `tsx`/esbuild; no external
validation needed.

## Technical Approach

### Architecture

The keystone insight: **the scoring math is currently un-testable because it is inlined inside
`analyzeCall()`** (`apps/api/src/services/analysis.service.ts`), coupled to the DB and OpenAI. We
extract the pure arithmetic into a standalone, dependency-free function. That single seam unlocks
the highest-value tests and de-risks the very formula we just shipped.

```text
analysis.service.ts (analyzeCall)        score-recompute.service.ts (SQL)
        │                                          │
        │ step 7 (inline math)  ── extract ──►  pure: computeWeightedScore()
        │                                          │   (both call paths share ONE formula)
        └──────────────── must agree with ─────────┘
                                  │
                          getScoreZone()  ◄── recompute SQL CASE must mirror this
```

### Implementation Phases

---

#### Phase 1: Test safety net  *(closes HIGH; enables Phases 2–3)*

**1a. Tooling.**
- Add `vitest` (+ `@vitest/coverage-v8`) at the workspace root; add `"test": "vitest run"` and
  `"test:watch": "vitest"` scripts to root `package.json`.
- Add a `test` task to `turbo.json` (`"test": { "dependsOn": ["^build"], "outputs": [] }` or
  simply no-deps for pure unit tests).
- Per-package `vitest.config.ts` where needed (api, web, shared) — Node environment for api/shared,
  `jsdom` only if/when component tests are added (Phase 1 stays pure → Node env, no jsdom yet).

**1b. Extract testable seams (small, safe refactor).**

`apps/api/src/services/scoring.ts` (new) — pure functions lifted verbatim from
`analysis.service.ts`:

```ts
// apps/api/src/services/scoring.ts
export function normalizeScore(raw: number | null | undefined): number | null { /* moved */ }
export function derivePassed(score: number | null): boolean | null { /* moved */ }

// The stage-weighted aggregation, lifted out of analyzeCall step 7.
// Pure: no DB, no OpenAI. Input = normalized results + a stageId→weight map.
export function computeWeightedScore(
  results: Array<{ criteriaId: string; score: number | null; stageId: string | null; stageWeight: number }>,
): number {
  // group by stage → avg → weighted by stage weight → ×100  (weight 0 / N-A excluded)
}
```

`analysis.service.ts` and `score-recompute.service.ts` then both import from `scoring.ts`
(the recompute keeps its SQL form for set-based speed, but a TS twin is used to **assert parity**
in tests — see 1d).

**1c. Pure unit tests (highest value, no DB).**

- `packages/shared/src/utils/__tests__/score-zone.test.ts`
  - `getScoreZone`: boundaries **exactly 85 → green**, **exactly 65 → yellow**, `64.9 → red`,
    `0`, `100`, and `null`/NaN handling.
- `apps/api/src/services/__tests__/scoring.test.ts`
  - `normalizeScore`: `0.75→1`, `0.74→0.5`, `0.25→0.5`, `0.24→0` , `null/NaN→null`.
  - `derivePassed`: `1→true`, `0→false`, `0.5→null`.
  - `computeWeightedScore` (the core):
    - single stage, all 1.0 → 100.
    - mixed example from the shipped data (offer×3=0.5, contact×2=0.875, greeting×1=1.0,
      clarification×1.5=0.125, upsell×1.5=0.5, summary×1=0.5) → **56.9** (the value verified on prod).
    - **weight 0** stage excluded from denominator.
    - all-`null` scores → 0 (matches `markUnscored` path intent).
    - N/A (`null`) criteria excluded; incoming-only vs outgoing-only criteria subsets.
- `apps/api/src/routes/__tests__/build-call-conditions.test.ts`
  - export `buildCallConditions` is already a standalone helper in `calls.ts`; test that each
    filter (status csv, managerId incl. `null` sentinel, direction, date range, score range,
    search) produces the expected number/shape of SQL conditions.
- `apps/api/src/routes/__tests__/calls-export.test.ts`
  - extract the CSV row/`esc()`/BOM/label logic from the `/export` handler into a pure
    `formatCallsCsv(rows)` in `apps/api/src/routes/calls-csv.ts`; test: BOM prefix, `\r\n` lines,
    UA headers, quoting of values containing `,`/`"`/newline, dir/status/zone label mapping,
    empty-operator cell.

**1d. Parity + integration tests (guard the drift hazards).**

- `apps/api/src/services/__tests__/recompute-parity.test.ts`
  - For a set of synthetic per-criterion results, assert the **TS `computeWeightedScore` + zone**
    equals what the recompute SQL formula would produce (encode the SQL's CASE thresholds in the
    test and assert they match `getScoreZone`). Prevents the documented SQL-vs-`getScoreZone`
    drift.
- *(Stretch, only if a disposable Postgres is cheap in CI)* a real DB integration test that seeds
  a call + results, runs `recomputeAllCallScores()`, and checks `overall_score`/`score_zone`.
  Marked optional — pure parity test already covers the math.

**Phase 1 deliverables:** vitest runs via `pnpm test`; ≥ the test files above green;
`scoring.ts` extracted and imported by both call sites; **no behaviour change** (analyze path
produces identical scores — verified by re-running one call and diffing).

---

#### Phase 2: Remove confirmed dead code

Every symbol below was verified by repo-wide grep to appear **only in its own definition file**
(zero external references). Delete in this grouping:

**Whole files (component/hook is the only export, unused):**
- `apps/web/src/components/calls/upload-call-dialog.tsx` — `UploadCallDialog` (upload flow removed)
- `apps/web/src/components/layout/global-search.tsx` — `GlobalSearch` (also flagged orphan)
- `apps/web/src/components/overview/managers-leaderboard.tsx` — `ManagersLeaderboard`
  ⚠️ **Verify first:** `LeaderboardSwitcher` (used by `overview/role-section.tsx`) is the live
  replacement — confirm it does **not** import `ManagersLeaderboard` before deleting.
- `apps/web/src/components/managers/managers-filters.tsx` — `ManagersFilters`
- `apps/web/src/components/overview/polling-banner.tsx` — `PollingBanner`
- `apps/web/src/hooks/use-auth.ts` — `useAuth` ⚠️ confirm auth is truly handled elsewhere
  (token in `use-api.ts`), not via this hook.

**Single exports inside otherwise-live files (remove the export only, keep the file):**
- `apps/web/src/hooks/use-settings.ts` → remove `useExtensions`
- `apps/web/src/hooks/use-analytics.ts` → remove `useAnalyticsTrends`
- `apps/web/src/hooks/use-criteria.ts` → remove `useCriteria`, `useBulkCriteriaDirection`

**Shared utils (defined, never imported anywhere in apps/ or packages/):**
- `packages/shared/src/utils/index.ts` → remove `formatPercent`, `formatDate`, `slugify`
  ⚠️ `@repo/shared` is a private monorepo package — safe; not a published API.

**Per-symbol acceptance gate:** before deleting each, grep the whole repo for `\bSymbol\b`
including dynamic/`import()`/string usages; only delete on zero hits. After deletion:
`pnpm -w typecheck` clean + web prod build green + `pnpm test` green.

*(Out of scope / left as-is: scanner duplicate-line findings among filter components — addressed
naturally by Phase 3; vendor PHP samples; git-hygiene notes.)*

---

#### Phase 3: Split `calls/page.tsx`  *(behaviour-preserving)*

Current sections (line refs at time of writing): PageHeader+bulk `307–350`, mobile filter bar
`352–399`, **desktop filter pills `400–800` (the bulk of the file)**, mobile cards `801–829`
(already uses `CallCard`), desktop table `841–982`, `CallsFilterSheet` `983`. Already-extracted:
`CallCard`, `CallsFilterSheet`, `CallStatusBadge`, `CallScoreBadge`, `PageHeader`.

Extract into:

- `apps/web/src/hooks/use-call-filters.ts` — **`useCallFilters()`**: all filter `useState`, URL
  sync (`useSearchParams`/`useRouter`), the `dateFromToApi`/`dateToToApi` mappers, and the active
  filter-badge derivation. Returns `{ filters, setters, apiParams, activeBadges, reset }`.
- `apps/web/src/components/calls/calls-filter-bar.tsx` — **`CallsFilterBar`**: the ~400-line
  desktop multi-select pill bar (manager/status/direction/date/score). Driven by `useCallFilters`.
- `apps/web/src/components/calls/calls-bulk-actions.tsx` — **`CallsBulkActions`**: the
  selection-driven Export / Analyze(N) / Delete(N) cluster currently inside `PageHeader`.
- `apps/web/src/components/calls/calls-table.tsx` — **`CallsTable`**: the desktop `<table>` render
  (rows reuse the existing badges).
- `apps/web/src/hooks/use-calls-export.ts` *(optional)* — fold `handleExport` + `exporting` state
  here if it tidies `CallsBulkActions`.

`calls/page.tsx` shrinks to orchestration: data fetching (`useCalls`), selection state,
`useCallFilters()`, and composition of `<CallsFilterBar/> <CallsBulkActions/> <CallsTable/>` +
mobile `CallCard`/`CallsFilterSheet`. **Target < 250 lines.**

**Parity guarantee:** same URL query params, same filter semantics, same export output, same
bulk endpoints. The Phase 1 tests cover the API/logic; UI parity is verified by manual smoke +
(optionally) a Playwright/RTL smoke added later (not in this plan's scope).

## Alternative Approaches Considered

- **Skip the `scoring.ts` extraction, test `analyzeCall` directly with mocks.** Rejected: mocking
  DB + OpenAI to test arithmetic is brittle and slow; the pure-function seam is simpler and more
  valuable, and it also cleans the service.
- **Jest instead of Vitest.** Rejected: Vitest is ESM/TS-native, near-zero config on this
  esbuild/tsx stack, faster.
- **Do the refactor (Phase 3) first, tests last.** Rejected: that removes the safety net exactly
  when it is most needed. Tests first is the whole point of the ordering.
- **Delete dead code trusting the scanner.** Rejected: the scanner has confirmed false positives
  (`then_no_catch`); per-symbol grep verification is mandatory.

## System-Wide Impact

### Interaction Graph
- **Scoring path:** queue-processor → `analyzeCall()` → (after extraction) `computeWeightedScore()`
  → writes `calls.overall_score`/`score_zone` + `call_criteria_results`. UI reads via `useCalls`
  / analytics endpoints. Extraction must keep this chain byte-identical for the same inputs.
- **Weight edit path:** `PATCH /api/stages/:id` (weight present) → `recomputeAllCallScores()` →
  rewrites every completed call → web invalidates `["calls"]` + `["analytics"]`. Tests pin the
  formula both paths share.

### Error & Failure Propagation
- Recompute is wrapped non-fatally in the stages PATCH handler (weight saves even if recompute
  throws). Tests should assert the pure formula never throws on edge inputs (empty results,
  weight sum 0) so the SQL twin can't either.

### State Lifecycle Risks
- Phase 1/2/3 are code-only — **no schema changes, no migrations, no data writes** beyond what
  already exists. The recompute itself (already shipped) is the only state writer and is not
  modified, only re-pointed at the shared formula.

### API Surface Parity
- No API contract changes. `buildCallConditions`/`formatCallsCsv` extractions are internal.
  `GET /api/calls/export`, `GET /api/calls`, `PATCH /api/stages/:id` behaviour unchanged.

### Integration Test Scenarios
1. Edit a stage weight → all completed calls' scores change consistently with the TS formula;
   `pending`/`failed` calls untouched.
2. A call where every criterion is N/A → stays `overall_score = null`, not 0-scored.
3. Zone boundary call scoring exactly 85.0 → green (both analyze and recompute agree).
4. CSV export of a filtered view → row count + values match the list under the same filters.
5. Outgoing call uses outgoing+all criteria only; incoming uses incoming+all — weighting denom
   differs accordingly.

## Acceptance Criteria

### Functional
- [x] `pnpm test` runs Vitest across the workspace and is green (29 tests, 5 files).
- [x] `computeWeightedScore` extracted; `analyzeCall` consumes the shared formula; the prod
      sample reproduces 56.9 (verbatim extraction = same score).
- [x] Parity test proves recompute zone thresholds == `getScoreZone`.
- [x] All dead symbols in Phase 2 deleted; repo-wide grep shows zero remaining references.
      (6 files + useExtensions/useAnalyticsTrends/useCriteria/useBulkCriteriaDirection +
      formatPercent/formatDate/slugify/transliterate. web build green.)
- [x] `calls/page.tsx` 1004 → 224 lines; extracted useCallFilters + CallsFilterBar +
      CallsTable + CallsBulkActions; JSX moved verbatim, web build green.

### Non-Functional / Quality Gates
- [ ] `pnpm -w typecheck` shows **no new** errors vs the known baseline
      (`queue-processor.ts:129/144`, `stages.ts` reorder `orderedIds[i]`).
- [ ] Local prod build green after each phase.
- [ ] One commit per phase; pushed deliberately (push auto-deploys to https://modoza.noologic.tech).
- [ ] Test files colocated under `__tests__/` per package.

## Success Metrics
- HIGH findings: **1 → 0**.
- Test count: **0 → ≥ ~25** focused assertions covering scoring, zones, conditions, CSV, parity.
- `calls/page.tsx`: **1004 → < 250** lines; monster finding cleared.
- Dead-code findings: **13 functions + 3 utils → 0** (verified set).
- Re-run `fartrun scan .` after Phase 3: HIGH=0, fewer medium (monster + dead code gone).

## Dependencies & Risks
- **Dep:** add `vitest`, `@vitest/coverage-v8` (dev). No runtime deps.
- **Risk — extraction changes scores:** mitigated by extracting *verbatim* and diffing one call's
  output before/after; the mixed-data test pins 56.9.
- **Risk — a "dead" symbol is used via framework magic / dynamic import:** mitigated by per-symbol
  whole-repo grep gate before each delete; `useAuth` and `ManagersLeaderboard` explicitly
  double-checked.
- **Risk — UI regression in Phase 3:** mitigated by behaviour-preserving extraction + manual
  smoke; logic already covered by Phase 1.
- **Risk — auto-deploy on push:** each phase pushed intentionally; prod is live with polling.

## Future Considerations
- Add Playwright/RTL component smoke tests for `CallsFilterBar`/`CallsTable` (deferred).
- Wire `pnpm test` into the GitHub Actions deploy workflow as a gate before build.
- Consider a `POST /api/calls/recompute` admin action reusing `recomputeAllCallScores` (already
  exists internally) once tests cover it.
- Optionally surface per-stage weighted contribution in the call detail UI.

## Documentation Plan
- Update `CLAUDE.md` / project status: testing now exists (`pnpm test`, Vitest), scoring formula
  documented as the single source `scoring.ts`.
- Note the `scoring.ts` ↔ recompute-SQL parity contract in a comment on both sides.

## Sources & References

### Internal
- Health report: `.fartrun/reports/HEALTH-REPORT-2026-06-04.md`
- Scoring math: `apps/api/src/services/analysis.service.ts` (step 7, the inline aggregation)
- Recompute: `apps/api/src/services/score-recompute.service.ts`
- Zone thresholds: `packages/shared/src/utils/index.ts` (`getScoreZone`)
- Filters/CSV helpers: `apps/api/src/routes/calls.ts` (`buildCallConditions`, `/export`)
- Monster file: `apps/web/src/app/(dashboard)/calls/page.tsx`
- Dead-code origin: `docs/plans/2026-06-02-001-refactor-decommission-bm-kc-roles-plan.md`,
  `docs/brainstorms/2026-06-02-km-cleanup-brainstorm.md`

### Tooling
- Vitest (chosen test runner for the pnpm + Turborepo + tsx/esbuild stack).
