"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { DragEvent } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";

import { loadDeckProjects } from "@/lib/mtg/deck-storage";
import {
  TURN_SEQUENCE,
  TURN_STEP_LABELS,
  adjustLandPlayLimit,
  advanceTurnStep,
  canAdvanceStep,
  canDeclareAttacker,
  castSpell,
  checkZoneMove,
  createInitialGameState,
  drawCards,
  isCreatureCard,
  isLandCard,
  moveCard,
  playLand,
  resolveStackCard,
  shuffleCards,
  startGame,
  toPublicPlayerState,
  toggleAttacking,
  toggleTapped,
  untapAll,
} from "@/lib/mtg/play-engine";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { DeckProject } from "@/types/mtg";
import type {
  LocalGameState,
  PlayCard,
  PlayZone,
  PublicPlayerState,
  TurnStep,
} from "@/types/play";

type Screen = "lobby" | "table";
type RoomMode = "local" | "online";
type DragPayload = { instanceId: string; from: PlayZone };
type InspectableZone = "graveyard" | "exile" | "command";
type ActionMenuTarget = { card: PlayCard; from: PlayZone };
type CardPreviewTarget = { card: PlayCard; ownerLabel?: string };

const STEP_HELP: Record<TurnStep, string> = {
  untap: "Tes permanents sont dégagés automatiquement lorsque tu arrives sur cette étape.",
  upkeep: "Résous les capacités qui se déclenchent au début de l’entretien.",
  draw: "La carte du tour est piochée automatiquement en entrant dans cette étape.",
  "precombat-main": "Joue un terrain et lance tes sorts à vitesse rituel avant le combat.",
  "begin-combat": "Dernière fenêtre avant la déclaration des attaquants.",
  "declare-attackers": "Déclare tes attaquants. Les créatures sans vigilance sont engagées automatiquement.",
  "declare-blockers": "Le joueur défenseur déclare ses bloqueurs.",
  "combat-damage": "Résous les dégâts de combat.",
  "end-combat": "Dernière fenêtre d’action de la phase de combat.",
  "postcombat-main": "Deuxième phase principale.",
  "end-step": "Résous les capacités de début d’étape de fin.",
  cleanup: "Nettoyage de fin de tour. L’étape suivante ouvre automatiquement un nouveau tour.",
};

function createRoomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let index = 0; index < 6; index += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

function normalizeRoomCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

function cardImage(card: PlayCard) {
  return card.card.imageUri ?? card.card.faces?.find((face) => face.imageUri)?.imageUri;
}

function zoneLabel(zone: PlayZone) {
  switch (zone) {
    case "library":
      return "Bibliothèque";
    case "hand":
      return "Main";
    case "stack":
      return "Pile";
    case "battlefield":
      return "Champ de bataille";
    case "graveyard":
      return "Cimetière";
    case "exile":
      return "Exil";
    case "command":
      return "Commandement";
  }
}

function PlayCardTile({
  item,
  compact = false,
  hidden = false,
  onClick,
  onMore,
  onInspect,
  attackTargetLabel,
  draggable = false,
  onDragStart,
  onDragEnd,
}: {
  item?: PlayCard;
  compact?: boolean;
  hidden?: boolean;
  onClick?: () => void;
  onMore?: () => void;
  onInspect?: () => void;
  attackTargetLabel?: string;
  draggable?: boolean;
  onDragStart?: (event: DragEvent<HTMLDivElement>) => void;
  onDragEnd?: () => void;
}) {
  const image = item ? cardImage(item) : undefined;

  return (
    <div
      className={`mtg-play-card ${compact ? "is-compact" : ""} ${item?.tapped ? "is-tapped" : ""} ${item?.attacking ? "is-attacking" : ""}`}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      data-card-id={item?.instanceId}
    >
      {onClick ? (
        <button
          type="button"
          className="mtg-play-card__surface"
          onClick={onClick}
          title={item?.card.name}
          aria-pressed={item?.attacking || item?.tapped || undefined}
        >
          {hidden ? (
            <span className="mtg-play-card__back">MAGIC</span>
          ) : image ? (
            <img src={image} alt={item?.card.name ?? "Carte"} />
          ) : (
            <span>{item?.card.name ?? "Carte"}</span>
          )}
          {item?.attacking ? <span className="mtg-play-card__attacker-badge">{attackTargetLabel ? `→ ${attackTargetLabel}` : "ATTAQUE"}</span> : null}
        </button>
      ) : (
        <div
          className="mtg-play-card__surface"
          title={item?.card.name}
          aria-label={item?.card.name}
        >
          {hidden ? (
            <span className="mtg-play-card__back">MAGIC</span>
          ) : image ? (
            <img src={image} alt={item?.card.name ?? "Carte"} />
          ) : (
            <span>{item?.card.name ?? "Carte"}</span>
          )}
          {item?.attacking ? <span className="mtg-play-card__attacker-badge">{attackTargetLabel ? `→ ${attackTargetLabel}` : "ATTAQUE"}</span> : null}
        </div>
      )}
      {onInspect && !hidden ? (
        <button
          type="button"
          className="mtg-play-card__zoom"
          aria-label={`Agrandir ${item?.card.name ?? "cette carte"}`}
          title="Agrandir la carte"
          onClick={(event) => {
            event.stopPropagation();
            onInspect();
          }}
        >
          ⤢
        </button>
      ) : null}
      {onMore ? (
        <button
          type="button"
          className="mtg-play-card__more"
          aria-label={`Plus d’actions pour ${item?.card.name ?? "cette carte"}`}
          title="Plus d’actions"
          onClick={(event) => {
            event.stopPropagation();
            onMore();
          }}
        >
          ⋯
        </button>
      ) : null}
    </div>
  );
}

function Counter({
  label,
  value,
  onMinus,
  onPlus,
}: {
  label: string;
  value: number;
  onMinus: () => void;
  onPlus: () => void;
}) {
  return (
    <div className="mtg-play-counter">
      <span>{label}</span>
      <div>
        <button type="button" onClick={onMinus} aria-label={`Diminuer ${label}`}>−</button>
        <strong>{value}</strong>
        <button type="button" onClick={onPlus} aria-label={`Augmenter ${label}`}>+</button>
      </div>
    </div>
  );
}

function ZonePile({
  title,
  cards,
  hidden = false,
  active = false,
  onOpen,
  onDragOver,
  onDragLeave,
  onDrop,
}: {
  title: string;
  cards: PlayCard[];
  hidden?: boolean;
  active?: boolean;
  onOpen?: () => void;
  onDragOver?: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave?: () => void;
  onDrop?: (event: DragEvent<HTMLDivElement>) => void;
}) {
  const top = hidden ? cards[0] : cards[cards.length - 1];

  return (
    <div
      className={`mtg-play-zone-pile ${active ? "is-drop-target" : ""}`}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <span>{title}</span>
      <button type="button" className="mtg-play-zone-pile__card" onClick={onOpen} disabled={!onOpen}>
        {cards.length > 0 ? (
          <PlayCardTile item={top} compact hidden={hidden} />
        ) : (
          <div className="mtg-play-zone-pile__empty">—</div>
        )}
        <strong>{cards.length}</strong>
      </button>
      {onOpen && cards.length > 0 ? <small>{hidden ? "Cliquer pour piocher" : "Voir les cartes"}</small> : null}
    </div>
  );
}

function RemoteBoard({
  player,
  onInspect,
}: {
  player: PublicPlayerState;
  onInspect: (card: PlayCard) => void;
}) {
  const phase = player.phase ?? "untap";
  const remoteStack = player.stack ?? [];
  const visibleBattlefield = player.battlefield.slice(0, 18);
  const hiddenBattlefieldCount = Math.max(0, player.battlefield.length - visibleBattlefield.length);

  return (
    <section className="mtg-play-opponent mtg-play-opponent--focused">
      <header>
        <div>
          <span>JOUEUR FOCUS</span>
          <strong>{player.playerLabel}</strong>
          <small>{player.deckName} · {player.format}</small>
        </div>
        <div className="mtg-play-opponent__header-stats">
          <span>{TURN_STEP_LABELS[phase].short}</span>
          <strong>{player.life} PV</strong>
        </div>
      </header>

      <div className="mtg-play-opponent__board-body">
        <div className="mtg-play-opponent__battlefield">
          {visibleBattlefield.length ? (
            visibleBattlefield.map((card) => (
              <PlayCardTile
                key={card.instanceId}
                item={card}
                compact
                onInspect={() => onInspect(card)}
              />
            ))
          ) : (
            <span>Aucun permanent.</span>
          )}
          {hiddenBattlefieldCount > 0 ? (
            <span className="mtg-play-opponent__overflow">+{hiddenBattlefieldCount}</span>
          ) : null}
        </div>

        <div className="mtg-play-opponent__public-zones">
          <span>Main <strong>{player.handCount}</strong></span>
          <span>Bibliothèque <strong>{player.libraryCount}</strong></span>
          <span>Cimetière <strong>{player.graveyard.length}</strong></span>
          <span>Exil <strong>{player.exile.length}</strong></span>
          <span>Pile <strong>{remoteStack.length}</strong></span>
          {player.command.length ? <span>Commandement <strong>{player.command.length}</strong></span> : null}
        </div>
      </div>
    </section>
  );
}

export default function MtgPlay() {
  const [screen, setScreen] = useState<Screen>("lobby");
  const [decks, setDecks] = useState<DeckProject[]>([]);
  const [selectedDeckId, setSelectedDeckId] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [roomMode, setRoomMode] = useState<RoomMode>("local");
  const [status, setStatus] = useState("Prêt");
  const [message, setMessage] = useState<string | null>(null);
  const [game, setGame] = useState<LocalGameState | null>(null);
  const [remotePlayers, setRemotePlayers] = useState<Record<string, PublicPlayerState>>({});
  const [onlineIdentity, setOnlineIdentity] = useState<{ id: string; label: string } | null>(null);
  const [dragPayload, setDragPayload] = useState<DragPayload | null>(null);
  const [dragOverZone, setDragOverZone] = useState<PlayZone | null>(null);
  const [zoneViewer, setZoneViewer] = useState<InspectableZone | null>(null);
  const [ruleNotice, setRuleNotice] = useState<string | null>(null);
  const [actionMenu, setActionMenu] = useState<ActionMenuTarget | null>(null);
  const [tableMenuOpen, setTableMenuOpen] = useState(false);
  const [cardPreview, setCardPreview] = useState<CardPreviewTarget | null>(null);
  const [focusedOpponentId, setFocusedOpponentId] = useState<string | null>(null);
  const [attackTargetId, setAttackTargetId] = useState<string | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const gameRef = useRef<LocalGameState | null>(null);

  useEffect(() => {
    const readyDecks = loadDeckProjects().filter((deck) => deck.status === "active");
    setDecks(readyDecks);
    setSelectedDeckId(readyDecks[0]?.id ?? "");
  }, []);

  useEffect(() => {
    gameRef.current = game;
  }, [game]);

  useEffect(() => {
    return () => {
      if (channelRef.current && isSupabaseConfigured()) {
        const supabase = createClient();
        void supabase.removeChannel(channelRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setCardPreview(null);
      setActionMenu(null);
      setZoneViewer(null);
      setTableMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const selectedDeck = useMemo(
    () => decks.find((deck) => deck.id === selectedDeckId) ?? null,
    [decks, selectedDeckId],
  );

  const opponents = (Object.values(remotePlayers) as PublicPlayerState[]).filter(
    (player) => player.playerId !== game?.playerId,
  );


  useEffect(() => {
    const availableIds = (Object.values(remotePlayers) as PublicPlayerState[])
      .filter((player) => player.playerId !== game?.playerId)
      .map((player) => player.playerId);

    setFocusedOpponentId((current) =>
      current && availableIds.includes(current) ? current : availableIds[0] ?? null,
    );
    setAttackTargetId((current) =>
      current && availableIds.includes(current) ? current : availableIds[0] ?? null,
    );
  }, [remotePlayers, game?.playerId]);

  const broadcastState = async (state: LocalGameState) => {
    const channel = channelRef.current;
    if (!channel) return;

    await channel.send({
      type: "broadcast",
      event: "player-state",
      payload: toPublicPlayerState(state),
    });
  };

  useEffect(() => {
    if (!game || roomMode !== "online" || status !== "Connecté") return;
    const timer = window.setTimeout(() => void broadcastState(game), 80);
    return () => window.clearTimeout(timer);
  }, [game, roomMode, status]);

  const getIdentity = async () => {
    if (!isSupabaseConfigured()) {
      throw new Error("Supabase n’est pas configuré : le mode en ligne est indisponible.");
    }

    const supabase = createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      throw new Error("Connecte-toi à ton compte cloud pour utiliser le jeu en ligne.");
    }

    const label = data.user.user_metadata?.display_name || data.user.email?.split("@")[0] || "Joueur";
    return { id: data.user.id, label: String(label) };
  };

  const connectRealtime = async (code: string, identity: { id: string; label: string }) => {
    const supabase = createClient();

    if (channelRef.current) {
      await supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }

    setStatus("Connexion…");
    setRemotePlayers({});

    const channel = supabase.channel(`mtg-game:${code}`, {
      config: {
        presence: { key: identity.id },
        broadcast: { self: false },
      },
    });

    channel
      .on("broadcast", { event: "player-state" }, ({ payload }: { payload: unknown }) => {
        const next = payload as PublicPlayerState;
        if (!next?.playerId) return;
        setRemotePlayers((current) => ({ ...current, [next.playerId]: next }));
      })
      .on("broadcast", { event: "state-request" }, () => {
        const current = gameRef.current;
        if (!current) return;
        void channel.send({
          type: "broadcast",
          event: "player-state",
          payload: toPublicPlayerState(current),
        });
      })
      .on("presence", { event: "leave" }, ({ key }: { key: string }) => {
        setRemotePlayers((current) => {
          const next = { ...current };
          delete next[key];
          return next;
        });
      });

    channel.subscribe(async (subscriptionStatus: string) => {
      if (subscriptionStatus === "SUBSCRIBED") {
        channelRef.current = channel;
        setStatus("Connecté");
        await channel.track({
          playerId: identity.id,
          playerLabel: identity.label,
          joinedAt: new Date().toISOString(),
        });
        await channel.send({ type: "broadcast", event: "state-request", payload: {} });
        const current = gameRef.current;
        if (current) await broadcastState(current);
      }

      if (subscriptionStatus === "CHANNEL_ERROR" || subscriptionStatus === "TIMED_OUT") {
        setStatus("Erreur réseau");
        setMessage("Impossible de rejoindre le canal Realtime Supabase.");
      }
    });
  };

  const openLocalTable = () => {
    if (!selectedDeck) {
      setMessage("Sélectionne d’abord un deck prêt.");
      return;
    }

    const identity = { id: "local-player", label: "Joueur local" };
    setOnlineIdentity(identity);
    setRoomMode("local");
    setRoomCode(null);
    setRemotePlayers({});
    setGame(createInitialGameState(selectedDeck, identity.id, identity.label));
    setStatus("Local");
    setMessage(null);
    setScreen("table");
  };

  const openOnlineTable = async (code: string) => {
    if (!selectedDeck) {
      setMessage("Sélectionne d’abord un deck prêt.");
      return;
    }

    try {
      const identity = await getIdentity();
      const initial = createInitialGameState(selectedDeck, identity.id, identity.label);
      gameRef.current = initial;
      setOnlineIdentity(identity);
      setRoomMode("online");
      setRoomCode(code);
      setGame(initial);
      setMessage(null);
      setScreen("table");
      await connectRealtime(code, identity);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Connexion en ligne impossible.");
    }
  };

  const createOnlineRoom = () => void openOnlineTable(createRoomCode());
  const joinOnlineRoom = () => {
    const code = normalizeRoomCode(joinCode);
    if (code.length !== 6) {
      setMessage("Le code de salle doit contenir 6 caractères.");
      return;
    }
    void openOnlineTable(code);
  };

  const updateGame = (updater: (current: LocalGameState) => LocalGameState) => {
    setGame((current) => {
      if (!current) return current;
      const next = updater(current);
      gameRef.current = next;
      return next;
    });
  };

  const showRuleNotice = (text: string) => {
    setRuleNotice(text);
    window.setTimeout(() => {
      setRuleNotice((current) => (current === text ? null : current));
    }, 3600);
  };

  const leaveTable = async () => {
    if (channelRef.current && isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
    setRemotePlayers({});
    setGame(null);
    setRoomCode(null);
    setStatus("Prêt");
    setDragPayload(null);
    setDragOverZone(null);
    setZoneViewer(null);
    setRuleNotice(null);
    setActionMenu(null);
    setTableMenuOpen(false);
    setCardPreview(null);
    setFocusedOpponentId(null);
    setAttackTargetId(null);
    setScreen("lobby");
  };

  const startDragging = (event: DragEvent<HTMLDivElement>, item: PlayCard, from: PlayZone) => {
    const payload: DragPayload = { instanceId: item.instanceId, from };
    setDragPayload(payload);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("application/x-mtg-card", JSON.stringify(payload));
    event.dataTransfer.setData("text/plain", item.card.name);
  };

  const performZoneMove = (instanceId: string, from: PlayZone, to: PlayZone) => {
    const current = gameRef.current;
    if (!current) return;

    const sourceCard = (current[from] as PlayCard[]).find((card) => card.instanceId === instanceId);
    if (!sourceCard) return;

    const remoteStack = (Object.values(remotePlayers) as PublicPlayerState[]).flatMap((player) => player.stack ?? []);
    const rulesState = remoteStack.length > 0
      ? { ...current, stack: [...current.stack, ...remoteStack] }
      : current;
    const check = checkZoneMove(rulesState, sourceCard, from, to, { isActivePlayer: true });
    if (!check.allowed) {
      showRuleNotice(check.reason ?? "Cette action n’est pas autorisée maintenant.");
      return;
    }

    setRuleNotice(null);
    updateGame((state) => {
      if (to === "stack") return castSpell(state, instanceId, from);
      if (from === "hand" && to === "battlefield" && isLandCard(sourceCard.card)) {
        return playLand(state, instanceId, from);
      }
      return moveCard(state, instanceId, from, to);
    });
  };

  const attemptResolveStack = (instanceId: string) => {
    const current = gameRef.current;
    if (!current) return;
    const top = current.stack[current.stack.length - 1];
    if (!top || top.instanceId !== instanceId) {
      showRuleNotice("La pile se résout du sommet vers le bas : seule la dernière carte ajoutée peut se résoudre.");
      return;
    }
    setRuleNotice(null);
    updateGame((state) => resolveStackCard(state, instanceId));
  };

  const attemptAttackToggle = (card: PlayCard) => {
    const current = gameRef.current;
    if (!current) return;

    if (card.attacking) {
      updateGame((state) => toggleAttacking(state, card.instanceId));
      return;
    }

    const targetPlayerId = opponents.length === 1 ? opponents[0].playerId : attackTargetId ?? undefined;
    if (roomMode === "online" && opponents.length > 1 && !targetPlayerId) {
      showRuleNotice("Choisis d’abord le joueur attaqué dans la barre des adversaires.");
      return;
    }

    const check = canDeclareAttacker(current, card);
    if (!check.allowed) {
      showRuleNotice(check.reason ?? "Cette créature ne peut pas attaquer maintenant.");
      return;
    }

    setRuleNotice(null);
    updateGame((state) => toggleAttacking(state, card.instanceId, targetPlayerId));
  };

  const attemptAdvanceStep = () => {
    const current = gameRef.current;
    if (!current) return;
    const remoteStack = (Object.values(remotePlayers) as PublicPlayerState[]).flatMap((player) => player.stack ?? []);
    const rulesState = remoteStack.length > 0
      ? { ...current, stack: [...current.stack, ...remoteStack] }
      : current;
    const check = canAdvanceStep(rulesState);
    if (!check.allowed) {
      showRuleNotice(check.reason ?? "Impossible de passer à l’étape suivante.");
      return;
    }
    setRuleNotice(null);
    updateGame(advanceTurnStep);
  };

  const dropToZone = (event: DragEvent<HTMLElement>, to: PlayZone) => {
    event.preventDefault();
    let payload = dragPayload;

    if (!payload) {
      try {
        payload = JSON.parse(event.dataTransfer.getData("application/x-mtg-card")) as DragPayload;
      } catch {
        payload = null;
      }
    }

    setDragOverZone(null);
    if (!payload) return;
    performZoneMove(payload.instanceId, payload.from, to);
    setDragPayload(null);
  };

  const dragZoneProps = (zone: PlayZone) => ({
    onDragOver: (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      setDragOverZone(zone);
    },
    onDragLeave: () => setDragOverZone((current) => (current === zone ? null : current)),
    onDrop: (event: DragEvent<HTMLElement>) => dropToZone(event, zone),
  });

  const draggableProps = (item: PlayCard, from: PlayZone) => ({
    draggable: true,
    onDragStart: (event: DragEvent<HTMLDivElement>) => startDragging(event, item, from),
    onDragEnd: () => {
      setDragPayload(null);
      setDragOverZone(null);
    },
  });

  const openActionMenu = (card: PlayCard, from: PlayZone) => {
    setActionMenu({ card, from });
  };

  const usePrimaryCardAction = (card: PlayCard, from: PlayZone) => {
    if (from === "hand") {
      performZoneMove(card.instanceId, from, isLandCard(card.card) ? "battlefield" : "stack");
      return;
    }

    if (from === "command") {
      performZoneMove(card.instanceId, from, "stack");
      return;
    }

    if (from === "stack") {
      attemptResolveStack(card.instanceId);
      return;
    }

    if (from === "battlefield") {
      if (gameRef.current?.phase === "declare-attackers" && isCreatureCard(card.card)) {
        attemptAttackToggle(card);
        return;
      }
      updateGame((current) => toggleTapped(current, card.instanceId));
    }
  };

  const inspectCard = (card: PlayCard, ownerLabel?: string) => {
    setCardPreview({ card, ownerLabel });
  };

  const opponentLabel = (playerId?: string) =>
    opponents.find((player) => player.playerId === playerId)?.playerLabel;


  if (screen === "table" && game) {
    const currentStep = TURN_STEP_LABELS[game.phase];
    const currentStepIndex = Math.max(0, TURN_SEQUENCE.indexOf(game.phase));
    const viewedCards = zoneViewer ? game[zoneViewer] : [];
    const focusedOpponent = opponents.find((player) => player.playerId === focusedOpponentId) ?? opponents[0] ?? null;
    const attackTarget = opponents.find((player) => player.playerId === attackTargetId) ?? null;

    return (
      <main className="mtg-play-table-page">
        <header className="mtg-play-table-topbar">
          <button type="button" onClick={() => void leaveTable()} className="mtg-play-back-button">← Lobby</button>
          <div>
            <span>{roomMode === "online" ? "SALLE EN LIGNE" : "TABLE LOCALE"}</span>
            <strong>{roomCode ?? "Solo"}</strong>
          </div>
          <div className={`mtg-play-network-status is-${status === "Connecté" ? "online" : "neutral"}`}>
            <span />{status}
          </div>
        </header>

        <section className="mtg-play-table">
          <div className="mtg-play-table__opponents">
            {opponents.length ? (
              <>
                <div className="mtg-play-opponent-rail" aria-label="Joueurs adverses">
                  {opponents.map((player) => {
                    const focused = player.playerId === focusedOpponent?.playerId;
                    const targeted = player.playerId === attackTargetId;
                    return (
                      <button
                        key={player.playerId}
                        type="button"
                        className={`mtg-play-opponent-seat ${focused ? "is-focused" : ""} ${targeted ? "is-attack-target" : ""}`}
                        onClick={() => {
                          setFocusedOpponentId(player.playerId);
                          if (game.phase === "declare-attackers") setAttackTargetId(player.playerId);
                        }}
                        title={game.phase === "declare-attackers" ? "Afficher et choisir comme joueur défendu" : "Afficher ce joueur"}
                      >
                        <span>{player.playerLabel.slice(0, 1).toUpperCase()}</span>
                        <strong>{player.playerLabel}</strong>
                        <small>{player.life} PV · {player.handCount} cartes</small>
                        {targeted && game.phase === "declare-attackers" ? <b>CIBLE</b> : null}
                      </button>
                    );
                  })}
                </div>
                {focusedOpponent ? (
                  <RemoteBoard
                    player={focusedOpponent}
                    onInspect={(card) => inspectCard(card, focusedOpponent.playerLabel)}
                  />
                ) : null}
              </>
            ) : (
              <div className="mtg-play-waiting-seat">
                <span>{roomMode === "online" ? "EN ATTENTE" : "MODE LOCAL"}</span>
                <strong>{roomMode === "online" ? roomCode : "Table d’entraînement"}</strong>
                <p>{roomMode === "online" ? "Les autres joueurs apparaîtront ici sans agrandir la table." : "Le plateau reste dans une seule vue, sans scroll de page."}</p>
              </div>
            )}
          </div>

          <section className="mtg-play-self">
            <header className="mtg-play-self__header">
              <div>
                <span>TON PLATEAU</span>
                <strong>{game.deckName}</strong>
                <small>{onlineIdentity?.label} · {game.format} · Tour {game.turn || "—"}</small>
              </div>

              <Counter
                label="Points de vie"
                value={game.life}
                onMinus={() => updateGame((current) => ({ ...current, life: current.life - 1, updatedAt: Date.now() }))}
                onPlus={() => updateGame((current) => ({ ...current, life: current.life + 1, updatedAt: Date.now() }))}
              />
            </header>

            <section className="mtg-play-phasebar">
              <div className="mtg-play-phasebar__current">
                <span>{currentStep.group} · TOUR {game.turn || "—"}</span>
                <strong>{currentStep.label}</strong>
                <small>{STEP_HELP[game.phase]}</small>
              </div>

              <div className="mtg-play-phasebar__progress" aria-label={`Étape ${currentStepIndex + 1} sur ${TURN_SEQUENCE.length}`}>
                <div className="mtg-play-phasebar__progress-track">
                  <span style={{ width: `${((currentStepIndex + 1) / TURN_SEQUENCE.length) * 100}%` }} />
                </div>
                <div className="mtg-play-phasebar__progress-meta">
                  <span>{currentStepIndex + 1}/{TURN_SEQUENCE.length}</span>
                  <span>{game.landPlaysThisTurn}/{game.landPlayLimit} terrain</span>
                  <span>{game.stack.length} pile</span>
                  {game.phase === "declare-attackers" && opponents.length ? <span className="is-target">Cible · {attackTarget?.playerLabel ?? "choisir"}</span> : null}
                </div>
              </div>

              <div className="mtg-play-phasebar__actions">
                <button
                  type="button"
                  className="mtg-play-table-menu-button"
                  onClick={() => setTableMenuOpen((open) => !open)}
                  aria-expanded={tableMenuOpen}
                  title="Actions de table"
                >
                  ⋯
                </button>
                <button
                  type="button"
                  className="mtg-primary-button mtg-play-pass-button"
                  onClick={() => game.started ? attemptAdvanceStep() : updateGame(startGame)}
                >
                  {game.started ? "Passer →" : "Commencer · piocher 7"}
                </button>
              </div>

              {tableMenuOpen ? (
                <div className="mtg-play-table-menu">
                  <button type="button" onClick={() => { updateGame(startGame); setTableMenuOpen(false); }}>Recommencer / mélanger</button>
                  <button type="button" onClick={() => { updateGame((current) => ({ ...current, library: shuffleCards(current.library), updatedAt: Date.now() })); setTableMenuOpen(false); }}>Mélanger la bibliothèque</button>
                  <button type="button" onClick={() => { updateGame(untapAll); setTableMenuOpen(false); }} disabled={!game.battlefield.some((card) => card.tapped)}>Dégager tous les permanents</button>
                  <button type="button" onClick={() => updateGame((current) => adjustLandPlayLimit(current, 1))}>Autoriser +1 terrain ce tour</button>
                  {game.landPlayLimit > 1 ? (
                    <button type="button" onClick={() => updateGame((current) => adjustLandPlayLimit(current, -1))}>Retirer un terrain supplémentaire</button>
                  ) : null}
                </div>
              ) : null}
            </section>

            {ruleNotice ? (
              <div className="mtg-play-rule-notice" role="status">
                <strong>Règle MTG</strong>
                <span>{ruleNotice}</span>
              </div>
            ) : null}


            <div className="mtg-play-self__zones">
              <aside className="mtg-play-side-zones">
                <ZonePile title="Bibliothèque" cards={game.library} hidden onOpen={game.started && game.library.length ? () => updateGame((current) => drawCards(current, 1)) : undefined} active={dragOverZone === "library"} {...dragZoneProps("library")} />
                <ZonePile title="Cimetière" cards={game.graveyard} onOpen={() => setZoneViewer("graveyard")} active={dragOverZone === "graveyard"} {...dragZoneProps("graveyard")} />
                <ZonePile title="Exil" cards={game.exile} onOpen={() => setZoneViewer("exile")} active={dragOverZone === "exile"} {...dragZoneProps("exile")} />
              </aside>

              <div className="mtg-play-main-zones">
                {game.command.length > 0 && (
                  <section
                    className={`mtg-play-command-zone ${dragOverZone === "command" ? "is-drop-target" : ""}`}
                    {...dragZoneProps("command")}
                  >
                    <div className="mtg-play-zone-title">
                      <span>ZONE DE COMMANDEMENT</span>
                      <small>Clique ou glisse le commandant vers la pile pour le lancer.</small>
                    </div>
                    <div>
                      {game.command.map((card) => (
                        <PlayCardTile
                          key={card.instanceId}
                          item={card}
                          compact
                          onClick={() => usePrimaryCardAction(card, "command")}
                          onInspect={() => inspectCard(card)}
                          onMore={() => openActionMenu(card, "command")}
                          {...draggableProps(card, "command")}
                        />
                      ))}
                    </div>
                  </section>
                )}

                <section
                  className={`mtg-play-stack-zone ${dragOverZone === "stack" ? "is-drop-target" : ""}`}
                  {...dragZoneProps("stack")}
                >
                  <div className="mtg-play-zone-title">
                    <span>PILE · {game.stack.length}</span>
                    <small>Les sorts se résolvent du sommet vers le bas (LIFO).</small>
                  </div>
                  <div className="mtg-play-stack-cards">
                    {game.stack.length ? (
                      [...game.stack].reverse().map((card, stackIndex) => (
                        <PlayCardTile
                          key={card.instanceId}
                          item={card}
                          compact
                          onClick={stackIndex === 0 ? () => usePrimaryCardAction(card, "stack") : undefined}
                          onInspect={() => inspectCard(card)}
                          onMore={() => openActionMenu(card, "stack")}
                          {...draggableProps(card, "stack")}
                        />
                      ))
                    ) : (
                      <span className="mtg-play-stack-empty">La pile est vide.</span>
                    )}
                  </div>
                </section>

                <section
                  className={`mtg-play-battlefield-zone ${dragOverZone === "battlefield" ? "is-drop-target" : ""}`}
                  {...dragZoneProps("battlefield")}
                >
                  <div className="mtg-play-zone-title">
                    <span>CHAMP DE BATAILLE</span>
                    <small>Clic = action logique · en combat une créature attaque, sinon elle s’engage/dégage.</small>
                  </div>
                  <div className={`mtg-play-battlefield-grid ${game.battlefield.length > 12 ? "is-dense" : ""} ${game.battlefield.length > 20 ? "is-very-dense" : ""}`}>
                    {game.battlefield.length ? (
                      game.battlefield.map((card) => (
                        <PlayCardTile
                          key={card.instanceId}
                          item={card}
                          onClick={() => usePrimaryCardAction(card, "battlefield")}
                          onInspect={() => inspectCard(card)}
                          attackTargetLabel={card.attacking ? opponentLabel(card.attackTargetId) : undefined}
                          onMore={() => openActionMenu(card, "battlefield")}
                          {...draggableProps(card, "battlefield")}
                        />
                      ))
                    ) : (
                      <div className="mtg-play-zone-placeholder">Glisse un permanent ici ou joue un terrain depuis ta main.</div>
                    )}
                  </div>
                </section>
              </div>
            </div>

            <section
              className={`mtg-play-hand-zone ${dragOverZone === "hand" ? "is-drop-target" : ""}`}
              {...dragZoneProps("hand")}
            >
              <div className="mtg-play-zone-title">
                <span>MAIN · {game.hand.length}</span>
                <small>Privée · clique pour jouer/lancer, ou glisse vers la zone voulue.</small>
              </div>
              <div className={`mtg-play-hand-scroll ${game.hand.length > 8 ? "is-crowded" : ""} ${game.hand.length > 12 ? "is-very-crowded" : ""}`}>
                {game.hand.length ? (
                  game.hand.map((card) => {
                    return (
                      <PlayCardTile
                        key={card.instanceId}
                        item={card}
                        onClick={() => usePrimaryCardAction(card, "hand")}
                        onInspect={() => inspectCard(card)}
                        onMore={() => openActionMenu(card, "hand")}
                        {...draggableProps(card, "hand")}
                      />
                    );
                  })
                ) : (
                  <div className="mtg-play-zone-placeholder">Ta main est vide.</div>
                )}
              </div>
            </section>
          </section>
        </section>

        {zoneViewer && (
          <div className="mtg-play-zone-viewer-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setZoneViewer(null)}>
            <aside className="mtg-play-zone-viewer" role="dialog" aria-modal="true">
              <header>
                <div>
                  <span>ZONE</span>
                  <strong>{zoneLabel(zoneViewer)} · {viewedCards.length}</strong>
                </div>
                <button type="button" onClick={() => setZoneViewer(null)}>×</button>
              </header>
              <p>Glisse une carte vers une zone du tapis ou ouvre son menu ⋯ pour les actions moins fréquentes.</p>
              <div className="mtg-play-zone-viewer__grid">
                {viewedCards.length ? viewedCards.map((card) => (
                  <PlayCardTile
                    key={card.instanceId}
                    item={card}
                    onInspect={() => inspectCard(card)}
                    onMore={() => openActionMenu(card, zoneViewer)}
                    {...draggableProps(card, zoneViewer)}
                  />
                )) : <span>Cette zone est vide.</span>}
              </div>
            </aside>
          </div>
        )}


        {cardPreview ? (
          <div className="mtg-play-card-preview-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setCardPreview(null)}>
            <section className="mtg-play-card-preview" role="dialog" aria-modal="true" aria-label={`Aperçu de ${cardPreview.card.card.name}`}>
              <button type="button" className="mtg-play-card-preview__close" onClick={() => setCardPreview(null)} aria-label="Fermer">×</button>
              <div className="mtg-play-card-preview__image">
                {cardImage(cardPreview.card) ? <img src={cardImage(cardPreview.card)} alt={cardPreview.card.card.name} /> : <span>Image indisponible</span>}
              </div>
              <div className="mtg-play-card-preview__details">
                {cardPreview.ownerLabel ? <span>{cardPreview.ownerLabel}</span> : <span>CARTE</span>}
                <h2>{cardPreview.card.card.name}</h2>
                <p className="mtg-play-card-preview__type">{cardPreview.card.card.typeLine}</p>
                {cardPreview.card.card.oracleText ? <p className="mtg-play-card-preview__oracle">{cardPreview.card.card.oracleText}</p> : null}
                {(cardPreview.card.card.power || cardPreview.card.card.toughness) ? <strong>{cardPreview.card.card.power ?? "?"} / {cardPreview.card.card.toughness ?? "?"}</strong> : null}
                <small>Ferme avec × ou en cliquant autour de la carte.</small>
              </div>
            </section>
          </div>
        ) : null}

        {actionMenu ? (
          <div className="mtg-play-action-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setActionMenu(null)}>
            <section className="mtg-play-action-menu" role="dialog" aria-modal="true" aria-label={`Actions pour ${actionMenu.card.card.name}`}>
              <header>
                <div>
                  <span>{zoneLabel(actionMenu.from)}</span>
                  <strong>{actionMenu.card.card.name}</strong>
                </div>
                <button type="button" onClick={() => setActionMenu(null)} aria-label="Fermer">×</button>
              </header>

              <div className="mtg-play-action-menu__buttons">
                {actionMenu.from === "hand" ? (
                  <button type="button" className="is-primary" onClick={() => { usePrimaryCardAction(actionMenu.card, "hand"); setActionMenu(null); }}>
                    {isLandCard(actionMenu.card.card) ? "Jouer le terrain" : "Lancer le sort"}
                  </button>
                ) : null}

                {actionMenu.from === "command" ? (
                  <button type="button" className="is-primary" onClick={() => { usePrimaryCardAction(actionMenu.card, "command"); setActionMenu(null); }}>Lancer depuis le commandement</button>
                ) : null}

                {actionMenu.from === "stack" ? (
                  <button type="button" className="is-primary" onClick={() => { attemptResolveStack(actionMenu.card.instanceId); setActionMenu(null); }}>Résoudre si au sommet</button>
                ) : null}

                {actionMenu.from === "battlefield" ? (
                  <>
                    <button type="button" onClick={() => { updateGame((current) => toggleTapped(current, actionMenu.card.instanceId)); setActionMenu(null); }}>
                      {actionMenu.card.tapped ? "Dégager" : "Engager"}
                    </button>
                    {(game.phase === "declare-attackers" || actionMenu.card.attacking) && isCreatureCard(actionMenu.card.card) ? (
                      <button type="button" onClick={() => { attemptAttackToggle(actionMenu.card); setActionMenu(null); }}>
                        {actionMenu.card.attacking ? "Retirer de l’attaque" : "Déclarer attaquante"}
                      </button>
                    ) : null}
                  </>
                ) : null}

                {actionMenu.from !== "hand" ? <button type="button" onClick={() => { performZoneMove(actionMenu.card.instanceId, actionMenu.from, "hand"); setActionMenu(null); }}>Mettre en main</button> : null}
                {(actionMenu.from === "graveyard" || actionMenu.from === "exile") ? <button type="button" onClick={() => { performZoneMove(actionMenu.card.instanceId, actionMenu.from, "battlefield"); setActionMenu(null); }}>Mettre sur le battlefield</button> : null}
                {actionMenu.from !== "graveyard" ? <button type="button" onClick={() => { performZoneMove(actionMenu.card.instanceId, actionMenu.from, "graveyard"); setActionMenu(null); }}>Mettre au cimetière</button> : null}
                {actionMenu.from !== "exile" ? <button type="button" onClick={() => { performZoneMove(actionMenu.card.instanceId, actionMenu.from, "exile"); setActionMenu(null); }}>Exiler</button> : null}
                {actionMenu.card.section === "commander" && actionMenu.from !== "command" ? <button type="button" onClick={() => { performZoneMove(actionMenu.card.instanceId, actionMenu.from, "command"); setActionMenu(null); }}>Renvoyer au commandement</button> : null}
              </div>
            </section>
          </div>
        ) : null}
      </main>
    );
  }

  return (
    <main className="mtg-play-lobby">
      <div className="mtg-play-lobby__background" aria-hidden="true" />

      <header className="mtg-play-lobby__header">
        <Link href="/mtg" className="mtg-play-lobby__back">← Magic</Link>
        <span>PLAY · PROTOTYPE V0.5</span>
      </header>

      <section className="mtg-play-lobby__hero">
        <div>
          <p>MAGIC · TABLE</p>
          <h1>Prépare ta <span>partie.</span></h1>
          <p>
            Choisis un deck prêt. La table conserve les règles V0.3 et passe en vue plein écran : zoom des cartes, zones compactes et navigation multi sans empiler les plateaux.
          </p>
        </div>
        <div className="mtg-play-lobby__status-card">
          <span>ÉTAT DU PROTOTYPE</span>
          <strong>Table plein écran · V0.5</strong>
          <p>Vue plein écran sans scroll global, zoom de cartes et table pensée pour 2 à 4 joueurs avec adversaire focus.</p>
        </div>
      </section>

      <section className="mtg-play-lobby__content">
        <article className="mtg-play-panel mtg-play-panel--deck">
          <div className="mtg-play-panel__index">01</div>
          <div className="mtg-play-panel__heading">
            <span>DECK</span>
            <h2>Choisir un deck prêt</h2>
            <p>Seuls les decks marqués « Prêt » sont proposés pour jouer.</p>
          </div>

          {decks.length ? (
            <div className="mtg-play-deck-list">
              {decks.map((deck) => {
                const commander = deck.commanders[0]?.card;
                const selected = selectedDeckId === deck.id;
                return (
                  <button
                    key={deck.id}
                    type="button"
                    className={`mtg-play-deck-option ${selected ? "is-selected" : ""}`}
                    onClick={() => setSelectedDeckId(deck.id)}
                  >
                    <div className="mtg-play-deck-option__art">
                      {commander?.imageUri ? <img src={commander.imageUri} alt="" /> : <span>{deck.format.slice(0, 1)}</span>}
                    </div>
                    <div>
                      <strong>{deck.name}</strong>
                      <span>{deck.format}</span>
                      <small>{deck.format === "Commander" ? commander?.name ?? "Commandant" : `${deck.cards.filter((entry) => entry.section === "mainboard").reduce((sum, entry) => sum + entry.quantity, 0)} cartes`}</small>
                    </div>
                    <span className="mtg-play-deck-option__check">{selected ? "✓" : ""}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="mtg-play-empty-decks">
              <strong>Aucun deck prêt</strong>
              <p>Termine un deck dans l’espace Construction, puis marque-le comme prêt.</p>
              <Link href="/mtg/decks">Ouvrir le deck builder →</Link>
            </div>
          )}
        </article>

        <article className="mtg-play-panel">
          <div className="mtg-play-panel__index">02</div>
          <div className="mtg-play-panel__heading">
            <span>MODE</span>
            <h2>Ouvrir une table</h2>
            <p>Le mode local fonctionne sans compte. Le mode en ligne utilise Supabase Realtime.</p>
          </div>

          <div className="mtg-play-mode-grid">
            <button type="button" className="mtg-play-mode-card" onClick={openLocalTable} disabled={!selectedDeck}>
              <span>LOCAL</span>
              <strong>Table d’entraînement</strong>
              <p>Teste les phases, la pile, les permanents, le drag & drop et les PV sur ton appareil.</p>
              <b>Ouvrir →</b>
            </button>

            <button type="button" className="mtg-play-mode-card is-online" onClick={createOnlineRoom} disabled={!selectedDeck}>
              <span>ONLINE · REALTIME</span>
              <strong>Créer une salle</strong>
              <p>Génère un code à 6 caractères et synchronise les zones publiques avec un autre utilisateur.</p>
              <b>Créer →</b>
            </button>
          </div>

          <div className="mtg-play-join">
            <div>
              <span>REJOINDRE</span>
              <strong>Tu as reçu un code ?</strong>
            </div>
            <input
              value={joinCode}
              onChange={(event) => setJoinCode(normalizeRoomCode(event.target.value))}
              placeholder="ABC123"
              maxLength={6}
              aria-label="Code de salle"
            />
            <button type="button" onClick={joinOnlineRoom} disabled={!selectedDeck || joinCode.length !== 6}>
              Rejoindre
            </button>
          </div>

          {message && <div className="mtg-play-message">{message}</div>}
        </article>
      </section>

      <section className="mtg-play-roadmap">
        <span>TABLE PLEIN ÉCRAN · V0.5</span>
        <div>
          <article><strong>01</strong><h3>Tour complet</h3><p>12 étapes : dégagement, entretien, pioche, principales, combat et fin.</p></article>
          <article><strong>02</strong><h3>Drag & drop</h3><p>Main, pile, battlefield, cimetière, exil, commandement et bibliothèque.</p></article>
          <article><strong>03</strong><h3>Pile + résolution</h3><p>Les permanents rejoignent le battlefield ; les instants/rituels vont au cimetière.</p></article>
          <article><strong>04</strong><h3>Combat</h3><p>Marque les attaquants, engage à 90° et synchronise l’état public en ligne.</p></article>
        </div>
      </section>
    </main>
  );
}
