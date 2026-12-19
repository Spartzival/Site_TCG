"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type Tab = "decks" | "rules";

type DeckDraft = {
  id: string;
  name: string;
  createdAt: number;
};

type TutorialSlide = {
  eyebrow: string;
  title: string;
  intro: string;
  points: string[];
  visual: "goal" | "setup" | "requisition" | "turn" | "capture" | "combat" | "board" | "recap";
};

const DRAFT_STORAGE_KEY = "fracture-deck-drafts-v1";

const tutorialSlides: TutorialSlide[] = [
  {
    eyebrow: "01 · Objectif",
    title: "Contrôle les Failles.",
    intro:
      "Fracture est pensé d'abord pour le 1 contre 1. Le scénario fixe les conditions de la partie, notamment le nombre de Failles et la manière de marquer les points.",
    points: [
      "Les joueurs se disputent des Failles au centre du plateau.",
      "Une Faille ne peut être capturée que lorsqu'aucune unité ennemie ne s'y trouve.",
      "Les points gagnés dépendent du scénario joué : le tutoriel ne fixe donc pas un score universel.",
    ],
    visual: "goal",
  },
  {
    eyebrow: "02 · Construction",
    title: "40 cartes + ton Héros légendaire.",
    intro:
      "Le Héros légendaire est séparé de la pioche. Il donne l'identité du deck et commence hors du deck principal.",
    points: [
      "Le deck principal contient exactement 40 cartes.",
      "Le Héros légendaire est unique et placé hors de la pioche.",
      "Les permanents passent par ta zone de commandement avant d'être envoyés sur les Failles.",
    ],
    visual: "setup",
  },
  {
    eyebrow: "03 · Réquisition",
    title: "Une ressource qui monte avec la partie.",
    intro:
      "La Réquisition est la ressource principale. Son niveau progresse de 1 jusqu'à 10 au fil des tours globaux.",
    points: [
      "Au début du nouveau tour global, le niveau de Réquisition augmente jusqu'à un maximum de 10.",
      "Les deux joueurs reçoivent leur Réquisition au même moment.",
      "Elle peut être dépensée pendant ton tour ou pour répondre à une action adverse, puis ne se recharge pas avant le tour global suivant.",
    ],
    visual: "requisition",
  },
  {
    eyebrow: "04 · Tour",
    title: "Six phases faciles à suivre.",
    intro:
      "Le tour sépare volontairement la préparation du combat pour que la lecture du plateau reste claire.",
    points: [
      "Début → Pioche → Phase principale 1.",
      "Capture : c'est ici que les unités sont envoyées sur les Failles et que les combats sont résolus.",
      "Phase principale 2 → Fin de tour.",
    ],
    visual: "turn",
  },
  {
    eyebrow: "05 · Capture",
    title: "Les placements se font en alternance.",
    intro:
      "La phase de Capture est le cœur de Fracture : les deux joueurs construisent progressivement le front avant la résolution.",
    points: [
      "Début de Capture : les effets prévus à ce moment se déclenchent.",
      "Les joueurs désignent puis envoient leurs unités au front en alternance. Passer signifie ne plus placer d'unité pendant cette séquence.",
      "Une unité jouée ce tour peut être déployée pendant la Capture, sauf si une carte indique explicitement le contraire.",
    ],
    visual: "capture",
  },
  {
    eyebrow: "06 · Résolution",
    title: "Les Failles se résolvent de gauche à droite.",
    intro:
      "Une fois les placements terminés, chaque Faille est résolue à son tour. Le combat reste local à la Faille concernée.",
    points: [
      "Résolution Faille par Faille, de gauche à droite.",
      "Les attaquants et bloqueurs sont déterminés, puis les dégâts sont infligés simultanément.",
      "Les dégâts ne persistent pas d'un tour à l'autre : les PV des unités sont réinitialisés à la fin du tour.",
    ],
    visual: "combat",
  },
  {
    eyebrow: "07 · Terrain & Équipements",
    title: "Chaque Faille possède son propre environnement.",
    intro:
      "Les cartes posées sur une Faille ne fonctionnent pas toutes de la même façon : Terrain global et Équipements sont deux catégories distinctes.",
    points: [
      "Une Faille ne peut avoir qu'un seul Terrain global. En jouer un nouveau détruit automatiquement l'ancien.",
      "Les Équipements restent du côté du joueur sur la Faille et peuvent être attachés à une unité.",
      "Si le porteur est détruit, son Équipement l'est aussi. Si tu perds complètement la Faille, tous tes Équipements qui s'y trouvent sont détruits.",
    ],
    visual: "board",
  },
  {
    eyebrow: "08 · À retenir",
    title: "Prépare, déploie, résous, capture.",
    intro:
      "Tu n'as pas besoin de mémoriser toutes les exceptions pour commencer. Les cartes ajoutent ensuite leurs propres effets à cette structure.",
    points: [
      "Construis ton tour en Phase principale 1.",
      "Choisis où engager tes unités pendant la Capture.",
      "Résous les Failles de gauche à droite puis marque les points prévus par le scénario.",
    ],
    visual: "recap",
  },
];

const practicalCases = [
  {
    id: "capture",
    number: "CAS 01",
    title: "Puis-je capturer ?",
    text: "Tu as deux unités sur la Faille II. Ton adversaire y possède encore une unité.",
    choices: ["Oui, j'ai la majorité", "Non, une unité ennemie est encore présente"],
    correct: 1,
    answer:
      "Exact : la majorité ne suffit pas. Pour capturer la Faille, aucune unité ennemie ne doit encore s'y trouver.",
  },
  {
    id: "deploy",
    number: "CAS 02",
    title: "Une recrue peut-elle partir au front ?",
    text: "Tu joues une nouvelle unité pendant ta Phase principale 1. La phase de Capture commence juste après.",
    choices: ["Oui, par défaut", "Non, elle doit attendre un tour complet"],
    correct: 0,
    answer:
      "Oui. Dans la règle actuelle, une unité jouée ce tour peut être déployée pendant la Capture, sauf texte contraire sur une carte.",
  },
  {
    id: "terrain",
    number: "CAS 03",
    title: "Deux Terrains sur la même Faille ?",
    text: "Un Terrain global est déjà actif sur la Faille I et tu en joues un nouveau sur cette même Faille.",
    choices: ["Les deux restent en jeu", "Le nouveau remplace et détruit l'ancien"],
    correct: 1,
    answer:
      "Le nouveau Terrain global remplace l'ancien. Il ne peut y en avoir qu'un seul à la fois sur une Faille.",
  },
  {
    id: "order",
    number: "CAS 04",
    title: "Quelle Faille se résout d'abord ?",
    text: "Des combats ont lieu sur les Failles I et III. La situation sur la Faille III semble plus importante.",
    choices: ["Faille I", "Faille III, car son combat est plus important"],
    correct: 0,
    answer:
      "Faille I. L'ordre de résolution est fixe : les Failles sont résolues de gauche à droite.",
  },
];

function TutorialVisual({ kind }: { kind: TutorialSlide["visual"] }) {
  if (kind === "goal") {
    return (
      <div className="fracture-tutorial-visual fracture-tutorial-visual--rifts" aria-label="Trois Failles entre deux joueurs">
        <div className="fracture-side-tag">JOUEUR 1</div>
        <div className="fracture-rift-row">
          <span>I</span><span>II</span><span>III</span>
        </div>
        <div className="fracture-side-tag">JOUEUR 2</div>
      </div>
    );
  }

  if (kind === "setup") {
    return (
      <div className="fracture-tutorial-visual fracture-tutorial-visual--setup">
        <div className="fracture-deck-stack"><b>40</b><small>cartes</small></div>
        <div className="fracture-plus">+</div>
        <div className="fracture-hero-card"><span>HÉROS</span><b>★</b><small>hors deck</small></div>
      </div>
    );
  }

  if (kind === "requisition") {
    return (
      <div className="fracture-tutorial-visual fracture-tutorial-visual--req">
        {Array.from({ length: 10 }, (_, index) => (
          <span key={index} className={index < 5 ? "is-lit" : ""}>{index + 1}</span>
        ))}
      </div>
    );
  }

  if (kind === "turn") {
    return (
      <div className="fracture-tutorial-visual fracture-tutorial-visual--turn">
        {["Début", "Pioche", "Main 1", "Capture", "Main 2", "Fin"].map((label, index) => (
          <div key={label} className={label === "Capture" ? "is-main" : ""}>
            <span>{String(index + 1).padStart(2, "0")}</span><b>{label}</b>
          </div>
        ))}
      </div>
    );
  }

  if (kind === "capture") {
    return (
      <div className="fracture-tutorial-visual fracture-tutorial-visual--capture">
        <div className="fracture-command-lane"><span>Commandement</span><i /><i /><i /></div>
        <div className="fracture-capture-arrow">↓ &nbsp; alternance &nbsp; ↓</div>
        <div className="fracture-front-lane"><span>Faille II</span><i /><i /></div>
      </div>
    );
  }

  if (kind === "combat") {
    return (
      <div className="fracture-tutorial-visual fracture-tutorial-visual--combat">
        <div className="fracture-unit is-a">3/3</div>
        <div className="fracture-clash">×</div>
        <div className="fracture-unit is-b">2/4</div>
        <small>Dégâts simultanés</small>
      </div>
    );
  }

  if (kind === "board") {
    return (
      <div className="fracture-tutorial-visual fracture-tutorial-visual--board">
        <div className="fracture-terrain-card">TERRAIN GLOBAL</div>
        <div className="fracture-board-rift">FAILLE</div>
        <div className="fracture-equipment-card">ÉQUIPEMENT</div>
      </div>
    );
  }

  return (
    <div className="fracture-tutorial-visual fracture-tutorial-visual--recap">
      <span>PRÉPARE</span><b>→</b><span>DÉPLOIE</span><b>→</b><span>RÉSOUS</span><b>→</b><span>CAPTURE</span>
    </div>
  );
}

export default function FracturePage() {
  const [tab, setTab] = useState<Tab>("decks");
  const [slide, setSlide] = useState(0);
  const [caseIndex, setCaseIndex] = useState(0);
  const [caseAnswers, setCaseAnswers] = useState<Record<string, number>>({});
  const [drafts, setDrafts] = useState<DeckDraft[]>([]);
  const [newDeckName, setNewDeckName] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (stored) setDrafts(JSON.parse(stored) as DeckDraft[]);
    } catch {
      setDrafts([]);
    }
  }, []);

  const saveDrafts = (next: DeckDraft[]) => {
    setDrafts(next);
    try {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Local mode keeps working even when storage is unavailable.
    }
  };

  const createDraft = () => {
    const name = newDeckName.trim();
    if (!name) return;
    const next = [{ id: crypto.randomUUID(), name, createdAt: Date.now() }, ...drafts];
    saveDrafts(next);
    setNewDeckName("");
    setShowCreate(false);
  };

  const activeSlide = tutorialSlides[slide];
  const activeCase = practicalCases[caseIndex];
  const selectedAnswer = caseAnswers[activeCase.id];
  const isCorrect = selectedAnswer === activeCase.correct;
  const completedCases = useMemo(
    () => practicalCases.filter((item) => caseAnswers[item.id] === item.correct).length,
    [caseAnswers],
  );

  return (
    <main className="fracture-hub">
      <div className="fracture-hub__background" aria-hidden="true">
        <span /><span /><span />
      </div>

      <header className="fracture-hub__header">
        <Link href="/">← Projets</Link>
        <div>
          <span>FRACTURE</span>
          <small>TCG ORIGINAL</small>
        </div>
        <div className="fracture-hub__status"><i /> En développement</div>
      </header>

      <section className="fracture-hub__hero">
        <div>
          <p>FRACTURE · ESPACE DE JEU</p>
          <h1>Construire.<br /><span>Comprendre.</span></h1>
        </div>
        <p>
          Deux espaces pour commencer : préparer un deck Fracture ou apprendre les règles avec un tutoriel court et des situations de jeu.
        </p>
      </section>

      <nav className="fracture-tabs" aria-label="Sections Fracture">
        <button type="button" className={tab === "decks" ? "is-active" : ""} onClick={() => setTab("decks")}>
          <span>01</span>
          <div><strong>Créer un deck</strong><small>Préparer une liste de 40 cartes</small></div>
        </button>
        <button type="button" className={tab === "rules" ? "is-active" : ""} onClick={() => setTab("rules")}>
          <span>02</span>
          <div><strong>Apprendre les règles</strong><small>Tutoriel + cas pratiques</small></div>
        </button>
      </nav>

      {tab === "decks" ? (
        <section className="fracture-deck-space">
          <div className="fracture-section-heading">
            <div><span>DECK BUILDER</span><h2>Mes decks Fracture</h2></div>
            <button type="button" onClick={() => setShowCreate(true)}>＋ Nouveau deck</button>
          </div>

          <div className="fracture-deck-layout">
            <aside className="fracture-deck-guide">
              <span>STRUCTURE ACTUELLE</span>
              <h3>Commence par le Héros.</h3>
              <p>
                Le deck builder complet viendra ensuite avec le catalogue de cartes. Pour l'instant, cet espace crée les brouillons sans inventer des cartes qui n'existent pas encore.
              </p>
              <div className="fracture-deck-guide__steps">
                <div><b>01</b><span><strong>Héros légendaire</strong><small>Hors du deck · définit l'identité</small></span></div>
                <div><b>02</b><span><strong>Deck principal</strong><small>Exactement 40 cartes</small></span></div>
                <div><b>03</b><span><strong>Validation</strong><small>Identité et quantité à vérifier</small></span></div>
              </div>
            </aside>

            <div className="fracture-draft-list">
              {drafts.length ? drafts.map((draft, index) => (
                <article className="fracture-draft-card" key={draft.id}>
                  <div className="fracture-draft-card__index">{String(index + 1).padStart(2, "0")}</div>
                  <div className="fracture-draft-card__main">
                    <span>BROUILLON</span>
                    <h3>{draft.name}</h3>
                    <div className="fracture-draft-card__meta">
                      <span><b>0</b>/40 cartes</span>
                      <span>Héros non défini</span>
                    </div>
                  </div>
                  <div className="fracture-draft-card__actions">
                    <button type="button" disabled title="Le catalogue de cartes Fracture sera ajouté à la prochaine étape">Ouvrir le deck</button>
                    <button
                      type="button"
                      className="is-danger"
                      onClick={() => saveDrafts(drafts.filter((item) => item.id !== draft.id))}
                      aria-label={`Supprimer ${draft.name}`}
                    >
                      ×
                    </button>
                  </div>
                </article>
              )) : (
                <div className="fracture-empty-decks">
                  <div className="fracture-empty-decks__icon">＋</div>
                  <span>AUCUN BROUILLON</span>
                  <h3>Crée ton premier deck.</h3>
                  <p>On définira ensuite ensemble le vrai deck builder et la manière d'ajouter les cartes Fracture.</p>
                  <button type="button" onClick={() => setShowCreate(true)}>Créer un deck</button>
                </div>
              )}
            </div>
          </div>
        </section>
      ) : (
        <section className="fracture-rules-space">
          <div className="fracture-section-heading">
            <div><span>APPRENDRE À JOUER</span><h2>Les règles en quelques minutes</h2></div>
            <div className="fracture-tutorial-count">{slide + 1} <span>/ {tutorialSlides.length}</span></div>
          </div>

          <div className="fracture-tutorial-shell">
            <aside className="fracture-tutorial-nav">
              {tutorialSlides.map((item, index) => (
                <button
                  type="button"
                  key={item.eyebrow}
                  className={slide === index ? "is-active" : slide > index ? "is-done" : ""}
                  onClick={() => setSlide(index)}
                  aria-label={`Étape ${index + 1} : ${item.title}`}
                >
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <i />
                </button>
              ))}
            </aside>

            <article className="fracture-tutorial-slide">
              <div className="fracture-tutorial-slide__copy">
                <span>{activeSlide.eyebrow}</span>
                <h3>{activeSlide.title}</h3>
                <p>{activeSlide.intro}</p>
                <ul>
                  {activeSlide.points.map((point) => <li key={point}>{point}</li>)}
                </ul>
              </div>
              <TutorialVisual kind={activeSlide.visual} />
            </article>

            <div className="fracture-tutorial-controls">
              <button type="button" onClick={() => setSlide((current) => Math.max(0, current - 1))} disabled={slide === 0}>← Précédent</button>
              <div>
                {tutorialSlides.map((_, index) => <i key={index} className={index === slide ? "is-active" : ""} />)}
              </div>
              <button type="button" onClick={() => setSlide((current) => Math.min(tutorialSlides.length - 1, current + 1))} disabled={slide === tutorialSlides.length - 1}>Suivant →</button>
            </div>
          </div>

          <div className="fracture-practice">
            <header>
              <div><span>MISE EN SITUATION</span><h3>À toi de jouer.</h3></div>
              <div><b>{completedCases}</b> / {practicalCases.length} réussis</div>
            </header>

            <div className="fracture-practice__body">
              <div className="fracture-practice__selector">
                {practicalCases.map((item, index) => (
                  <button
                    type="button"
                    key={item.id}
                    className={caseIndex === index ? "is-active" : caseAnswers[item.id] === item.correct ? "is-done" : ""}
                    onClick={() => setCaseIndex(index)}
                  >
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <strong>{item.title}</strong>
                  </button>
                ))}
              </div>

              <article className="fracture-case-card">
                <span>{activeCase.number}</span>
                <h4>{activeCase.title}</h4>
                <p>{activeCase.text}</p>
                <div className="fracture-case-choices">
                  {activeCase.choices.map((choice, index) => {
                    const selected = selectedAnswer === index;
                    const revealed = selectedAnswer !== undefined;
                    const className = selected
                      ? index === activeCase.correct ? "is-correct" : "is-wrong"
                      : revealed && index === activeCase.correct ? "is-correct-soft" : "";
                    return (
                      <button
                        type="button"
                        key={choice}
                        className={className}
                        onClick={() => setCaseAnswers((current) => ({ ...current, [activeCase.id]: index }))}
                      >
                        <i>{String.fromCharCode(65 + index)}</i>
                        <span>{choice}</span>
                      </button>
                    );
                  })}
                </div>
                {selectedAnswer !== undefined && (
                  <div className={`fracture-case-feedback ${isCorrect ? "is-correct" : "is-wrong"}`}>
                    <b>{isCorrect ? "✓ Bonne réponse" : "× Pas encore"}</b>
                    <p>{isCorrect ? activeCase.answer : "Relis la règle puis essaie l'autre réponse."}</p>
                  </div>
                )}
              </article>
            </div>
          </div>
        </section>
      )}

      {showCreate && (
        <div className="fracture-modal" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setShowCreate(false)}>
          <div className="fracture-modal__dialog" role="dialog" aria-modal="true" aria-labelledby="fracture-new-deck-title">
            <button type="button" className="fracture-modal__close" onClick={() => setShowCreate(false)}>×</button>
            <span>NOUVEAU BROUILLON</span>
            <h2 id="fracture-new-deck-title">Nom du deck</h2>
            <p>On crée uniquement le brouillon pour l'instant. Le choix du Héros et les cartes seront ajoutés dans la prochaine étape du deck builder.</p>
            <input
              autoFocus
              value={newDeckName}
              onChange={(event) => setNewDeckName(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && createDraft()}
              placeholder="Ex. Tradks — Offensive rouge"
              maxLength={60}
            />
            <button type="button" className="fracture-modal__primary" onClick={createDraft} disabled={!newDeckName.trim()}>Créer le brouillon</button>
          </div>
        </div>
      )}
    </main>
  );
}
