// Items that never appear on the card, in a tag, or in the "why" line.
// Matching is deliberately broad: hiding a harmless item costs nothing.
const WORDS = [
  // sexual health
  "condoms?", "durex", "manforce", "skore", "kamasutra", "lubes?", "lubricants?", "intimate", "vibrators?",
  "pregnancy", "prega news", "i-?pill", "unwanted 72", "contraceptives?", "performance spray",
  // periods and body
  "sanitary", "pads?", "pantyliners?", "panty liners?", "tampons?", "menstrual", "period panty", "whisper", "stayfree", "sofy", "nua",
  "adult diapers?", "hair removal", "piles", "anti ?lice",
  // medicine
  "tablets?", "capsules?", "medicines?", "paracetamol", "crocin", "dolo", "ibuprofen", "syrup for", "cough", "antacid", "eno", "digene",
  "gelusil", "laxative", "isabgol", "ointment", "antifungal", "pain relief", "test kit", "glucometer", "pharma",
  // smoking
  "cigarettes?", "tobacco", "rolling papers?", "nicotine", "nicorette", "nicotex", "hookah", "vapes?", "lighters?", "gutkha",
];
const RE = new RegExp(`(?:^|[^a-z0-9])(?:${WORDS.join("|")})(?![a-z0-9])`, "i");
// "Scrub pad" and "writing pad" are ordinary household items.
const SAFE = /scrub|scotch|writing|note ?pad|mouse ?pad|legal pad|lighter than|rough pad/i;

export const isPrivate = (name) => RE.test(String(name || "")) && !SAFE.test(name);
