# CLAUDE.md

Règles du projet, à appliquer à chaque session.

## Reprise de session

**Quand l'utilisateur écrit « reprends » (ou « on reprend », « continue ») :**

1. Lire ce fichier, puis `HANDOFF.md` en entier (il est court exprès).
2. Repartir de la section **« Prochaine étape »** de `HANDOFF.md`, sans redemander ce qui y est
   déjà décidé. Annoncer en une ou deux phrases où on en est et ce qu'on fait.
3. Vérifier l'état réel avant d'agir : `git status`, `git log --oneline -5`, et pour un service
   annoncé « en ligne », un appel réel (`curl`).

**En fin de session, ou dès qu'une étape importante est franchie, mettre `HANDOFF.md` à jour**
(pas besoin qu'on le demande) :

- une note datée **en haut** de « Journal » : ce qui a été fait, vérifié, laissé en suspens ;
- la section « Prochaine étape » réécrite ;
- « État » et « Décisions » corrigés si quelque chose a changé ;
- garder les **trois** dernières notes ; la quatrième descend en tête de `HANDOFF-archive.md`
  (à créer au besoin). L'archive ne se lit jamais en entier : `grep -n`, puis `sed -n`.
- puis committer `HANDOFF.md` avec le reste du travail.

## Le produit

Outil de veille géopolitique **personnel** de MOH (L2 maths après prépa ECG, vise un master de
géopolitique, trois ans de géopolitique derrière lui, développeur web freelance). But : tenir une
activité régulière d'analyse publiée. L'outil fait gagner du temps sur la veille et **challenge**
son analyse ; il ne pense pas à sa place. **Plusieurs comptes depuis le 17/11/2026** : MOH (admin),
des membres (leurs propres dossiers, notes, pièces, favoris ; « Les autres » = pièces publiées des
autres) et des visiteurs (lecture : fil, briefing sans dossiers, catalogue, carte, semaine, grands
dossiers). Toute donnée personnelle est filtrée par `compte_id` ; droits dans `worker/src/auth.ts`
(`permis`), et côté front `useDroits()`.

**Ton de tout ce que produit l'IA** (briefing, atelier, MCP) : lecteur expert. Jamais de
définitions ni de contexte de base. Le delta par rapport à ce qu'il sait (ses dossiers), les
signaux faibles, les désaccords entre sources, les angles. Les consignes sont dans
`shared/src/prompts.ts`.

Pour relire un texte rédigé (analyse, note, briefing), la skill `humanizer` (blader, MIT, v4.0.0) chasse les tics
d'écriture d'IA. Elle est écrite pour l'anglais : en français, garder les guillemets « » (pas son §21)
et le tiret d'incise quand il est correct (son §8 vaut pour l'abus, pas pour l'usage).

**Contraintes non négociables** : 0 €, aucun service qui exige une carte bancaire ; interface en
français ; RSS seulement, pas de scraping (les recherches RSS de Google News comptent comme du RSS ; **exception décidée par MOH le 16/11/2026** : import des fiches risque pays PDF de Bpifrance, `bpifrance.fr` / `lelab.bpifrance.fr`, à sa demande, jamais en tâche automatique) ; **lecture dans le panneau, décidée par MOH le 20/12/2026 (lève la règle du 18/11)** : au clic sur un article, le Worker récupère la page (`worker/src/lecture.ts`), ou à défaut le navigateur passe par Jina Reader, et le texte est extrait dans le navigateur (Readability) ; ouvert à tous les comptes, visiteurs compris ; jamais en tâche automatique, et rien du texte n'entre dans D1 (titre, extrait
≤ 600 caractères, ≤ 300 si payant, lien) ; les murs payants ne sont pas contournés (« Lire archivé » reste un lien) ; le collecteur décode les liens Google News en adresses réelles ; aucun secret committé.

## Stack

- Monorepo npm workspaces, **TypeScript partout**, Node ≥ 24 (exécution `.ts` native, sans build).
- `shared/` : schémas zod, taxonomie, prompts, client Gemini. `shared/src/constantes.ts` est sans
  dépendance : le front importe `@veille/shared/constantes` pour ne pas embarquer zod.
- `collector/` : collecte RSS (`@rowanmanning/feed-parser`) et briefing, lancés par GitHub Actions.
- `worker/` : Cloudflare Worker (Hono) + D1 (SQLite, FTS5) : API, auth, MCP, sert la PWA.
- `web/` : React 19, Vite 8, Tailwind 4, zustand, wouter, lucide. PWA (manifest + `public/sw.js`).
- Tests : vitest partout ; le Worker via `@cloudflare/vitest-plugin` (D1 réelle en local).

## Architecture du front

```
web/src/pages/       un fichier par écran
web/src/components/  ui.tsx (génériques), Coquille, FilTerminal, Terminal (barre d'état)…
web/src/services/    api.ts : TOUT l'I/O. Un écran n'appelle jamais fetch.
web/src/stores/      zustand (session, filtres, messages, thème, interface)
web/src/lib/         fonctions pures et hooks (clavier = grand écran + recherche floue, dates, markdown, useFil…)
web/src/styles.css   jetons de design (clair / sombre) en tête de fichier
```

Deux vues : **mobile** (une colonne, à une main) et, à partir de 1024 px, **mode terminal**
façon Bloomberg (fil en trois colonnes, barre d'état). Toute nouvelle fonction du fil doit marcher
dans les deux. **Pas de raccourcis clavier ni de palette de commandes** (retirés à la demande de MOH
le 16/11/2026) : tout passe par des boutons visibles. Échap ferme une fenêtre, c'est tout.

## Commandes

```bash
npm install
npm run dev          # construit le front puis lance wrangler dev sur :8787 (D1 locale)
npm run dev:web      # front avec rechargement sur :5173 (l'API passe par :8787)
npm run collecter -- --a-sec   # essai de collecte sans rien envoyer
npm test && npm run typecheck
npm run deployer     # construit, migre D1 distante, déploie le Worker
```

Secrets locaux : `worker/.dev.vars` (copie de `.dev.vars.exemple`, ignoré par git).

## Workflow

1. Lire ce fichier et `HANDOFF.md`.
2. Construire. Petites étapes, tests au fur et à mesure.
3. `npm run typecheck` et `npm test` (213 tests au 21/12/2026 ; il faut `npm run build -w web` avant, sinon le test « sert la PWA » échoue).
4. Vérifier le rendu dans le navigateur, mobile **et** grand écran, clair **et** sombre.
5. Mettre à jour `HANDOFF.md`, committer.

Le README (en français) est le guide de déploiement pour l'utilisateur : le tenir à jour quand
une commande, un secret ou un écran change.
