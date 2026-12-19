import type { CardProject } from "@/types/project";

export const projects: CardProject[] = [
  {
    id: "mtg",
    name: "Magic: The Gathering",
    eyebrow: "Deck library",
    description:
      "Commander decks, upgrades, play lines, statistics and collection notes in one place.",
    href: "/mtg",
    status: "Commander",
    meta: ["Decks", "Stats", "Collection"],
    theme: "mtg",
    accent: {
      primary: "#c98b3c",
      secondary: "#7c3aed",
      glow: "201 139 60",
    },
  },
  {
    id: "fracture",
    name: "Fracture",
    eyebrow: "Original TCG",
    description:
      "L’espace dédié à Fracture. Son contenu sera construit progressivement.",
    href: "/fracture",
    status: "En développement",
    meta: ["Univers", "Cartes", "Règles"],
    theme: "fracture",
    accent: {
      primary: "#83a7ff",
      secondary: "#b264ff",
      glow: "117 150 255",
    },
  },
];
