# Optional modules

Drop-in capabilities from the donor projects (Країна Мрій / Modoza) that the
**base template intentionally leaves out** to stay lean. Each is a working
reference implementation — wire it into the live app only when a project needs
it. `SETUP_PROMPT.md` (repo root) instructs Claude Code to integrate the ones
you select.

The base template ships with **Binotel** telephony, a **single operator role**,
**direction-based criteria** (incoming/outgoing), and **no locations/groups** —
the Modoza model. Everything below is additive.

| Module | What it adds | Coupling |
|---|---|---|
| `ringostat/` | Ringostat as a 2nd telephony provider (alongside Binotel) | Low–medium (schema + worker) |
| `locations/` | Physical locations + per-location SIP lines | Medium (schema FKs on users/calls) |
| `evaluation-groups/` | Role-based criteria groups (e.g. BM/KC) with per-group stage sets | Medium–high (schema + scoring) |

To integrate a module: copy its files into the matching `apps/api` / `apps/web`
paths, apply its schema snippet to `packages/db/src/schema.ts`, run
`pnpm --filter @repo/db db:push`, register routes/workers/tabs, then typecheck.

---

## 1. Ringostat provider

**Files** → copy into the live tree:
- `ringostat/lib/ringostat.ts` → `apps/api/src/lib/`
- `ringostat/services/ringostat.service.ts` → `apps/api/src/services/`
- `ringostat/workers/ringostat-polling-worker.ts` → `apps/api/src/workers/`

**Schema** — add to `packages/db/src/schema.ts`:
```ts
export const telephonyProviderEnum = pgEnum("telephony_provider", ["binotel", "ringostat"]);
```
On the `calls` table add: `provider` (telephonyProviderEnum, default "binotel"),
make `binotelCallId` nullable, add `ringostatCallId` (varchar 100, nullable),
add `ringostatMetadata` (jsonb). Indexes + consistency check:
```ts
uniqueIndex("calls_ringostat_id_idx").on(t.ringostatCallId),
check("calls_provider_id_consistency",
  sql`(${t.provider} = 'binotel' AND ${t.binotelCallId} IS NOT NULL AND ${t.ringostatCallId} IS NULL)
   OR (${t.provider} = 'ringostat' AND ${t.ringostatCallId} IS NOT NULL AND ${t.binotelCallId} IS NULL)`),
```

**Env** (add to `.env`/`.env.prod` + `apps/api/src/env.ts` as optional):
```
RINGOSTAT_API_KEY=
RINGOSTAT_PROJECT_ID=
```

**Wire** — register the worker in `apps/api/src/index.ts` next to the Binotel
polling worker (start it only when `RINGOSTAT_API_KEY` is set).

---

## 2. Locations + SIP lines

**Files**:
- `locations/routes/locations.ts` → `apps/api/src/routes/`
- `locations/hooks/use-locations.ts` → `apps/web/src/hooks/`
- Build a `Settings → Locations` tab in the web app (CRUD over the hook).

**Schema** — add `locations` and `sip_lines` tables, plus FKs:
```ts
export const locations = pgTable("locations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 100 }).unique().notNull(),
  isCallCenter: boolean("is_call_center").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
  // provider per location if combined with the Ringostat module
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
});

export const sipLines = pgTable("sip_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  sipNumber: varchar("sip_number", { length: 20 }).unique().notNull(),
  locationId: uuid("location_id").references(() => locations.id, { onDelete: "cascade" }).notNull(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }).unique(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
});
```
Add `locationId` (uuid, FK → locations, onDelete set null) to `users` and `calls`,
plus `index("calls_location_idx").on(t.locationId)`.

**Wire** — mount the route in `apps/api/src/index.ts`; resolve a call's location
from its SIP line during ingestion (see `sip_lines.location_id`).

---

## 3. Evaluation groups (role-based criteria)

Use when different operator roles (e.g. BM vs KC, or sales vs support) must be
scored against **different stage subsets**, optionally conditionally.

**Files**:
- `evaluation-groups/routes/evaluation-groups.ts` → `apps/api/src/routes/`
- `evaluation-groups/hooks/use-evaluation-groups.ts` → `apps/web/src/hooks/`
- `evaluation-groups/components/*` → `apps/web/src/components/evaluation-groups/`
- `evaluation-groups/components/groups-tab.tsx` → `apps/web/src/components/settings/`

**Schema** — add `evaluation_groups` + `evaluation_group_stages` (M2M):
```ts
export const evaluationGroups = pgTable("evaluation_groups", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 100 }).notNull(),
  role: varchar("role", { length: 10 }).notNull().default("bm"),
  description: text("description"),
  sortOrder: integer("sort_order").default(0),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, (t) => [ uniqueIndex("evaluation_groups_role_slug_idx").on(t.role, t.slug) ]);

export const evaluationGroupStages = pgTable("evaluation_group_stages", {
  id: uuid("id").defaultRandom().primaryKey(),
  groupId: uuid("group_id").references(() => evaluationGroups.id, { onDelete: "restrict" }).notNull(),
  stageId: uuid("stage_id").references(() => stages.id, { onDelete: "restrict" }).notNull(),
  isAlways: boolean("is_always").notNull().default(true),
  conditionType: varchar("condition_type", { length: 100 }),
  conditionDescription: text("condition_description"),
}, (t) => [ uniqueIndex("evaluation_group_stages_unique_idx").on(t.groupId, t.stageId) ]);
```

**Wire** — mount the route; in `analysis.service.ts`, select the criteria for a
call by resolving the operator's role → group → its stage set, **instead of**
(or in addition to) the base direction filter. This is the highest-coupling
change — review the scoring path carefully and add tests (the base
`scoring.ts`/`computeWeightedScore` stays unchanged; only criteria *selection*
differs).
