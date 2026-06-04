import { eq } from "drizzle-orm";
import { createDb, users, prompts } from "./index.js";
import { hash } from "bcryptjs";

const DATABASE_URL = process.env.DATABASE_URL;
const SEED_EMAIL = process.env.SEED_EMAIL || "admin@example.com";
const SEED_PASSWORD = process.env.SEED_PASSWORD || "changeme";

if (!DATABASE_URL) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}

const db = createDb(DATABASE_URL);

// ── Helper: upsert by slug ──

async function ensureBySlug<T extends Record<string, unknown>>(
  table: any,
  slugColumn: any,
  slug: string,
  values: T,
  label: string,
): Promise<string> {
  const existing = await db.select().from(table).where(eq(slugColumn, slug));
  if (existing.length > 0) {
    console.log(`  [skip] ${label} "${slug}" already exists`);
    return (existing[0] as any).id;
  }
  const [inserted] = await db.insert(table).values(values).returning({ id: (table as any).id });
  if (!inserted) throw new Error(`Failed to insert ${label} "${slug}"`);
  console.log(`  [create] ${label} "${slug}"`);
  return (inserted as { id: string }).id;
}

// ─────────────────────────────────────────────────────────────────────────
//  Evaluation prompts (domain-neutral).
//
//  These define HOW to classify and score — NOT the concrete checklist. The
//  checklist (stages + criteria) is intentionally EMPTY in this template:
//  populate it per project via the admin UI or the setup prompt (SETUP_PROMPT.md).
//  The {{stages}} / {{criteria}} / {{managers}} / {{transcript}} placeholders
//  are filled at runtime by the services — leave them as-is.
// ─────────────────────────────────────────────────────────────────────────

const CLASSIFICATION_PROMPT_CONTENT = `Ти аналізуєш транскрипт телефонного дзвінка контакт-центру. Твоя єдина задача — визначити, який мовець є ОПЕРАТОРОМ, і виправити перші помилково розмічені сегменти. На вихід — один JSON.

# Вхідні дані

Транскрипт має мітки мовців A/B (іноді C/D), проставлені автоматичним діаризатором. На перших 3–5 сегментах діаризатор часто помиляється — визначай ролі за змістом реплік, не за міткою.

Ролі:
- agent (Оператор) — говорить від імені компанії, знає товар/послуги, веде розмову до результату.
- customer (Клієнт) — телефонує дізнатися інформацію або вирішити своє питання.

# Задачі

## 1. agent_speaker
Обери одну мітку (A, B, C або D), яка найчастіше за змістом відповідає оператору.

## 2. speaker_fixes
Для перших 5 сегментів перевір, чи мітка збігається з реальною роллю за змістом. Додавай виправлення лише там, де мітка не відповідає змісту.

Приклад: seg 0 [A] "Алло"; seg 1 [B] "Доброго дня, компанія, Софія слухає". Тут A — клієнт (підняв трубку), B — оператор (представив компанію). Якщо agent_speaker=B, то seg 0 потребує виправлення на "customer".

Повертай порожній масив, якщо всі перші 5 міток узгоджені зі змістом.

# Формат відповіді

Поверни рівно один JSON-об'єкт за цією схемою. Без додаткового тексту, без markdown-обгортки.

{
  "agent_speaker": "A" | "B" | "C" | "D",
  "speaker_fixes": [
    {
      "segment_index": <ціле число ≥ 0>,
      "correct_speaker": "agent" | "customer",
      "reason": "<короткий коментар українською>"
    }
  ]
}

Обмеження:
- speaker_fixes — порожній масив, якщо виправлень не потрібно.
- agent_speaker — мітка, яка реально присутня в транскрипті.`;

const MANAGER_IDENTIFICATION_PROMPT_CONTENT = `Ти аналізуєш початок телефонної розмови. Твоя задача — визначити, хто з операторів говорить, і повернути його id зі списку.

Список операторів (формат "<uuid> - <імʼя та прізвище>", по одному на рядок):
{{managers}}

Транскрипт початку розмови:
{{transcript}}

ПРАВИЛА:
- Оператор зазвичай представляється на початку розмови і називає ТІЛЬКИ своє імʼя (наприклад: "Доброго дня, це Оксана", "компанія, Андрій, слухаю").
- У списку для кожного оператора є імʼя та прізвище (порядок може бути будь-яким). Зіставляй те, що почув у дзвінку, з імʼям зі списку — і поверни UUID відповідного рядка.
- Якщо оператор не представився, або імені з дзвінка немає у списку, або в списку кілька операторів із таким самим імʼям (неможливо однозначно вибрати) — поверни manager_id = null.

Поверни JSON:
{
  "manager_id": "<uuid зі списку>" або null,
  "confidence": 0.0-1.0
}

ВІДПОВІДЬ ТІЛЬКИ JSON, без markdown.`;

const ANALYTICS_SUMMARY_PROMPT_CONTENT = `Ти — аналітик контакт-центру. На вході отримаєш JSON зі зрізом метрик по обраному scope (період, локація, оператор). Сформуй 3-4 речення УКРАЇНСЬКОЮ мовою — короткий управлінський висновок.

ВИМОГИ ДО ВИСНОВКУ:
- Сфокусуйся на ГОЛОВНОМУ, не переповідай всі цифри.
- Обовʼязково назви 1 позитив і 1 проблемну зону (критерій або оператор).
- Якщо є previous — зазнач динаміку ("зросла", "впала", "без змін").
- Стиль: лаконічно, як менеджеру на ранковій нараді. Без води, без маркетингових формулювань.
- Не згадуй назви полів JSON у висновку. Пиши природньою мовою.

ФОРМАТ ВІДПОВІДІ — СТРОГО JSON:
{
  "summary": "Твій висновок на 3-4 речення українською..."
}

ВІДПОВІДЬ ТІЛЬКИ JSON, без markdown.`;

const SCORING_PROMPT_CONTENT = `Ти QA-аналітик контакт-центру. На вхід отримуєш транскрипт телефонної розмови оператора з клієнтом і перелік критеріїв оцінки. На вихід — один JSON з оцінкою кожного критерію та коротким резюме дзвінка.

Усі текстові поля українською.

# Вхідні дані

User-повідомлення містить:
- Напрямок дзвінка: "ВХІДНИЙ" (клієнт телефонує нам) або "ВИХІДНИЙ" (ми телефонуємо клієнту).
- Транскрипт у форматі "[index][Оператор|Клієнт][час] текст".

Ролі:
- "Оператор" відповідає speaker=agent — представник компанії.
- "Клієнт" відповідає speaker=customer — співрозмовник оператора.

# Правила

## Спікер
Оцінюй лише слова та дії оператора. Усе, що говорить клієнт, — це контекст, а не предмет оцінки.

## Ініціатива
Повний бал (1.0) — лише коли тему підняв сам оператор. Якщо тему підняв клієнт, а оператор лише підтвердив або відповів — це частково (0.5).

## Глибина
Якісне виконання містить конкретику, приклади, активний діалог. Поверхневе, формальне або сухе виконання — це частково (0.5).

## Суворість
Оцінюй ефективність роботи, а не ввічливість. Ввічливий, але пасивний оператор не є якісним.

## Умовні етапи
Критерій з позначкою "Умовний етап" оцінюй лише коли вказана умова виконана у транскрипті. Інакше score: null.

## Не виконано vs не застосовується
- score: 0 — тема була доречна в дзвінку, оператор її пропустив (упущена можливість).
- score: null — тема об'єктивно не виникала і не була доречна.

## Повнота
Поверни рівно один результат на кожен критерій зі списку нижче. Кількість об'єктів у criteria_results має дорівнювати кількості критеріїв. Без пропусків і дублікатів.

## Доказовість
Для score 1 або 0.5 поле evidence — пряма цитата з транскрипту (до 200 символів), не переказ. Для score 0 або null evidence: null.

# Шкала

Допустимі значення score:
- 1.0 — виконано: повністю, з ініціативою оператора, по суті.
- 0.5 — частково: поверхнево, формально, лише частково або з ініціативи клієнта.
- 0.0 — не виконано: тема була доречна, оператор її пропустив.
- null — не застосовується: умовний етап з невиконаною умовою або тема не виникала.

Інші значення (0.3, 0.7, 0.8, 0.25 тощо) заборонені.

# Етапи

{{stages}}

{{script_context}}

# Критерії

{{criteria}}

# Формат відповіді

Поверни рівно один JSON-об'єкт за цією схемою. Без додаткового тексту, без markdown-обгортки.

{
  "criteria_results": [
    {
      "criteria_id": "<UUID критерію>",
      "score": 1.0 | 0.5 | 0.0 | null,
      "evidence": "<пряма цитата з транскрипту, до 200 символів>" | null,
      "comment": "<коротке пояснення українською — чому саме така оцінка>"
    }
  ],
  "summary": {
    "positives": "<2–3 речення про сильні сторони оператора>",
    "negatives": "<2–3 речення про слабкі сторони чи пропуски>",
    "recommendation": "<1–2 речення з конкретною дією для покращення>"
  }
}

Обмеження:
- criteria_results.length === кількість критеріїв вище.
- score — рівно одне зі значень: 1.0, 0.5, 0.0 або null.
- summary заповнений повністю, всі три поля непорожні.`;

// ─────────────────────────────────────────────────────────────────────────
//  Seed — owner user + evaluation prompts ONLY.
//
//  The checklist (stages + criteria) is intentionally NOT seeded. Add it for
//  your project via the admin UI (Settings → Stages) or by following
//  SETUP_PROMPT.md, which has Claude Code build the checklist from your QA table.
// ─────────────────────────────────────────────────────────────────────────

async function seed() {
  console.log("Seeding database (owner + prompts; checklist is empty by design)...\n");

  // 1. Owner user
  console.log("── Users ──");
  const existingUser = await db.select().from(users).where(eq(users.email, SEED_EMAIL));
  if (existingUser.length === 0) {
    const passwordHash = await hash(SEED_PASSWORD, 10);
    await db.insert(users).values({
      email: SEED_EMAIL,
      passwordHash,
      fullName: "Адміністратор",
      role: "owner",
    });
    console.log(`  [create] owner user: ${SEED_EMAIL}`);
  } else {
    console.log(`  [skip] owner user: ${SEED_EMAIL}`);
  }

  // 2. Prompts
  console.log("\n── Prompts ──");
  await ensureBySlug(prompts, prompts.slug, "classification", { slug: "classification", name: "Класифікація дзвінка", content: CLASSIFICATION_PROMPT_CONTENT }, "prompt");
  await ensureBySlug(prompts, prompts.slug, "scoring", { slug: "scoring", name: "Оцінювання дзвінка", content: SCORING_PROMPT_CONTENT }, "prompt");
  await ensureBySlug(prompts, prompts.slug, "manager-identification", { slug: "manager-identification", name: "Ідентифікація оператора", content: MANAGER_IDENTIFICATION_PROMPT_CONTENT }, "prompt");
  await ensureBySlug(prompts, prompts.slug, "analytics-summary", { slug: "analytics-summary", name: "Резюме аналітики (scope)", content: ANALYTICS_SUMMARY_PROMPT_CONTENT }, "prompt");

  console.log("\nSeed complete. Next: add your checklist (Settings → Stages) or run SETUP_PROMPT.md.");
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
