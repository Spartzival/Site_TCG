import type { DeckCardEntry, DeckProject, MtgCard } from "@/types/mtg";
import type {
  LocalGameState,
  PlayCard,
  PlayZone,
  PublicPlayerState,
  TurnStep,
} from "@/types/play";

export const TURN_SEQUENCE: TurnStep[] = [
  "untap",
  "upkeep",
  "draw",
  "precombat-main",
  "begin-combat",
  "declare-attackers",
  "declare-blockers",
  "combat-damage",
  "end-combat",
  "postcombat-main",
  "end-step",
  "cleanup",
];

export const TURN_STEP_LABELS: Record<TurnStep, { short: string; label: string; group: string }> = {
  untap: { short: "Dégagement", label: "Étape de dégagement", group: "Début" },
  upkeep: { short: "Entretien", label: "Étape d’entretien", group: "Début" },
  draw: { short: "Pioche", label: "Étape de pioche", group: "Début" },
  "precombat-main": { short: "Main 1", label: "Première phase principale", group: "Principale" },
  "begin-combat": { short: "Début combat", label: "Début du combat", group: "Combat" },
  "declare-attackers": { short: "Attaquants", label: "Déclaration des attaquants", group: "Combat" },
  "declare-blockers": { short: "Bloqueurs", label: "Déclaration des bloqueurs", group: "Combat" },
  "combat-damage": { short: "Dégâts", label: "Dégâts de combat", group: "Combat" },
  "end-combat": { short: "Fin combat", label: "Fin du combat", group: "Combat" },
  "postcombat-main": { short: "Main 2", label: "Deuxième phase principale", group: "Principale" },
  "end-step": { short: "Fin", label: "Étape de fin", group: "Fin" },
  cleanup: { short: "Nettoyage", label: "Étape de nettoyage", group: "Fin" },
};

export type RuleCheck = {
  allowed: boolean;
  reason?: string;
};

type TimingContext = {
  isActivePlayer?: boolean;
};

function makeInstanceId(prefix: string, index: number) {
  return `${prefix}:${index}:${Math.random().toString(36).slice(2, 9)}`;
}

function expandEntries(entries: DeckCardEntry[]): PlayCard[] {
  const cards: PlayCard[] = [];

  entries.forEach((entry, entryIndex) => {
    for (let copyIndex = 0; copyIndex < entry.quantity; copyIndex += 1) {
      cards.push({
        instanceId: makeInstanceId(`${entry.card.id}:${entryIndex}`, copyIndex),
        card: entry.card,
        section: entry.section,
        tapped: false,
        attacking: false,
        attackTargetId: undefined,
      });
    }
  });

  return cards;
}

function primaryTypeLine(card: MtgCard) {
  return card.faces?.[0]?.typeLine ?? card.typeLine ?? "";
}

function allOracleText(card: MtgCard) {
  return [
    card.oracleText,
    ...(card.faces?.map((face) => face.oracleText) ?? []),
  ]
    .filter(Boolean)
    .join("\n");
}

function hasKeyword(card: MtgCard, keyword: string) {
  return Boolean(card.keywords?.some((item) => item.toLowerCase() === keyword.toLowerCase()));
}

export function isLandCard(card: MtgCard) {
  return /\bLand\b/i.test(primaryTypeLine(card));
}

export function isCreatureCard(card: MtgCard) {
  return /\bCreature\b/i.test(primaryTypeLine(card));
}

export function isInstantOrSorcery(card: MtgCard) {
  return /\b(Instant|Sorcery)\b/i.test(primaryTypeLine(card));
}

export function isPermanentCard(card: MtgCard) {
  return !isInstantOrSorcery(card) && !isLandCard(card)
    ? /\b(Creature|Artifact|Enchantment|Planeswalker|Battle)\b/i.test(primaryTypeLine(card))
    : isLandCard(card);
}

export function hasFlash(card: MtgCard) {
  return hasKeyword(card, "Flash") || /(^|\n)Flash(\.|\n|$)/i.test(allOracleText(card));
}

export function hasHaste(card: MtgCard) {
  return hasKeyword(card, "Haste") || /\bhaste\b/i.test(allOracleText(card));
}

export function hasVigilance(card: MtgCard) {
  return hasKeyword(card, "Vigilance") || /\bvigilance\b/i.test(allOracleText(card));
}

export function isMainPhase(step: TurnStep) {
  return step === "precombat-main" || step === "postcombat-main";
}

export function canPlayLand(
  state: LocalGameState,
  card: MtgCard,
  context: TimingContext = {},
): RuleCheck {
  if (!state.started) return { allowed: false, reason: "Commence la partie avant de jouer un terrain." };
  if (!isLandCard(card)) return { allowed: false, reason: "Cette carte n’est pas un terrain." };
  if (context.isActivePlayer === false) {
    return { allowed: false, reason: "Tu ne peux jouer un terrain que pendant ton propre tour." };
  }
  if (!isMainPhase(state.phase)) {
    return { allowed: false, reason: "Un terrain ne peut être joué que pendant une de tes phases principales." };
  }
  if (state.stack.length > 0) {
    return { allowed: false, reason: "Tu ne peux pas jouer de terrain tant que la pile n’est pas vide." };
  }
  if (state.landPlaysThisTurn >= state.landPlayLimit) {
    return {
      allowed: false,
      reason: `Tu as déjà utilisé ${state.landPlaysThisTurn}/${state.landPlayLimit} terrain(s) autorisé(s) ce tour.`,
    };
  }
  return { allowed: true };
}

export function canCastSpell(
  state: LocalGameState,
  card: MtgCard,
  context: TimingContext = {},
): RuleCheck {
  if (!state.started) return { allowed: false, reason: "Commence la partie avant de lancer un sort." };
  if (isLandCard(card)) return { allowed: false, reason: "Un terrain n’est pas un sort et ne va pas sur la pile." };
  if (state.phase === "untap") {
    return { allowed: false, reason: "Les joueurs ne reçoivent normalement pas la priorité pendant l’étape de dégagement." };
  }
  if (state.phase === "cleanup") {
    return { allowed: false, reason: "La priorité n’est normalement pas donnée pendant le nettoyage, sauf cas particulier." };
  }

  const instantSpeed = /\bInstant\b/i.test(primaryTypeLine(card)) || hasFlash(card);
  if (instantSpeed) return { allowed: true };

  if (context.isActivePlayer === false) {
    return { allowed: false, reason: "Ce sort n’a pas Flash : tu ne peux le lancer qu’à vitesse rituel pendant ton tour." };
  }
  if (!isMainPhase(state.phase)) {
    return { allowed: false, reason: "Ce sort se lance à vitesse rituel : uniquement pendant une de tes phases principales." };
  }
  if (state.stack.length > 0) {
    return { allowed: false, reason: "Un sort à vitesse rituel nécessite une pile vide." };
  }

  return { allowed: true };
}

export function canDeclareAttacker(state: LocalGameState, card: PlayCard): RuleCheck {
  if (!state.started) return { allowed: false, reason: "Commence la partie avant d’attaquer." };
  if (state.phase !== "declare-attackers") {
    return { allowed: false, reason: "Les attaquants se déclarent uniquement pendant l’étape de déclaration des attaquants." };
  }
  if (!isCreatureCard(card.card)) return { allowed: false, reason: "Seules les créatures peuvent attaquer." };
  if (card.tapped) return { allowed: false, reason: "Une créature engagée ne peut pas être déclarée attaquante." };
  if (
    card.enteredBattlefieldTurn !== undefined &&
    card.enteredBattlefieldTurn >= state.turn &&
    !hasHaste(card.card)
  ) {
    return { allowed: false, reason: "Cette créature a le mal d’invocation et n’a pas la célérité." };
  }
  return { allowed: true };
}

export function checkZoneMove(
  state: LocalGameState,
  card: PlayCard,
  from: PlayZone,
  to: PlayZone,
  context: TimingContext = {},
): RuleCheck {
  if (from === to) return { allowed: false, reason: "La carte est déjà dans cette zone." };

  if (from === "hand" && to === "battlefield") {
    if (isLandCard(card.card)) return canPlayLand(state, card.card, context);
    return { allowed: false, reason: "Un sort doit d’abord être lancé sur la pile avant de pouvoir se résoudre." };
  }

  if ((from === "hand" || from === "command" || from === "graveyard" || from === "exile") && to === "stack") {
    return canCastSpell(state, card.card, context);
  }

  if (from === "command" && to === "battlefield") {
    return { allowed: false, reason: "Lance le commandant sur la pile avant de le résoudre." };
  }

  if (to === "stack" && isLandCard(card.card)) {
    return { allowed: false, reason: "Un terrain n’utilise pas la pile." };
  }

  if (from === "stack" && to === "battlefield") {
    return { allowed: false, reason: "Utilise « Résoudre » sur le sort au sommet de la pile." };
  }

  return { allowed: true };
}

export function canAdvanceStep(state: LocalGameState): RuleCheck {
  if (!state.started) return { allowed: false, reason: "Commence la partie avant d’avancer dans le tour." };
  if (state.stack.length > 0) {
    return { allowed: false, reason: "La pile doit être vide avant de passer à l’étape suivante." };
  }
  return { allowed: true };
}

export function shuffleCards<T>(cards: T[]): T[] {
  const next = [...cards];

  for (let index = next.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [next[index], next[randomIndex]] = [next[randomIndex], next[index]];
  }

  return next;
}

export function createInitialGameState(
  deck: DeckProject,
  playerId: string,
  playerLabel: string,
): LocalGameState {
  const libraryEntries = deck.cards.filter((entry) => entry.section === "mainboard");
  const commandEntries = deck.format === "Commander" ? deck.commanders : [];

  return {
    playerId,
    playerLabel,
    deckId: deck.id,
    deckName: deck.name,
    format: deck.format,
    life: deck.format === "Commander" ? 40 : 20,
    commanderDamage: {},
    library: shuffleCards(expandEntries(libraryEntries)),
    hand: [],
    stack: [],
    battlefield: [],
    graveyard: [],
    exile: [],
    command: expandEntries(commandEntries),
    turn: 0,
    phase: "untap",
    landPlaysThisTurn: 0,
    landPlayLimit: 1,
    started: false,
    updatedAt: Date.now(),
  };
}

export function drawCards(state: LocalGameState, quantity = 1): LocalGameState {
  if (quantity <= 0 || state.library.length === 0) return state;

  const count = Math.min(quantity, state.library.length);
  const drawn = state.library.slice(0, count);

  return {
    ...state,
    library: state.library.slice(count),
    hand: [...state.hand, ...drawn],
    updatedAt: Date.now(),
  };
}

export function startGame(state: LocalGameState): LocalGameState {
  const allZones = [
    ...state.library,
    ...state.hand,
    ...state.stack,
    ...state.battlefield,
    ...state.graveyard,
    ...state.exile,
    ...state.command,
  ];

  const allMainDeckCards = allZones
    .filter((card) => card.section !== "commander")
    .map((card) => ({ ...card, tapped: false, attacking: false, attackTargetId: undefined, enteredBattlefieldTurn: undefined }));

  const commanderCards = allZones
    .filter((card) => card.section === "commander")
    .map((card) => ({ ...card, tapped: false, attacking: false, attackTargetId: undefined, enteredBattlefieldTurn: undefined }));

  const shuffled: LocalGameState = {
    ...state,
    library: shuffleCards(allMainDeckCards),
    hand: [],
    stack: [],
    battlefield: [],
    graveyard: [],
    exile: [],
    command: commanderCards,
    life: state.format === "Commander" ? 40 : 20,
    commanderDamage: {},
    turn: 1,
    phase: "untap",
    landPlaysThisTurn: 0,
    landPlayLimit: 1,
    started: true,
    updatedAt: Date.now(),
  };

  return drawCards(shuffled, 7);
}

function zoneCards(state: LocalGameState, zone: PlayZone): PlayCard[] {
  return state[zone] as PlayCard[];
}

export function moveCard(
  state: LocalGameState,
  instanceId: string,
  from: PlayZone,
  to: PlayZone,
): LocalGameState {
  if (from === to) return state;

  const fromCards = zoneCards(state, from);
  const card = fromCards.find((item) => item.instanceId === instanceId);
  if (!card) return state;

  const cleanedCard: PlayCard = {
    ...card,
    tapped: to === "battlefield" ? card.tapped : false,
    attacking: to === "battlefield" ? card.attacking : false,
    attackTargetId: to === "battlefield" ? card.attackTargetId : undefined,
    enteredBattlefieldTurn:
      to === "battlefield" ? state.turn : card.enteredBattlefieldTurn,
  };

  const destination = zoneCards(state, to);
  const nextDestination = to === "library" ? [cleanedCard, ...destination] : [...destination, cleanedCard];

  return {
    ...state,
    [from]: fromCards.filter((item) => item.instanceId !== instanceId),
    [to]: nextDestination,
    updatedAt: Date.now(),
  } as LocalGameState;
}

export function playLand(
  state: LocalGameState,
  instanceId: string,
  from: PlayZone = "hand",
): LocalGameState {
  const card = zoneCards(state, from).find((item) => item.instanceId === instanceId);
  if (!card) return state;

  const moved = moveCard(state, instanceId, from, "battlefield");
  return {
    ...moved,
    landPlaysThisTurn: state.landPlaysThisTurn + 1,
    updatedAt: Date.now(),
  };
}

export function castSpell(
  state: LocalGameState,
  instanceId: string,
  from: PlayZone,
): LocalGameState {
  return moveCard(state, instanceId, from, "stack");
}

export function resolveStackCard(state: LocalGameState, instanceId: string): LocalGameState {
  const top = state.stack[state.stack.length - 1];
  if (!top || top.instanceId !== instanceId) return state;

  return moveCard(
    state,
    instanceId,
    "stack",
    isInstantOrSorcery(top.card) ? "graveyard" : "battlefield",
  );
}

export function toggleTapped(state: LocalGameState, instanceId: string): LocalGameState {
  return {
    ...state,
    battlefield: state.battlefield.map((card) =>
      card.instanceId === instanceId ? { ...card, tapped: !card.tapped } : card,
    ),
    updatedAt: Date.now(),
  };
}

export function toggleAttacking(state: LocalGameState, instanceId: string, targetPlayerId?: string): LocalGameState {
  return {
    ...state,
    battlefield: state.battlefield.map((card) => {
      if (card.instanceId !== instanceId) return card;
      const attacking = !card.attacking;
      return {
        ...card,
        attacking,
        attackTargetId: attacking ? targetPlayerId : undefined,
        tapped: attacking && !hasVigilance(card.card) ? true : card.tapped,
      };
    }),
    updatedAt: Date.now(),
  };
}

export function untapAll(state: LocalGameState): LocalGameState {
  return {
    ...state,
    battlefield: state.battlefield.map((card) => ({ ...card, tapped: false, attacking: false, attackTargetId: undefined })),
    updatedAt: Date.now(),
  };
}

export function adjustLandPlayLimit(state: LocalGameState, delta: number): LocalGameState {
  return {
    ...state,
    landPlayLimit: Math.max(1, state.landPlayLimit + delta),
    updatedAt: Date.now(),
  };
}

function normalizeStepSideEffects(state: LocalGameState, nextStep: TurnStep): LocalGameState {
  let next = state;

  if (nextStep === "untap") {
    next = {
      ...next,
      battlefield: next.battlefield.map((card) => ({ ...card, tapped: false, attacking: false, attackTargetId: undefined })),
      landPlaysThisTurn: 0,
      landPlayLimit: 1,
    };
  }

  if (nextStep === "draw" && next.started && next.library.length > 0) {
    next = drawCards(next, 1);
  }

  if (nextStep === "postcombat-main" || nextStep === "end-step" || nextStep === "cleanup") {
    next = {
      ...next,
      battlefield: next.battlefield.map((card) => ({ ...card, attacking: false, attackTargetId: undefined })),
    };
  }

  return next;
}

export function setTurnStep(state: LocalGameState, step: TurnStep): LocalGameState {
  const next = normalizeStepSideEffects(state, step);
  return { ...next, phase: step, updatedAt: Date.now() };
}

export function advanceTurnStep(state: LocalGameState): LocalGameState {
  const currentIndex = TURN_SEQUENCE.indexOf(state.phase);
  const isLast = currentIndex < 0 || currentIndex === TURN_SEQUENCE.length - 1;

  if (isLast) {
    const nextTurn = Math.max(1, state.turn + 1);
    const next = normalizeStepSideEffects({ ...state, turn: nextTurn }, "untap");
    return { ...next, phase: "untap", updatedAt: Date.now() };
  }

  return setTurnStep(state, TURN_SEQUENCE[currentIndex + 1]);
}

export function toPublicPlayerState(state: LocalGameState): PublicPlayerState {
  return {
    playerId: state.playerId,
    playerLabel: state.playerLabel,
    deckName: state.deckName,
    format: state.format,
    life: state.life,
    handCount: state.hand.length,
    libraryCount: state.library.length,
    stack: state.stack,
    battlefield: state.battlefield,
    graveyard: state.graveyard,
    exile: state.exile,
    command: state.command,
    turn: state.turn,
    phase: state.phase,
    landPlaysThisTurn: state.landPlaysThisTurn,
    landPlayLimit: state.landPlayLimit,
    started: state.started,
    updatedAt: state.updatedAt,
  };
}
