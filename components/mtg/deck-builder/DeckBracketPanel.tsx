import {
  GAME_CHANGER_CATEGORY_LABELS,
  getOfficialGameChangerCategory,
} from "@/lib/mtg/game-changers";
import type { CommanderBracket, DeckRemoteAnalysis } from "@/types/mtg";

type Props = {
  analysis: DeckRemoteAnalysis | null;
  loading: boolean;
  unlimitedIntent: boolean;
  twoCardComboIntent: boolean;
  multipleExtraTurnIntent: boolean;
  massLandDenialIntent: boolean;
  expectedWinTurn?: number;
  onUnlimitedIntentChange: (value: boolean) => void;
  onTwoCardComboIntentChange: (value: boolean) => void;
  onMultipleExtraTurnIntentChange: (value: boolean) => void;
  onMassLandDenialIntentChange: (value: boolean) => void;
  onExpectedWinTurnChange: (value: number | undefined) => void;
  readOnly?: boolean;
};

const NAMES: Record<CommanderBracket, string> = {
  1: "Exhibition",
  2: "Battlecruiser",
  3: "Clash",
  4: "High-Power",
  5: "Unlimited",
};

const EXPECTATIONS: Record<
  CommanderBracket,
  { title: string; description: string; pace: string }
> = {
  1: {
    title: "Thème et spectacle avant tout",
    description:
      "Deck guidé par le thème, la nouveauté et le divertissement. Pas de Game Changer, pas de combo volontaire à deux cartes, pas de mass land denial et pas d’intention de prendre plusieurs tours supplémentaires.",
    pace: "≈ 9 tours de mise en place : une fin autour du tour 10 est cohérente, sauf accord différent de la table.",
  },
  2: {
    title: "Battlecruiser",
    description:
      "Plan de jeu cohérent avec une pression initiale modérée. Pas de Game Changer, pas de combo volontaire à deux cartes, pas de mass land denial et pas d’intention de prendre plusieurs tours supplémentaires.",
    pace: "≈ 8 tours de mise en place : une fin autour du tour 9 est cohérente.",
  },
  3: {
    title: "Clash",
    description:
      "Deck plus puissant, régulier et interactif. Jusqu’à 3 Game Changers, mais aucun Game Changer Permanent Fast Mana, aucune combo volontaire à deux cartes et pas d’intention de prendre plusieurs tours supplémentaires.",
    pace: "≈ 7 tours de mise en place : une fin autour du tour 8 est cohérente.",
  },
  4: {
    title: "High-Power",
    description:
      "Combos et tours supplémentaires sont autorisés. Jusqu’à 6 Game Changers au total, dont au maximum 3 Permanent Fast Mana. Le mass land denial reste hors de ce bracket.",
    pace: "≈ 5 tours de mise en place : une fin autour du tour 6 est cohérente.",
  },
  5: {
    title: "Unlimited",
    description:
      "Aucune restriction de bracket. Le deck peut utiliser autant de Game Changers, de fast mana, de combos ou de mass land denial qu’il le souhaite.",
    pace: "Aucun seuil de tour : la priorité est la victoire et la partie peut se terminer très vite. Le cEDH appartient à ce bracket, mais tout Bracket 5 n’est pas forcément cEDH.",
  },
};

function Factor({
  label,
  count,
  detail,
  names = [],
  alert = false,
}: {
  label: string;
  count: number;
  detail: string;
  names?: string[];
  alert?: boolean;
}) {
  return (
    <div className={`mtg-bracket-factor ${alert ? "is-alert" : ""}`}>
      <div className="mtg-bracket-factor__heading">
        <span>{label}</span>
        <strong>{count}</strong>
      </div>
      <p>{detail}</p>
      {names.length > 0 && (
        <div className="mtg-bracket-factor__cards">
          {names.slice(0, 12).map((name) => (
            <span key={name}>{name}</span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function DeckBracketPanel({
  analysis,
  loading,
  unlimitedIntent,
  twoCardComboIntent,
  multipleExtraTurnIntent,
  massLandDenialIntent,
  expectedWinTurn,
  onUnlimitedIntentChange,
  onTwoCardComboIntentChange,
  onMultipleExtraTurnIntentChange,
  onMassLandDenialIntentChange,
  onExpectedWinTurnChange,
  readOnly = false,
}: Props) {
  const detected = analysis?.estimatedBracket ?? 2;
  const displayed: CommanderBracket = unlimitedIntent ? 5 : detected;
  const gameChangers = analysis?.findings.gameChangerCards ?? [];
  const fastManaGameChangers =
    analysis?.findings.permanentFastManaGameChangerCards ?? [];
  const twoCardCombos = analysis?.findings.twoCardCombos ?? [];
  const locks = analysis?.findings.lockCombos ?? [];
  const extraTurns = analysis?.findings.extraTurnCards ?? [];
  const massLandDenial = analysis?.findings.massLandDenialCards ?? [];
  const banned = analysis?.findings.bannedCards ?? [];
  const expectation = EXPECTATIONS[displayed];

  const pressureReasons: string[] = [];

  if (typeof expectedWinTurn === "number") {
    if (expectedWinTurn <= 5) {
      pressureReasons.push(`Tour de victoire visé : T${expectedWinTurn} ou avant → rythme Bracket 5 / Unlimited.`);
    } else if (expectedWinTurn <= 7) {
      pressureReasons.push(`Tour de victoire visé : T${expectedWinTurn} → rythme au minimum Bracket 4 / High-Power.`);
    } else if (expectedWinTurn === 8) {
      pressureReasons.push("Tour de victoire visé : T8 → rythme Bracket 3 / Clash.");
    } else if (expectedWinTurn === 9) {
      pressureReasons.push("Tour de victoire visé : T9 → rythme Bracket 2 / Battlecruiser.");
    } else {
      pressureReasons.push("Tour de victoire visé : T10 ou après → rythme lent ; le thème reste nécessaire pour classer un deck Exhibition.");
    }
  }

  if (massLandDenialIntent || massLandDenial.length > 0) {
    pressureReasons.push(
      massLandDenialIntent
        ? "Intention de mass land denial confirmée : Bracket 5 / Unlimited."
        : "Mass land denial détecté : Bracket 5 / Unlimited selon les restrictions actuelles.",
    );
  }
  if (gameChangers.length > 6) {
    pressureReasons.push(`${gameChangers.length} Game Changers : le maximum du Bracket 4 est 6.`);
  } else if (gameChangers.length > 3) {
    pressureReasons.push(`${gameChangers.length}/6 Game Changers : le deck est au minimum Bracket 4.`);
  } else if (gameChangers.length > 0) {
    pressureReasons.push(`${gameChangers.length}/3 Game Changer(s) dans la limite du Bracket 3.`);
  }

  if (fastManaGameChangers.length > 3) {
    pressureReasons.push(`${fastManaGameChangers.length} Permanent Fast Mana Game Changers : le maximum du Bracket 4 est 3.`);
  } else if (fastManaGameChangers.length > 0) {
    pressureReasons.push("Permanent Fast Mana Game Changer détecté : le deck est au minimum Bracket 4.");
  }

  if (twoCardCombos.length > 0) {
    pressureReasons.push(
      twoCardComboIntent
        ? `${twoCardCombos.length} combo(s) à deux cartes détectée(s) et intention confirmée : minimum Bracket 4.`
        : `${twoCardCombos.length} combo(s) à deux cartes potentielle(s) détectée(s). Elles ne forcent B4 que si tu comptes réellement les utiliser comme combo.`,
    );
  } else if (twoCardComboIntent) {
    pressureReasons.push("Intention d’utiliser une combo à deux cartes confirmée : minimum Bracket 4.");
  }

  if (multipleExtraTurnIntent) {
    pressureReasons.push("Intention de prendre plusieurs tours supplémentaires confirmée : minimum Bracket 4.");
  } else if (extraTurns.length > 1) {
    pressureReasons.push(`${extraTurns.length} cartes d’extra turn : l’heuristique officielle suggère B4 sauf si ces cartes ne servent pas à planifier plusieurs tours supplémentaires.`);
  } else if (extraTurns.length === 1) {
    pressureReasons.push("1 carte d’extra turn détectée : compatible avec B1–B3 si le deck ne prévoit pas de la recycler pour prendre plusieurs tours.");
  }

  if (locks.length > 0) {
    pressureReasons.push(`${locks.length} lock(s) détecté(s) par Commander Spellbook : signal de puissance à discuter, mais ce n’est pas à lui seul une restriction officielle de bracket.`);
  }

  if (!pressureReasons.length) {
    pressureReasons.push(
      "Aucune restriction n’impose un bracket supérieur. Sans information de thème permettant d’affirmer Exhibition, l’analyse automatique part de Battlecruiser.",
    );
  }

  return (
    <section className="mtg-bracket-panel">
      <div className="mtg-bracket-panel__score">
        <span>BRACKET ESTIMÉ</span>
        <strong>{loading ? "…" : displayed}</strong>
        <em>{unlimitedIntent ? NAMES[5] : analysis?.bracketLabel ?? NAMES[detected]}</em>
        {analysis && !unlimitedIntent && (
          <small>
            Minimum détecté : {analysis.minimumBracket} · {NAMES[analysis.minimumBracket]}
          </small>
        )}
      </div>

      <div className="mtg-bracket-panel__details">
        {analysis?.available === false && (
          <p className="mtg-bracket-panel__warning">
            Commander Spellbook est indisponible : la liste officielle des Game Changers du 14/12/2026 et l’analyse locale restent actives. Les combos et autres signaux distants peuvent manquer.
          </p>
        )}

        <div className="mtg-bracket-explanation">
          <span>RÈGLES COMMANDER · MISE À JOUR 14/12/2026</span>
          <strong>{expectation.title}</strong>
          <p>{expectation.description}</p>
          <small>{expectation.pace}</small>
        </div>

        <div className="mtg-bracket-why">
          <h4>Pourquoi cette estimation ?</h4>
          <ul>
            {pressureReasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
            {(analysis?.bracketReason ?? []).map((reason) => (
              <li key={`api-${reason}`}>{reason}</li>
            ))}
          </ul>
        </div>

        <div className="mtg-bracket-factors">
          <Factor
            label="Game Changers"
            count={gameChangers.length}
            detail="B1–B2 : 0 · B3 : maximum 3 · B4 : maximum 6 · B5 : sans limite."
            names={gameChangers}
            alert={gameChangers.length > 6}
          />

          <Factor
            label="Permanent Fast Mana"
            count={fastManaGameChangers.length}
            detail="Ces Game Changers sont interdits en B3. Le B4 en autorise au maximum 3. Sol Ring n’est pas un Game Changer et n’entre pas dans ce compteur."
            names={fastManaGameChangers}
            alert={fastManaGameChangers.length > 0}
          />

          <Factor
            label="Combos à 2 cartes"
            count={twoCardCombos.length}
            detail="Les combos volontaires à deux cartes ne sont pas attendues en B1–B3. Elles sont autorisées à partir du B4."
            names={twoCardCombos.flatMap((combo) =>
              combo.cards.map((card) => card.name),
            )}
            alert={twoCardCombos.length > 0}
          />

          <Factor
            label="Tours supplémentaires"
            count={extraTurns.length}
            detail="B1–B3 : pas d’intention de prendre plusieurs tours supplémentaires. Une seule carte d’extra turn est généralement compatible si elle n’est pas prévue pour être recyclée. B4+ : autorisé."
            names={extraTurns}
            alert={extraTurns.length > 1}
          />

          <Factor
            label="Mass land denial"
            count={massLandDenial.length}
            detail="Le mass land denial reste exclu jusqu’au B4 inclus. Il relève donc du B5 / Unlimited sauf accord différent de la table."
            names={massLandDenial}
            alert={massLandDenial.length > 0}
          />

          <Factor
            label="Locks détectés"
            count={locks.length}
            detail="Information Commander Spellbook utile pour la discussion de puissance. Ce n’est plus utilisé ici comme règle automatique de changement de bracket."
            names={locks.flatMap((combo) => combo.cards.map((card) => card.name))}
          />

          {banned.length > 0 && (
            <Factor
              label="Cartes interdites"
              count={banned.length}
              detail="Ces cartes doivent être retirées pour une decklist Commander légale."
              names={banned}
              alert
            />
          )}
        </div>

        <div className={`mtg-game-changers ${gameChangers.length ? "has-cards" : ""}`}>
          <div className="mtg-game-changers__heading">
            <span>GAME CHANGERS OFFICIELS DÉTECTÉS</span>
            <strong>{gameChangers.length}</strong>
          </div>

          {gameChangers.length ? (
            <div className="mtg-game-changers__list">
              {gameChangers.map((name) => {
                const category = getOfficialGameChangerCategory(name);
                return (
                  <span key={name}>
                    {name}
                    {category ? ` · ${GAME_CHANGER_CATEGORY_LABELS[category]}` : ""}
                  </span>
                );
              })}
            </div>
          ) : (
            <small>Aucun Game Changer officiel détecté dans la liste du 14 décembre 2026.</small>
          )}
        </div>

        <div className="mtg-win-turn-control">
          <div>
            <span>RYTHME DE LA PARTIE</span>
            <strong>Tour de victoire habituel</strong>
            <p>
              Indique le tour où ce deck peut normalement mettre fin à la partie quand son plan fonctionne.
              Les attentes officielles correspondent environ à B1 ≈ T10, B2 ≈ T9, B3 ≈ T8 et B4 ≈ T6.
            </p>
          </div>
          <select
            value={expectedWinTurn ?? ""}
            disabled={readOnly}
            onChange={(event) => {
              const value = event.target.value;
              onExpectedWinTurnChange(value ? Number(value) : undefined);
            }}
            aria-label="Tour de victoire habituel estimé"
          >
            <option value="">Inconnu / non défini</option>
            <option value="4">Tour 4 ou avant</option>
            <option value="5">Tour 5</option>
            <option value="6">Tour 6</option>
            <option value="7">Tour 7</option>
            <option value="8">Tour 8</option>
            <option value="9">Tour 9</option>
            <option value="10">Tour 10 ou après</option>
          </select>
          <small>
            Ce champ influence l’estimation du bracket, mais n’est pas une règle de légalité. Un deck lent n’est pas automatiquement Exhibition : le thème et l’intention de jeu comptent aussi.
          </small>
        </div>

        <div className="mtg-bracket-why">
          <h4>Intentions de jeu</h4>
          <p>
            Certaines nouvelles règles dépendent de ce que tu comptes réellement faire,
            pas seulement des cartes présentes. Ces choix rendent l’estimation plus juste.
          </p>
        </div>

        <label className="mtg-cedh-toggle">
          <input
            type="checkbox"
            checked={twoCardComboIntent}
            disabled={readOnly}
            onChange={(event) => onTwoCardComboIntentChange(event.target.checked)}
          />
          <span>
            <strong>Je compte utiliser une combo à 2 cartes</strong>
            <small>Une combo détectée accidentellement ne force pas B4. Une combo volontaire, oui.</small>
          </span>
        </label>

        <label className="mtg-cedh-toggle">
          <input
            type="checkbox"
            checked={multipleExtraTurnIntent}
            disabled={readOnly}
            onChange={(event) =>
              onMultipleExtraTurnIntentChange(event.target.checked)
            }
          />
          <span>
            <strong>Je compte prendre plus d’un tour supplémentaire</strong>
            <small>B1–B3 n’attendent pas cette intention. B4+ l’autorise.</small>
          </span>
        </label>

        <label className="mtg-cedh-toggle">
          <input
            type="checkbox"
            checked={massLandDenialIntent}
            disabled={readOnly}
            onChange={(event) =>
              onMassLandDenialIntentChange(event.target.checked)
            }
          />
          <span>
            <strong>Je joue volontairement mass land denial</strong>
            <small>Cette stratégie est exclue jusqu’au B4 inclus : elle place le deck en B5 / Unlimited.</small>
          </span>
        </label>

        <label className="mtg-cedh-toggle">
          <input
            type="checkbox"
            checked={unlimitedIntent}
            disabled={readOnly}
            onChange={(event) => onUnlimitedIntentChange(event.target.checked)}
          />
          <span>
            <strong>Intention Bracket 5 · Unlimited</strong>
            <small>
              {readOnly
                ? "Lecture seule. Remets le deck en construction pour modifier cette intention."
                : "Force le classement en Bracket 5 quand le deck est volontairement construit sans les limites du B4. Le cEDH est inclus dans Unlimited, mais Unlimited ne signifie pas automatiquement cEDH."}
            </small>
          </span>
        </label>
      </div>
    </section>
  );
}
