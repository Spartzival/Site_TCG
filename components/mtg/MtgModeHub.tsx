"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type ModeHref = "/mtg/decks";

const modes = [
  {
    href: "/mtg/decks" as const,
    index: "01",
    eyebrow: "BUILD",
    title: "Construction",
    subtitle: "Façonne tes listes",
    description:
      "Collection, Commander & Standard, analyse, combos, brackets, suggestions, tokens et partage.",
    meta: ["Bulk partagé", "Deck builder", "Analyse avancée"],
    accent: "builder",
    action: "Entrer dans l’atelier",
    disabled: false,
  },
  {
    href: null,
    index: "02",
    eyebrow: "PLAY",
    title: "Jeu",
    subtitle: "En préparation",
    description:
      "La table de jeu et le multijoueur sont volontairement mis de côté pour le moment. Nous reprendrons cette partie plus tard.",
    meta: ["Table", "Multijoueur", "À venir"],
    accent: "play",
    action: "Bientôt disponible",
    disabled: true,
  },
] as const;

export default function MtgModeHub() {
  const router = useRouter();
  const [selectedMode, setSelectedMode] = useState<ModeHref | null>(null);

  const enterMode = (href: ModeHref) => {
    if (selectedMode) return;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      router.push(href);
      return;
    }

    setSelectedMode(href);
    window.setTimeout(() => router.push(href), 560);
  };

  return (
    <main
      className={`mtg-mode-hub ${selectedMode ? "is-transitioning" : ""}`}
      data-selected={selectedMode ?? undefined}
    >
      <div className="mtg-mode-hub__background" aria-hidden="true">
        <div className="mtg-mode-hub__halo is-left" />
        <div className="mtg-mode-hub__halo is-right" />
        <div className="mtg-mode-hub__grain" />
      </div>

      <header className="mtg-mode-hub__header">
        <Link href="/" className="mtg-mode-hub__back">
          <span>←</span>
          Projets
        </Link>

        <div className="mtg-mode-hub__identity">
          <span>MAGIC · THE GATHERING</span>
          <strong>Ton espace Magic</strong>
        </div>

        <div className="mtg-mode-hub__status">
          <span />
          Decks & collection
        </div>
      </header>

      <section className="mtg-mode-hub__hero">
        <p>CHOISIS TON ESPACE</p>
        <h1>
          Construis d’abord.
          <span> Le jeu viendra ensuite.</span>
        </h1>
        <p>
          La construction de decks reste accessible. La table de jeu est mise en pause pendant que nous retravaillons le reste du site.
        </p>
      </section>

      <section className="mtg-mode-hub__grid" aria-label="Choix de l’espace Magic">
        {modes.map((mode) => {
          const selected = mode.href ? selectedMode === mode.href : false;
          const muted = Boolean(selectedMode && !selected);

          return (
            <button
              key={mode.index}
              type="button"
              className={`mtg-mode-card is-${mode.accent} ${selected ? "is-selected" : ""} ${muted ? "is-muted" : ""} ${mode.disabled ? "is-disabled" : ""}`}
              onClick={() => {
                if (mode.href && !mode.disabled) enterMode(mode.href);
              }}
              disabled={mode.disabled || Boolean(selectedMode && !selected)}
              aria-label={`${mode.title} — ${mode.subtitle}${mode.disabled ? " — bientôt disponible" : ""}`}
            >
              <div className="mtg-mode-card__glow" aria-hidden="true" />
              <div className="mtg-mode-card__mesh" aria-hidden="true" />

              <div className="mtg-mode-card__top">
                <span>{mode.index}</span>
                <span>{mode.eyebrow}</span>
                <span className="mtg-mode-card__arrow">{mode.disabled ? "—" : "↗"}</span>
              </div>

              <div className={`mtg-mode-card__visual is-${mode.accent}`} aria-hidden="true">
                {mode.accent === "builder" ? (
                  <>
                    <div className="mtg-mode-card__deck-card is-back" />
                    <div className="mtg-mode-card__deck-card is-middle" />
                    <div className="mtg-mode-card__deck-card is-front">
                      <span />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="mtg-mode-card__table-ring" />
                    <div className="mtg-mode-card__table-card is-a" />
                    <div className="mtg-mode-card__table-card is-b" />
                    <div className="mtg-mode-card__table-card is-c" />
                  </>
                )}
              </div>

              <div className="mtg-mode-card__content">
                <span className="mtg-mode-card__subtitle">{mode.subtitle}</span>
                <h2>{mode.title}</h2>
                <p>{mode.description}</p>
                <div className="mtg-mode-card__meta">
                  {mode.meta.map((item) => (
                    <span key={item}>{item}</span>
                  ))}
                </div>
              </div>

              <div className="mtg-mode-card__cta">
                <strong>{selected ? "Ouverture…" : mode.action}</strong>
                <span>{selected ? "•••" : mode.disabled ? "FERMÉ" : "→"}</span>
              </div>
            </button>
          );
        })}
      </section>

      <footer className="mtg-mode-hub__footer">
        <span>01 · Construire</span>
        <div aria-hidden="true" />
        <span>02 · Jeu en pause</span>
      </footer>
    </main>
  );
}
