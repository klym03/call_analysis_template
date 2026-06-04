// Pure CSV formatting for the calls export, split out of the route handler so
// it can be unit-tested without a DB. Takes already-fetched rows and returns a
// UTF-8 CSV string (BOM-prefixed, CRLF lines) for Excel.

export interface CallCsvRow {
  createdAt: Date | string | null;
  externalNumber: string | null;
  direction: string | null;
  durationSeconds: number | null;
  status: string;
  overallScore: number | null;
  scoreZone: string | null;
  managerName: string | null;
  sipNumber: string | null;
}

const dirLabel: Record<string, string> = { incoming: "Вхідний", outgoing: "Вихідний" };
const statusLabel: Record<string, string> = { pending: "Очікує", processing: "Обробка", completed: "Завершено", failed: "Помилка" };
const zoneLabel: Record<string, string> = { green: "Відмінно", yellow: "Добре", red: "Потребує покращення" };

export const CSV_HEADER = ["Дата", "Номер", "Напрямок", "Оператор", "SIP", "Тривалість (с)", "Бал", "Зона", "Статус"];

// Quote a field if it contains a comma, quote, or newline (RFC 4180).
function esc(v: unknown): string {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function formatCallsCsv(rows: CallCsvRow[]): string {
  const lines = [CSV_HEADER.join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.createdAt ? new Date(r.createdAt).toISOString().slice(0, 16).replace("T", " ") : "",
        r.externalNumber ?? "",
        r.direction ? dirLabel[r.direction] ?? r.direction : "",
        r.managerName ?? "",
        r.sipNumber ?? "",
        r.durationSeconds ?? "",
        r.overallScore != null ? Math.round(r.overallScore) : "",
        r.scoreZone ? zoneLabel[r.scoreZone] ?? r.scoreZone : "",
        statusLabel[r.status] ?? r.status,
      ]
        .map(esc)
        .join(",")
    );
  }
  // Leading BOM so Excel reads UTF-8 Cyrillic correctly.
  return "﻿" + lines.join("\r\n");
}
