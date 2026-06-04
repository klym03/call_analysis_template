---
title: "Decommission BM/KC evaluation-role duality → single operator role"
type: refactor
status: completed
date: 2026-06-02
origin: docs/brainstorms/2026-06-02-km-cleanup-brainstorm.md
---

# ♻️ Decommission BM/KC evaluation-role duality → single «operator» role

## Overview

Країна Мрій (КМ) розділяла оцінювання на дві ролі — **БМ** (банкетні менеджери на локаціях) і **КЦ** (оператори кол-центру). Modoza — це роздрібний контакт-центр з **однією роллю «оператор»** (see brainstorm: `docs/brainstorms/2026-06-02-km-cleanup-brainstorm.md`, D1). Ця eval-роль вшита у ~40 файлів (схема, класифікація, аналітика, overview, фільтри, evaluation-groups, UI). План описує **Крок 2** декомісії (злиття ролей) + **Крок 3** (очищення seed/промптів), інкрементально, з зеленим білдом після кожної фази (see brainstorm: D4). **Крок 1** (мертві артефакти) вже виконано.

## Problem Statement

Дворольовість тягне зайвий код і UI, які не мають сенсу для магазину:
- DB-колонки `stages.role`, `evaluation_groups.role` + композитний унікальний індекс `(role, slug)` + check `role IN ('bm','kc')`.
- Подвійна деривація `isCallCenter → role` у бекенді й SQL-спліт у аналітиці.
- BM/KC-перемикачі, role-бейджі, role-розділені лідерборди в UI.
- Колізія slug-ів: 3 з 7 груп КМ ділять slug між ролями (`consultation`, `operational`, `bad_connection`).

**Дві різні «role»** — критично не сплутати:
- `users.role` (owner/admin/manager/analyst) — **RBAC, лишається без змін, поза скоупом**.
- eval-role `bm`/`kc` (`EvaluationGroupRole`) — **прибираємо**.

`locations.isCallCenter` **лишається** як операційна властивість локації (привʼязка оператора до персональної SIP-лінії в `managers-tab`), але **перестає** бути eval-дискримінатором.

## Proposed Solution

Звести eval-модель до однієї площини: усі активні групи/етапи застосовні до будь-якого дзвінка; класифікація бачить усі групи; аналітика рахує єдиний flat-скоуп без role-параметра. Видалити role-колонки, зробити `slug` унікальним самостійно, прибрати role-UI.

Виконати **4 під-фази Кроку 2** (зелений білд після кожної) + **Крок 3** (seed/промпти):

```
2a Backend logic → 2b Schema → 2c API routes → 2d Web UI → 3 Seed/Prompts
```

## Technical Approach

### Architecture

Завантажувальна тріада, яку прибираємо:
1. Деривація ролі: `apps/api/src/workers/queue-processor.ts:142-149` та `apps/api/src/services/analysis.service.ts:164-171` (обидві `isCallCenter ? "kc" : "bm"`).
2. SQL-спліт скоупу: `apps/api/src/lib/analytics-filters.ts:172-183` (`buildCallsWhere`).
3. Role-фільтр груп: `apps/api/src/services/classification.service.ts:84-90` (`loadEvaluationGroups`).

Після рефактору: `loadEvaluationGroups()` повертає **усі активні** групи; `classifyCall`/`resolveStagesForGroup`/`isKnownSlugForRole` втрачають параметр `role`; `analyzeCall` обирає групу **тільки за slug**; `buildCallsWhere` дає єдиний скоуп.

---

### Phase 2a — Backend logic (без зміни схеми)

Прибрати role-нитку зі сервісів/воркера/аналітики. Колонки в БД поки лишаються (нешкідливо) — це тримає білд зеленим.

**Файли і зміни:**
- `apps/api/src/services/classification.service.ts`
  - `loadEvaluationGroups(role?)` → `loadEvaluationGroups()`: `where = eq(evaluationGroups.isActive, true)` (прибрати гілку з `eq(role)`) — L84-90.
  - `classifyCall(callId, transcript)` — прибрати параметр `role` (L229-239); коментар L234-235 оновити.
  - `resolveStagesForGroup(groupSlug)` — прибрати `role` (L335-341).
  - `isKnownSlugForRole(slug)` → перейменувати на `isKnownSlug(slug)` — прибрати `role` (L348-354).
  - Прибрати import `EvaluationGroupRole` (L10).
- `apps/api/src/services/analysis.service.ts`
  - Прибрати деривацію ролі L164-171.
  - Вибір групи: `WHERE slug = group_slug` без `AND role = role` (L188-196).
  - Прибрати import `EvaluationGroupRole` (L14).
- `apps/api/src/workers/queue-processor.ts`
  - Прибрати деривацію ролі L142-149 та import (L2).
  - Оновити виклики: `isKnownSlug(call_type)` (L157), `resolveStagesForGroup(call_type)` (L160-163), `classifyCall(id, transcript)` (L174).
  - **Manager-identification (Open Q1, resolved):** замінити гейт `role === "bm"` (L206) на умову **`!nextCall.manager_id`** — LLM-ідентифікація запускається лише коли оператора не визначив SIP при пулінгу. Працює для обох сценаріїв Modoza (1:1 SIP↔оператор → ніколи не викликається; спільні лінії → викликається). (see brainstorm: Open Q1)
- `apps/api/src/lib/analytics-filters.ts`
  - Прибрати `AnalyticsRole` (L24), `role` зі `ScopeFilters` (L36), парсинг `query.role` (L62-65).
  - `buildCallsWhere`: прибрати kc/bm-гілки (L149-187) → єдиний предикат (усі дзвінки). Зберегти решту фільтрів (дати/локації/менеджери/типи).
  - Перевірити похідні: `buildScoreableWhere`, `buildCallsWhereIgnoreTypes`, `buildPreviousCallsWhere`, `buildPreviousScoreableWhere` — прибрати прокидання `roleOverride`.
- `apps/api/src/services/analytics-summary.service.ts`
  - Прибрати import `AnalyticsRole` (L32), `role: filters.role ?? "all"` (L143), `roleLabel`-блок (L212-218).

**Acceptance 2a:** `tsc -p apps/api` не дає НОВИХ помилок поза вже відомими передіснуючими; кількість помилок не зростає. Пайплайн (transcribe→classify→analyze) логічно цілісний при одному скоупі.

---

### Phase 2b — Schema (greenfield, перегенерація baseline)

Нема продакшн-БД → **data-міграція не потрібна**, просто перегенеровуємо baseline.

**`packages/db/src/schema.ts`:**
- Видалити `stages.role` (L155).
- Видалити `evaluationGroupRoleEnum` + `EvaluationGroupRole` type (L168-169).
- Видалити `evaluationGroups.role` (L177).
- Унікальний індекс `(role, slug)` → `uniqueIndex("evaluation_groups_slug_idx").on(t.slug)` (L190).
- Видалити check `evaluation_groups_role_check` (L191-194).

**Дії:**
```bash
# прибрати стару baseline і перегенерувати
rm -rf packages/db/drizzle
DATABASE_URL="postgresql://modoza:modoza_dev@localhost:5433/modoza" \
  pnpm --filter @repo/db exec drizzle-kit generate
```

**Acceptance 2b:** новий baseline SQL без `role`-колонок у `stages`/`evaluation_groups`, унікальність по `slug`, без enum `evaluation_group_role`. `grep -ri "evaluationGroupRole\|stages.role\|\.role.*bm" packages/db` чисто.

---

### Phase 2c — API routes

- `apps/api/src/routes/stages.ts`: прибрати `roleSchema` (L11), `role` з create (L17)/update (L24)/list-select (L40).
- `apps/api/src/routes/evaluation-groups.ts`: прибрати `roleSchema` (L12), `role` з create (L18)/update (L26); insert/update вже через `...body`. Slug-валідація вже по slug-only (L121-129/L151-160) — лишається коректною.
- `apps/api/src/routes/calls.ts`:
  - List-join: прибрати role-CASE дизамбігуацію — join по `eq(calls.callType, evaluationGroups.slug)` only (L138-143).
  - Detail-lookup L211-219 вже slug-only → стає коректним (зникає latent-bug дублю-slug).
- `apps/api/src/routes/analytics.ts`: `/summary` POST прибрати `role: body.role` (L323); `fetchCriteriaSlice` прибрати `roleCriteriaFilter` (L129-136). `/locations`/`/trends-locations` лишають `isCallCenter` як **returned field** (для бейджа локації — операційне, OK).

**Acceptance 2c:** `grep -rn "z.enum(\[\"bm\"" apps/api/src/routes` чисто; усі analytics-ендпоінти приймають запит без `role` і повертають коректні дані.

---

### Phase 2d — Web UI (гейт: `next build` зелений)

**Видалити повністю (UI існує лише щоб обрати/розділити BM vs KC):**
- BM/KC-перемикач: `components/overview/scope-bar.tsx` (ROLE_OPTIONS L82-83, render L319; role-фільтри локацій L173-181 / менеджерів L189-190 / типів L215-216; групування КЦ L599-601, бейдж L652, strip " (КЦ)" L793) та `components/overview/overview-filter-sheet.tsx` (L48-49, L97-98, L102-104, L122, L205-212, L253, L322).
- Role-фільтр: `components/managers/managers-filters.tsx` (L41-43/L182, вкл. "Всі"; role-фільтр локацій L110-111), `components/settings/groups-tab.tsx` (L33/L44/L48-52/L91/L103/L127-132), `components/settings/stages-tab.tsx` (L81-93/L101-102/L233/L245).
- Role-селектор: `components/evaluation-groups/group-form.tsx` (L17/L23/L32/L43/L54/L77-80), `components/stages/stage-form.tsx` (L9/L15/L24/L56/L67/L88-91).
- Role-бейджі: `manager-detail-view.tsx` (RoleBadge L127/L190), `managers-leaderboard-card.tsx` (L63/L167/L219-229), `settings/groups-tab.tsx` badge, `stages/stage-card.tsx` (L66/L72), КЦ-бейджі у scope-bar/filter-sheet/calls-filter-sheet.
- Role-залежна логіка: `role-section.tsx` `showLocations={scope.role !== "kc"}` (L84) → **безумовно** показувати локації; `group-stages-config.tsx` role-matched фільтр етапів (L64-66/L114) → **усі** етапи доступні; slug-dedup-by-role у `calls/page.tsx` (L160-177), scope-bar, filter-sheet → прибрати (slug унікальний).

**Прибрати параметр / дефолт (логіка лишається):**
- `app/(dashboard)/page.tsx`: прибрати `parseRole` (L53-54), `role` зі скоупу (L80/L128/L283-287), `<RoleSection role={null}>` (L350-351) — RoleSection або спростити, або прибрати prop.
- `hooks/use-analytics.ts`: прибрати `AnalyticsRole` (L9), `role` зі ScopeFilters (L17), серіалізацію (L53). `hooks/use-evaluation-groups.ts` (L22/L28), `hooks/use-stages.ts` (L14) — прибрати `role` з типів.
- `hero-chart.tsx` (L71), `types-breakdown.tsx` (L119): перестати слати `role`.
- `manager-detail-view.tsx`: прибрати деривацію `role` (L60/L70).

**ЗБЕРЕГТИ (операційне, не eval-role):**
- `locations.isCallCenter` у `settings/managers-tab.tsx` (оператор-vs-менеджер SIP-UX, L65+, форма L697-703) і `routes/locations.ts` — лишається як властивість локації.

**Acceptance 2d:** `pnpm --filter @repo/web build` зелений; у `apps/web/src` нема `"bm"|"kc"`, `EvaluationGroupRole`, `AnalyticsRole`, RoleBadge; дашборд/overview/менеджери рендеряться без перемикача ролі.

---

### Phase 3 — Seed + промпти під Modoza (частина «чек-ліст потім»)

(see brainstorm: D3 — доменна модель Modoza визначається окремо; тут лише знімаємо КМ-вміст і даємо нейтральну/порожню основу)

- `packages/db/src/seed.ts`: прибрати КМ-локації/операторів/банкетні етапи/критерії/групи (L197-639, L828-980); лишити структуру seed (адмін-користувач, prompts-рядки), групи/етапи/критерії — порожні або 1 нейтральний приклад до окремої фази. **Усі нові групи — унікальні slug-и** (вимога 2b).
- Промпти класифікації/оцінки в seed (CLASSIFICATION_PROMPT_CONTENT, SCORING_PROMPT_CONTENT) + `soniox.ts` контекст (L30/L39-40/L83) — прибрати «дитячі центри/банкети/міста КМ», лишити нейтральний шаблон під роздріб (фінально переписується у фазі «чек-ліст»).

**Acceptance 3:** `grep -rni "країна мрій\|fun planet\|банкет\|свят" packages/db/src apps/api/src` чисто; `pnpm --filter @repo/db db:seed` проходить на чистій БД; класифікація працює на одній площині груп.

## Alternative Approaches Considered

1. **Лишити role-машинерію, юзати тільки KC** (відхилено в брейнштборму) — мінімум змін зараз, але тягне мертвий UI/логіку й колізії slug. (see brainstorm: відхилений варіант B)
2. **Чистий аркуш за один прохід** (відхилено) — найчистіший кінцевий стан, але додаток неробочий до кінця ребілду; складніше ревʼю. Обрано інкрементальний (D4).

## System-Wide Impact

### Interaction Graph
Пулінг (`binotel.service.poll`) → insert call (location_id, manager_id з SIP) → `queue-processor.processNextCall`: ~~derive role~~ → `transcribeCall` → `classifyCall(transcript)` (усі групи) → `remapSpeakers` → **manager-id якщо `!manager_id`** → `analyzeCall(transcript, classification)` (група за slug). Аналітика: route → `parseScopeFilters` (без role) → `buildCallsWhere` (єдиний скоуп) → summary/overview/managers/types.

### Error & State Lifecycle
- Greenfield → нема ризику осиротілих рядків від міграції (baseline перегенерується).
- Існуючі дзвінки з `callType`, що був role-scoped: після уніфікації `isKnownSlug` валідуватиме по новому набору; невідповідні → reclassify (self-heal, наявна логіка queue-processor).
- Manager-id: зміна гейта `role==="bm"` → `!manager_id` не створює стану; non-fatal try/catch лишається.

### API Surface Parity
Усі analytics-ендпоінти (`/overview`, `/trends`, `/managers`, `/types`, `/summary`, `/criteria`) ділять `buildCallsWhere` → одна зміна покриває всі. `stages`/`evaluation-groups` CRUD — прибрати role симетрично в create+update+list.

### Integration Test Scenarios
1. Дзвінок на КЦ-локацію без SIP-оператора → manager-id LLM спрацьовує (нова умова `!manager_id`).
2. Дзвінок на локацію з 1:1 SIP → оператор із пулінгу, LLM не викликається.
3. Класифікація: дзвінок, що раніше був `kc:consultation` → тепер єдина група `consultation`.
4. Аналітика overview без `?role=` → агрегує всі дзвінки (раніше дефолт «bm»).
5. Re-analyze старого дзвінка з legacy callType → self-heal через `isKnownSlug`.

## Acceptance Criteria

### Functional
- [x] Класифікація/оцінка працюють без параметра `role`; група резолвиться за slug.
- [x] Manager-id LLM запускається лише коли `!manager_id` (не залежить від ролі).
- [x] Аналітика повертає єдиний flat-скоуп; жоден ендпоінт не вимагає `role`.
- [x] UI: дашборд, overview, менеджери, settings (groups/stages) — без BM/KC-перемикачів і role-бейджів.

### Non-Functional / Quality Gates
- [x] `pnpm --filter @repo/web build` зелений (8/8 сторінок).
- [x] `tsc -p apps/api`: 6 передіснуючих помилок, 0 нових (фактично менше — прибрано and/eq unused).
- [x] `drizzle-kit generate` дає чистий baseline без role-колонок/enum (stages 8 колонок, єдиний role — user_role).
- [x] `grep` по `"bm"|"kc"`, `EvaluationGroupRole`, `AnalyticsRole` у `apps`/`packages` чисто (окрім `users.role` RBAC).
- [x] `locations.isCallCenter` лишається робочим у `managers-tab` (SIP-UX).

## Open Questions

1. **Q1 (manager-id)** — **resolved у плані**: гейт `role==="bm"` → `!manager_id`. Працює без знання SIP-структури Binotel. Якщо згодом виявиться, що оператори ніколи не діляться лініями — сервіс `manager-identification.service.ts` + `reidentify-managers.ts` можна буде видалити окремим PR.
2. **Q2 (локації / multi-store)** — поза скоупом цього рефактору. `locations` лишається generic; `isCallCenter` зберігається як операційна властивість. Рішення про кількість точок не блокує злиття ролей. (see brainstorm: Open Q2)

## Risks & Mitigation
- **Великий web-фоллаут (~20 компонентів)** → фаза 2d окремо, гейт `next build`; видаляти перемикачі перед тим, як прибирати role з хуків.
- **Пропустити приховану role-залежність** → перед merge повторити grep-аудит із Acceptance.
- **Seed-колізія slug** → знімається фазою 3 (унікальні slug-и) одночасно зі зміною індексу 2b.

## Sources & References

### Origin
- **Brainstorm:** [docs/brainstorms/2026-06-02-km-cleanup-brainstorm.md](../brainstorms/2026-06-02-km-cleanup-brainstorm.md). Carried-forward: D1 (одна роль), D4 (інкрементально), Open Q1 (manager-id → SIP-залежне).

### Internal References (поточний стан, до рефактору)
- Схема ролей: `packages/db/src/schema.ts:155,168-169,177,190-194`
- Деривація ролі: `apps/api/src/workers/queue-processor.ts:142-149,206`; `apps/api/src/services/analysis.service.ts:164-171`
- Role-фільтр груп/класифікація: `apps/api/src/services/classification.service.ts:84-90,229-239,335-354`
- SQL-спліт аналітики: `apps/api/src/lib/analytics-filters.ts:24,36,62-65,149-187`
- Маршрути: `routes/stages.ts:11,17,24,40`; `routes/evaluation-groups.ts:12,18,26`; `routes/calls.ts:138-143,211-219`; `routes/analytics.ts:129-136,323`
- Web role-UI: `components/overview/scope-bar.tsx`, `overview-filter-sheet.tsx`, `role-section.tsx:84`; `components/managers/*`; `components/settings/groups-tab.tsx`, `stages-tab.tsx`; `components/evaluation-groups/*`, `components/stages/*`; `app/(dashboard)/page.tsx:53-54,80,128`
- Seed КМ-вміст: `packages/db/src/seed.ts:197-639,828-980`; промпти `apps/api/src/lib/transcription/soniox.ts:30,39-40,83`
