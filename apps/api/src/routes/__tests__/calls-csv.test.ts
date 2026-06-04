import { describe, it, expect } from "vitest";
import { formatCallsCsv, CSV_HEADER, type CallCsvRow } from "../calls-csv.js";

const baseRow: CallCsvRow = {
  createdAt: new Date("2026-06-02T14:49:00Z"),
  externalNumber: "0676184343",
  direction: "outgoing",
  durationSeconds: 54,
  status: "completed",
  overallScore: 45.4,
  scoreZone: "red",
  managerName: "Анастасія Вишневська",
  sipNumber: "911",
};

function rows(csv: string): string[] {
  // strip BOM, split on CRLF
  return csv.replace(/^﻿/, "").split("\r\n");
}

describe("formatCallsCsv", () => {
  it("prefixes a UTF-8 BOM and uses CRLF line endings", () => {
    const csv = formatCallsCsv([baseRow]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("\r\n");
  });

  it("emits the UA header row first", () => {
    const csv = formatCallsCsv([]);
    expect(rows(csv)[0]).toBe(CSV_HEADER.join(","));
    expect(rows(csv)[0]).toContain("Напрямок");
  });

  it("maps direction / status / zone codes to UA labels and rounds the score", () => {
    const line = rows(formatCallsCsv([baseRow]))[1]!.split(",");
    expect(line[2]).toBe("Вихідний"); // direction
    expect(line[6]).toBe("45"); // overallScore rounded
    expect(line[7]).toBe("Потребує покращення"); // zone
    expect(line[8]).toBe("Завершено"); // status
  });

  it("renders an empty operator cell when managerName is null", () => {
    const csv = formatCallsCsv([{ ...baseRow, managerName: null }]);
    const line = rows(csv)[1]!.split(",");
    expect(line[3]).toBe(""); // operator empty
  });

  it("quotes values containing commas, quotes, or newlines (RFC 4180)", () => {
    const csv = formatCallsCsv([{ ...baseRow, managerName: 'Ko, "Z"\nX' }]);
    expect(csv).toContain('"Ko, ""Z""\nX"');
  });

  it("leaves score/zone cells empty when unscored", () => {
    const csv = formatCallsCsv([{ ...baseRow, overallScore: null, scoreZone: null }]);
    const line = rows(csv)[1]!.split(",");
    expect(line[6]).toBe(""); // score
    expect(line[7]).toBe(""); // zone
  });
});
