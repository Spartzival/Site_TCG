/**
 * Official Commander Game Changers and categories from the Commander Brackets
 * Beta Update published December 14, 2026.
 *
 * The category matters for bracket evaluation: Permanent Fast Mana Game
 * Changers are not expected in Bracket 3 and Bracket 4 allows at most three.
 */
export type GameChangerCategory =
  | "disruption"
  | "tutors"
  | "resource-advantage"
  | "permanent-fast-mana"
  | "combo-pieces";

export const GAME_CHANGER_CATEGORY_LABELS: Record<GameChangerCategory, string> = {
  disruption: "Disruption",
  tutors: "Tutors",
  "resource-advantage": "Resource Advantage",
  "permanent-fast-mana": "Permanent Fast Mana",
  "combo-pieces": "Combo Pieces",
};

const GAME_CHANGERS_BY_CATEGORY: Record<GameChangerCategory, readonly string[]> = {
  disruption: [
    "Aura Shards",
    "Braids, Cabal Minion",
    "Cyclonic Rift",
    "Drannith Magistrate",
    "Farewell",
    "Fierce Guardianship",
    "Force of Will",
    "Glacial Chasm",
    "Grand Arbiter Augustin IV",
    "Humility",
    "Narset, Parter of Veils",
    "Notion Thief",
    "Opposition Agent",
    "Orcish Bowmasters",
    "Teferi's Protection",
    "Tergrid, God of Fright",
    "The Tabernacle at Pendrell Vale",
  ],
  tutors: [
    "Crop Rotation",
    "Demonic Consultation",
    "Demonic Tutor",
    "Enlightened Tutor",
    "Entomb",
    "Gamble",
    "Gifts Ungiven",
    "Imperial Seal",
    "Intuition",
    "Mystical Tutor",
    "Natural Order",
    "Survival of the Fittest",
    "Tainted Pact",
    "Vampiric Tutor",
    "Worldly Tutor",
  ],
  "resource-advantage": [
    "Bolas's Citadel",
    "Field of the Dead",
    "Griselbrand",
    "Jeska's Will",
    "Mana Drain",
    "Necropotence",
    "Rhystic Study",
    "Seedborn Muse",
    "Smothering Tithe",
    "Sylvan Primordial",
    "The One Ring",
  ],
  "permanent-fast-mana": [
    "Ancient Tomb",
    "Chrome Mox",
    "Gaea's Cradle",
    "Gemstone Caverns",
    "Grim Monolith",
    "Lion's Eye Diamond",
    "Mana Vault",
    "Mishra's Workshop",
    "Mox Amber",
    "Mox Diamond",
    "Mox Opal",
    "Serra's Sanctum",
  ],
  "combo-pieces": [
    "Ad Nauseam",
    "Displacer Kitten",
    "Thassa's Oracle",
    "Underworld Breach",
  ],
};

function primaryName(rawName: string) {
  return rawName.split(/\s+\/\/\s+/)[0]?.trim() ?? rawName.trim();
}

function normalizeName(rawName: string) {
  return primaryName(rawName).toLocaleLowerCase("en");
}

const GAME_CHANGER_CATEGORY_BY_NAME = new Map<string, GameChangerCategory>();
for (const [category, names] of Object.entries(GAME_CHANGERS_BY_CATEGORY) as [
  GameChangerCategory,
  readonly string[],
][]) {
  for (const name of names) {
    GAME_CHANGER_CATEGORY_BY_NAME.set(normalizeName(name), category);
  }
}

/** Kept under the existing export name for compatibility with the rest of the app. */
export const OFFICIAL_GAME_CHANGERS_2026 = new Set(
  GAME_CHANGER_CATEGORY_BY_NAME.keys(),
);

export function getOfficialGameChangerCategory(
  rawName: string,
): GameChangerCategory | null {
  return GAME_CHANGER_CATEGORY_BY_NAME.get(normalizeName(rawName)) ?? null;
}

export function isPermanentFastManaGameChanger(rawName: string) {
  return getOfficialGameChangerCategory(rawName) === "permanent-fast-mana";
}

export function detectOfficialGameChangers(cardNames: string[]) {
  const detected = new Map<string, string>();

  for (const rawName of cardNames) {
    const name = primaryName(rawName);
    const normalized = normalizeName(name);

    if (OFFICIAL_GAME_CHANGERS_2026.has(normalized)) {
      detected.set(normalized, name);
    }
  }

  return Array.from(detected.values());
}

export function detectPermanentFastManaGameChangers(cardNames: string[]) {
  return detectOfficialGameChangers(cardNames).filter(isPermanentFastManaGameChanger);
}
