# Setup prompt — spin up a new call-analysis project from this template

**How to use:** clone this template, open it in Claude Code, fill in every
`〈…〉` placeholder below with your project's real data, then paste the whole
filled-in document to Claude Code with: *"Build this project to production
following the instructions at the bottom."* Claude Code will configure
branding, wire the telephony provider(s), build the checklist, enable any
optional modules, run it locally, and deploy.

Leave a section blank/`SKIP` if it doesn't apply.

---

## 1. Project identity
- **Brand name:** 〈e.g. Modoza〉
- **Tagline:** 〈e.g. контроль якості дзвінків контакт-центру〉
- **Browser title:** 〈e.g. Modoza — Аналізатор дзвінків〉
- **Primary language of UI/prompts:** 〈e.g. Ukrainian〉
- **Admin login email:** 〈e.g. admin@brand.com〉

## 2. Telephony
- **Provider(s):** 〈Binotel | Ringostat | both〉
- **Binotel API key / secret:** 〈… / …〉  (SKIP if not used)
- **Ringostat API key / project id:** 〈… / …〉  (SKIP if not used — requires wiring optional-modules/ringostat)
- **Ingestion mode:** 〈polling (default) | webhook | both〉

## 3. AI services
- **OpenAI API key:** 〈sk-…〉
- **LLM model:** 〈e.g. gpt-4.1〉
- **Soniox API key (transcription):** 〈…〉
- **Transcription languages:** 〈e.g. uk, ru〉
- **Domain vocabulary hints** (products, services, brand terms for better STT): 〈…〉

## 4. QA checklist  ← the most important section
Paste your QA evaluation table. For each criterion give: **stage**, **criterion
text**, **direction** (incoming / outgoing / all), optional **importance weight**
(per stage), and whether it's **conditional**.

> Tip: paste the client's raw QA table; Claude Code will normalize it into
> stages + criteria. The scoring engine is stage-weighted (see scoring.ts):
> each stage has a weight; the overall score is the weighted average of
> per-stage averages.

```
〈paste your stages + criteria here, e.g.:

STAGE «Привітання» (weight 1)
  - Привітався (all)
  - Представив компанію та оператора (all)

STAGE «Виявлення потреби» (weight 2, incoming)
  - Уточнив мету звернення (incoming)
  ...

STAGE «Пропозиція» (weight 3, all)
  - Запропонував конкретні варіанти (all)
  ...
〉
```

## 5. Optional modules (from optional-modules/)
- **Locations** (physical points + per-location SIP lines): 〈yes / no〉
- **Evaluation groups** (different criteria per operator role, e.g. BM/KC): 〈yes / no〉
  - If yes, list roles + which stages apply to each.

## 6. Operators (optional, for SIP → name attribution)
List `Full name — SIP number` rows, or `SKIP` to add later in the UI:
```
〈Іван Петренко — 905
 Олена Коваль — 908〉
```

## 7. Deployment
- **Server IP:** 〈e.g. 164.92.x.x〉
- **Domain:** 〈e.g. project.example.com〉  (point its A-record at the server first)
- **Deploy method:** 〈GitHub Actions CI/CD (push→main) | manual docker compose〉
- **GitHub repo:** 〈git@github.com:org/project.git〉

---

## INSTRUCTIONS TO CLAUDE CODE

Execute in order, verifying each step before the next:

1. **Branding** — set the values in `packages/shared/src/brand.ts` from §1.
2. **Env** — create `.env` (from `.env.example`) and `.env.prod` (from
   `.env.prod.example`) with §2/§3/§7 values. Never commit them.
3. **Telephony** — if §2 includes Ringostat, integrate `optional-modules/ringostat`
   per `optional-modules/README.md` (schema + worker + env), then
   `pnpm --filter @repo/db db:push`. Binotel is already wired.
4. **Optional modules** — for each `yes` in §5, integrate the module per
   `optional-modules/README.md` (schema snippet → `db:push` → routes/UI), and
   adjust `analysis.service.ts` criteria selection if evaluation-groups is on.
5. **Checklist** — turn §4 into stages + criteria. Either extend
   `packages/db/src/seed.ts` with the stages/criteria arrays, or create them via
   the admin API/UI. Set per-stage weights from §4.
6. **Transcription hints** — update `SONIOX_CONTEXT` in
   `apps/api/src/lib/transcription/soniox.ts` with §3 vocabulary.
7. **Operators** — if §6 given, create them (role `manager`, with `sipNumber`)
   via `POST /api/managers`.
8. **Run locally** — `pnpm install`, start Postgres (`docker compose -f
   docker-compose.dev.yml up -d`), `pnpm --filter @repo/db db:push`,
   `pnpm --filter @repo/db db:seed`, `pnpm dev`. Verify login + an end-to-end
   call analysis. Run `pnpm test` and `pnpm -w` typechecks green.
8. **Deploy** — per §7: set the domain in `nginx/`, `docker-compose.prod.yml`,
   `.github/workflows/deploy.yml`; set GitHub secrets (`VPS_HOST`, `VPS_USER`,
   `VPS_SSH_KEY`, `ENV_PROD` = full `.env.prod`); push to `main` to trigger the
   deploy; verify SSL + login on the live domain; enable Binotel/Ringostat
   polling.

Report what was wired, what was skipped, and the live URL.
