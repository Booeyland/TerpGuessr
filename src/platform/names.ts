// Shared by the browser and the API, so it must not import anything.

export const NAME_HINT =
  "3–20 characters: letters, numbers, spaces, periods, underscores, or hyphens.";

// Names that could imply official status or that are plainly abusive.
const BLOCKED = [
  "admin",
  "moderator",
  "official",
  "staff",
  "fuck",
  "shit",
  "bitch",
  "cunt",
  "nigg",
  "fag",
  "rape",
  "nazi",
  "hitler",
  "whore",
  "slut",
  "retard",
];

export function cleanName(raw: string) {
  return String(raw ?? "")
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim();
}

/** Case- and punctuation-insensitive key, so "Terp Fan" and "terp_fan" collide. */
export function nameKey(raw: string) {
  return cleanName(raw)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function nameError(raw: string): string | null {
  const name = cleanName(raw);
  if (name.length < 3 || name.length > 20) return "Use 3–20 characters.";
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]*$/.test(name))
    return "Use letters, numbers, spaces, periods, underscores, or hyphens.";
  if (nameKey(name).length < 3) return "Use at least three letters or numbers.";
  const key = nameKey(name)
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s");
  if (BLOCKED.some((word) => key.includes(word)))
    return "Please choose a different name.";
  return null;
}
