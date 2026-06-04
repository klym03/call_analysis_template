/**
 * Small utility — stable colored initial avatar for a manager.
 *
 * Hash the manager id into a 6-color palette so the same person always renders
 * with the same hue, no PII exposed. First non-space character of the full
 * name is used as the initial.
 */

const PALETTE = [
  { bgClass: "bg-blue-100", textClass: "text-blue-700" },
  { bgClass: "bg-emerald-100", textClass: "text-emerald-700" },
  { bgClass: "bg-amber-100", textClass: "text-amber-700" },
  { bgClass: "bg-rose-100", textClass: "text-rose-700" },
  { bgClass: "bg-violet-100", textClass: "text-violet-700" },
  { bgClass: "bg-teal-100", textClass: "text-teal-700" },
] as const;

export interface InitialAvatar {
  letter: string;
  bgClass: string;
  textClass: string;
}

export function getInitialAvatar(fullName: string, id: string): InitialAvatar {
  const trimmed = fullName.trim();
  const letter = trimmed.length > 0 ? trimmed[0]!.toUpperCase() : "?";

  // Simple djb2-style hash of the id → stable palette index
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  const palette = PALETTE[hash % PALETTE.length]!;

  return {
    letter,
    bgClass: palette.bgClass,
    textClass: palette.textClass,
  };
}
