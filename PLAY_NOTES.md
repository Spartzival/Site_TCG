# MTG Play — prototype V0.3

Le module Jeu reste une table virtuelle assistée, mais la V0.3 ajoute une première vraie couche de règles afin d'empêcher les erreurs de timing les plus fréquentes.

## Inclus dans la V0.3

- phases / étapes du tour dans l'ordre officiel ;
- impossible de sauter librement vers une autre étape : progression via « Étape suivante » ;
- impossible d'avancer tant qu'une pile visible n'est pas vide ;
- jeu de terrain contrôlé :
  - uniquement pendant une phase principale ;
  - uniquement pile vide ;
  - 1 terrain par tour par défaut ;
  - compteur `joués / autorisés` ;
  - bouton pour augmenter manuellement la limite quand un effet comme Exploration ou Azusa le permet ;
- lancement des sorts :
  - les terrains ne passent jamais par la pile ;
  - instant / Flash : autorisés aux fenêtres de priorité usuelles ;
  - autres sorts : uniquement à vitesse rituel (phase principale + pile vide) ;
  - une carte non-terrain de la main ne peut plus être déposée directement sur le battlefield ;
- pile en LIFO : seule la carte au sommet peut être résolue ;
- résolution :
  - éphémère / rituel -> cimetière ;
  - permanent -> champ de bataille ;
- combat :
  - attaquants uniquement pendant « Déclaration des attaquants » ;
  - uniquement des créatures dégagées ;
  - mal d'invocation pris en compte ;
  - Célérité prise en compte ;
  - les attaquants sont engagés automatiquement sauf Vigilance ;
- dégagement automatique au nouveau tour ;
- drag & drop et boutons tactiles suivent les mêmes garde-fous ;
- correction React : aucune imbrication `<button>` dans `<button>` dans les piles/zones.

## Toujours manuel / à implémenter ensuite

La V0.3 ne prétend pas encore être un moteur complet des Comprehensive Rules. Restent notamment :

1. joueur actif + priorité partagée réellement synchronisés entre deux navigateurs ;
2. pile globale unique multi-joueurs (la V0.3 bloque déjà le passage d'étape si une pile distante est visible) ;
3. déclaration / assignation des bloqueurs ;
4. calcul automatique des dégâts et létalité ;
5. mana pool et paiement des coûts ;
6. coûts alternatifs / supplémentaires / X ;
7. choix de face MDFC au moment de jouer/lancer ;
8. mulligan de Londres ;
9. dégâts de commandant ;
10. marqueurs, tokens et capacités déclenchées ;
11. effets qui modifient les règles (terrains supplémentaires, lancer depuis le cimetière, etc.) : ils restent assistés par des overrides manuels.

L'objectif reste de progresser par couches sans bloquer les parties sur des cas de règles complexes que l'application ne sait pas encore interpréter.

## V0.4 — interface de table simplifiée

Cette révision conserve la structure et le moteur de règles de la V0.3, mais réduit les contrôles visibles :

- un bouton principal **Passer** pour avancer dans les 12 étapes du tour ;
- pioche automatique en entrant dans l'étape de pioche ;
- dégagement et remise à zéro des terrains autorisés toujours automatiques au nouveau tour ;
- clic sur une carte de la main = jouer le terrain ou lancer le sort selon son type ;
- clic sur le commandant = le lancer sur la pile ;
- clic sur le sommet de la pile = le résoudre ;
- clic sur un permanent = engager/dégager, ou déclarer l'attaque pendant l'étape des attaquants ;
- drag & drop conservé entre les zones ;
- actions moins fréquentes regroupées dans le bouton contextuel `⋯` de la carte ;
- mélange, dégagement manuel et terrain supplémentaire regroupés dans le menu `⋯` de la table ;
- suppression des rangées de boutons sous chaque carte.

## V0.5 — Full viewport + zoom + multiplayer layout

- Desktop play is now a fixed `100dvh` surface: the page itself does not scroll.
- Cards expose a contextual `⤢` control on hover/focus to open a large preview without stealing the normal card click.
- Hand cards overlap when needed instead of creating a horizontal page/hand scrollbar in normal 7–12 card situations.
- Battlefield card size becomes denser as the number of permanents grows.
- Multiplayer no longer stacks every opponent board vertically. All opponents live in a compact player rail; one opponent is focused in the fixed opponent area.
- During `declare-attackers`, selecting an opponent in the rail also makes that player the current attack target. Each attacking `PlayCard` can carry an optional `attackTargetId`, so different creatures can target different players by switching the target between declarations.
- This V0.5 still synchronizes public player states through Supabase Realtime. A future shared room controller should own turn order / active player / priority; the current per-player turn state is deliberately left compatible with V0.3 rather than replaced by an incomplete authority system.
