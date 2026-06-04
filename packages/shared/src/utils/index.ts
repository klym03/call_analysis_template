export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || seconds <= 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function formatScore(score: number | null | undefined): string {
  if (score == null) return "—";
  return `${Math.round(score)}%`;
}

export function getScoreZone(
  score: number | null | undefined
): "green" | "yellow" | "red" | null {
  if (score == null) return null;
  if (score >= 85) return "green";
  if (score >= 65) return "yellow";
  return "red";
}

export function getScoreZoneLabel(
  zone: "green" | "yellow" | "red" | null
): string {
  switch (zone) {
    case "green":
      return "Відмінно";
    case "yellow":
      return "Добре";
    case "red":
      return "Потребує покращення";
    default:
      return "—";
  }
}

export function formatDateTime(
  date: Date | string | null | undefined
): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleString("uk-UA", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatPhoneNumber(phone: string | null | undefined): string {
  if (!phone) return "—";
  if (phone.length === 12 && phone.startsWith("380")) {
    return `+${phone.slice(0, 2)} (${phone.slice(2, 5)}) ${phone.slice(5, 8)}-${phone.slice(8, 10)}-${phone.slice(10)}`;
  }
  return phone;
}

