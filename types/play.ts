import type { DeckFormat, DeckSection, MtgCard } from "@/types/mtg";

export type PlayZone =
  | "library"
  | "hand"
  | "stack"
  | "battlefield"
  | "graveyard"
  | "exile"
  | "command";

export type TurnStep =
  | "untap"
  | "upkeep"
  | "draw"
  | "precombat-main"
  | "begin-combat"
  | "declare-attackers"
  | "declare-blockers"
  | "combat-damage"
  | "end-combat"
  | "postcombat-main"
  | "end-step"
  | "cleanup";

export type PlayCard = {
  instanceId: string;
  card: MtgCard;
  section: DeckSection;
  tapped: boolean;
  attacking: boolean;
  /** En multijoueur, joueur défendu par cette créature lorsqu’elle attaque. */
  attackTargetId?: string;
  /** Tour global pendant lequel ce permanent est arrivé sur le champ de bataille. */
  enteredBattlefieldTurn?: number;
};

export type LocalGameState = {
  playerId: string;
  playerLabel: string;
  deckId: string;
  deckName: string;
  format: DeckFormat;
  life: number;
  commanderDamage: Record<string, number>;
  library: PlayCard[];
  hand: PlayCard[];
  stack: PlayCard[];
  battlefield: PlayCard[];
  graveyard: PlayCard[];
  exile: PlayCard[];
  command: PlayCard[];
  turn: number;
  phase: TurnStep;
  landPlaysThisTurn: number;
  /** 1 par défaut. Peut être augmenté manuellement pour Exploration/Azusa/etc. */
  landPlayLimit: number;
  started: boolean;
  updatedAt: number;
};

export type PublicPlayerState = {
  playerId: string;
  playerLabel: string;
  deckName: string;
  format: DeckFormat;
  life: number;
  handCount: number;
  libraryCount: number;
  stack: PlayCard[];
  battlefield: PlayCard[];
  graveyard: PlayCard[];
  exile: PlayCard[];
  command: PlayCard[];
  turn: number;
  phase: TurnStep;
  landPlaysThisTurn: number;
  landPlayLimit: number;
  started: boolean;
  updatedAt: number;
};

export type RoomTurnControl = {
  activePlayerId: string;
  phase: TurnStep;
  turn: number;
  updatedAt: number;
};
