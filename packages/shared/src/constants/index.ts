export const CALL_STATUSES = [
  "pending",
  "processing",
  "completed",
  "failed",
] as const;

export const CALL_STATUS_LABELS: Record<string, string> = {
  pending: "Очікує",
  processing: "Обробляється",
  completed: "Завершено",
  failed: "Помилка",
};

export const SCORE_ZONES = ["green", "yellow", "red"] as const;

export const SCORE_ZONE_LABELS: Record<string, string> = {
  green: "Відмінно (85-100)",
  yellow: "Добре (65-85)",
  red: "Потребує покращення (<65)",
};

export const STOP_WORDS = [
  "бажаєте",
  "можливо",
  "берете",
  "хотіли б",
  "цікавить",
  "напевно",
  "мабуть",
  "не знаю чи підійде",
  "може вам сподобається",
] as const;

export const FORBIDDEN_DIMINUTIVES = [
  "іменничків",
  "дзвіночок",
  "столичок",
  "водичку",
  "сочок",
  "грошики",
] as const;

export const ALLOWED_DIMINUTIVES = [
  "тортик",
  "кімнатка",
  "рочків",
  "столик",
] as const;

export const FILLER_PHRASES = [
  "дивіться",
  "в разі чого телефонуйте",
  "вибачте що турбуємо",
  "займу трішки часу",
  "ви собі подумайте",
] as const;

export const USER_ROLES = ["owner", "admin", "manager", "analyst"] as const;

export const USER_ROLE_LABELS: Record<string, string> = {
  owner: "Власник",
  admin: "Адміністратор",
  manager: "Менеджер",
  analyst: "Аналітик",
};

export const MAX_CALLS_PER_POLL = 10;
export const DEFAULT_POLL_INTERVAL = 5; // minutes
export const MIN_CALL_DURATION = 60; // seconds
export const MAX_RETRY_COUNT = 3;
