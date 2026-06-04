# Call Analysis Template

A production-ready monorepo template for building **call-quality analysis**
products: ingest calls from telephony, transcribe with diarization, score each
call against a configurable QA checklist with an LLM, and review results in a
dashboard with analytics.

Distilled from two shipped projects (Країна Мрій, Modoza). The base is lean and
opinionated; broader capabilities live in [`optional-modules/`](optional-modules/).

## ⚡ Start a new project

1. Clone this template into a new repo.
2. Open [`SETUP_PROMPT.md`](SETUP_PROMPT.md), fill in your project's data
   (brand, telephony, QA checklist, deploy target).
3. Paste it to Claude Code → it configures, wires, runs, and deploys.

## What you get (base)

- **Monorepo:** pnpm + Turborepo — `apps/api` (Hono), `apps/web` (Next.js 15),
  `packages/db` (Drizzle + Postgres), `packages/shared`.
- **Telephony:** Binotel (polling worker + webhook ingestion). Ringostat
  available as an optional module.
- **Transcription:** Soniox (UA/RU diarization), provider-abstracted.
- **Scoring:** LLM scores each call against stage→criteria; **stage-weighted**
  overall score (`scoring.ts`), three score zones, recompute-on-weight-change.
  Criteria are **direction-based** (incoming/outgoing).
- **Dashboard:** calls list (filters, search, CSV export, bulk re-analyze),
  call detail with transcript + per-criterion breakdown, analytics overview,
  settings (stages/criteria CRUD, operators, polling).
- **Ops:** Docker Compose (dev / prod-like / prod with nginx + Let's Encrypt),
  GitHub Actions deploy (push→main → VPS), Vitest test suite.

## What's intentionally NOT in the base

Kept in [`optional-modules/`](optional-modules/) to stay lean — wire per project:

- **Ringostat** — second telephony provider.
- **Locations** — physical points + per-location SIP lines.
- **Evaluation groups** — role-based criteria sets (e.g. BM/KC).

The **checklist is empty by design** — `packages/db/src/seed.ts` seeds only the
owner user + the (domain-neutral) evaluation prompts. Add your checklist via the
admin UI or `SETUP_PROMPT.md`.

## Local development

```bash
cp .env.example .env            # fill in keys
pnpm install
docker compose -f docker-compose.dev.yml up -d   # Postgres
pnpm --filter @repo/db db:push                   # apply schema
pnpm --filter @repo/db db:seed                   # owner + prompts
pnpm dev                                         # api :3001 + web :3000
pnpm test                                        # Vitest
```

## Branding

Edit one file: [`packages/shared/src/brand.ts`](packages/shared/src/brand.ts)
(name, tagline, title, login placeholder). Used by the web UI and backend
prompts.

## Architecture notes

- Schema-as-source-of-truth via `drizzle-kit push` (no tracked migrations).
- The scoring math is a pure, tested function (`apps/api/src/services/scoring.ts`)
  shared by the live analysis path and the historical recompute — keep them in
  parity (there's a parity test).
- The queue processor pipeline: transcribe → identify speakers → (resolve
  operator by SIP) → score by direction.
