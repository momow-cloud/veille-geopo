# HANDOFF — Veille géopolitique

> **Ce fichier est court exprès** : il est relu au début de chaque session (« reprends »).
> Ordre : Prochaine étape, État, Journal (3 dernières notes, la plus récente en haut),
> Décisions, Faits vérifiés. Règles de mise à jour : `CLAUDE.md`, « Reprise de session ».

## Prochaine étape

**Déployer sur GitHub puis Cloudflare, avec MOH** : il l'a demandé le 14/11, puis a interrompu
pour faire mettre en place cette reprise de session. Suivre le README, section 3, dans l'ordre :

1. **Générer les 4 secrets** (3.1) : `APP_PASSPHRASE`, `SESSION_SECRET`, `INGEST_TOKEN`,
   `MCP_TOKEN`. Les lui faire générer et garder dans son gestionnaire de mots de passe ; ne jamais
   les écrire dans un fichier du dépôt ni dans le chat.
2. **Dépôt GitHub privé** (3.2) : vérifier si `gh` est installé et connecté (`gh auth status`).
   Si oui, `gh repo create veille-geopo --private --source . --push` après son accord ; sinon,
   création sur github.com puis `git remote add` et `git push`. Le dépôt doit être **privé**.
3. **Cloudflare** (3.3) : `npx wrangler login` (c'est lui qui se connecte dans le navigateur),
   `npx wrangler d1 create veille`, reporter le `database_id` dans `worker/wrangler.jsonc`
   (puis committer), `wrangler secret put` × 4, `npm run deployer`. Noter l'URL `workers.dev`.
4. **Clé Gemini** (3.4) : AI Studio, sans facturation. `wrangler secret put GEMINI_API_KEY`.
5. **Secrets GitHub Actions** (3.5) : `VEILLE_API_URL`, `VEILLE_INGEST_TOKEN`, `GEMINI_API_KEY`
   (avec `gh secret set` si `gh` est là). Lancer à la main les workflows **Collecte** puis
   **Briefing**, et vérifier le résultat (onglet Sources de l'app, briefing du jour).
6. **Vérifier en production** : connexion, fil, mode terminal, installation PWA sur son
   téléphone (le service worker n'a jamais pu être testé : le navigateur intégré refuse de
   l'enregistrer), un appel MCP réel.
7. **Brancher le MCP** dans Claude Code / Claude Desktop (README §5).

Ensuite : l'aider à créer ses 5 à 10 premiers dossiers (avec état des lieux), puis lire ensemble
le premier vrai briefing pour ajuster `shared/src/prompts.ts`.

## État (14/11/2026)

- **v1 complète, commitée sur `main`, rien de poussé ni de déployé.** Pas de remote git.
- 62 tests verts (shared 14, collector 11, worker 23, web 14), typecheck propre.
- En local seulement : base D1 locale avec 858 vrais articles, 3 dossiers d'exemple, une analyse
  de test et un briefing **factice** (texte de démonstration). Rien de tout ça ne part en prod.
- `worker/wrangler.jsonc` : `database_id` encore à `00000000-…` (à remplacer à l'étape 3).
- Gemini jamais appelé pour de vrai (pas de clé ici) : briefing et atelier testés avec des
  réponses simulées. Le premier lancement du workflow Briefing est le vrai test.

## Journal

> **14 novembre 2026 (fin) — mode terminal, commit initial, reprise de session.**
> MOH voulait un outil « terminal, facilement utilisable et optimisé » : précisé par question, il
> voulait le **style Bloomberg**, pas une CLI. Fait : fil en 3 colonnes à partir de 1024 px
> (`components/FilTerminal.tsx` : compteurs 24 h par dossier/région/thème, liste dense, détail
> avec notes et « Même sujet » dans d'autres sources), palette ⌘K (`Palette.tsx` : navigation,
> filtres, et avec du texte tapé : chercher / noter / créer une analyse), raccourcis
> (`lib/clavier.ts` : un seul écouteur global, séquences `g x`), barre d'état
> (`Terminal.tsx`, route `GET /api/etat`). Navigation de l'app réduite à une colonne d'icônes en
> mode terminal. Vérifié dans le navigateur. Le « ? » simulé par l'outil ne déclenche rien,
> mais un vrai keydown « ? » ouvre bien l'aide. Commit `ef75901`. Puis mise en place de
> `CLAUDE.md` et de ce fichier, sur le modèle de Vitrine.

> **14 novembre 2026 — construction de la v1.** Après recherche et critique du plan initial
> (voir Décisions), MOH a validé (« fais ce que tu juges de mieux »). Construit : collecteur TS +
> 40 sources testées, taxonomie par mots-clés FR/EN (sigles ambigus « un », « eu », « US » pris
> seulement en majuscules), Worker Hono + D1 + FTS5, auth phrase de passe + cookie HMAC + anti
> force brute, ingestion par lots (compte via `RETURNING`, car `meta.changes` compte aussi les
> écritures des déclencheurs FTS), purge à 365 j sauf favoris et articles cités, MCP sans état
> (7 outils, jeton en en-tête ou dans l'URL), PWA (fil, briefing, dossiers, atelier, carnet,
> sources, réglages), workflows GitHub Actions, README de déploiement. Essai réel : collecte des
> 40 sources sans échec, 858 articles ingérés en local, parcours vérifié dans le navigateur.

> **14 novembre 2026 — cadrage.** MOH a fourni un brief détaillé et demandé de contester sa
> proposition (GitHub Pages + front sans build + notes en localStorage + clé Gemini dans le
> navigateur + MCP local). Recherche web faite (voir Faits vérifiés), critique rendue,
> architecture actuelle recommandée. Publications : « je verrai plus tard », donc export
> Markdown neutre.

## Décisions (et pourquoi)

- **Collecte et briefing dans GitHub Actions (dépôt privé), le reste dans un Worker Cloudflare.**
  Le Worker gratuit est limité à 10 ms de CPU et 50 sous-requêtes : trop juste pour analyser
  40 flux XML. Actions privé : 2 000 min/mois, sans désactivation à 60 jours (celle-ci ne touche
  que les dépôts publics).
- **Pas de GitHub Pages** : gratuit seulement en public, or les données sont privées.
- **Auth maison** (phrase de passe, cookie signé 90 j, SameSite=Strict) : Cloudflare Access
  demande un moyen de paiement à l'inscription.
- **MCP distant** dans le Worker plutôt que local : un seul serveur pour Mac, PC, Claude et Hermes.
- **Hermes Agent = simple client MCP, en v2** : son cron ne tourne que si sa passerelle tourne
  sur une machine allumée, il ne peut donc pas être l'épine dorsale.
- **Classement par mots-clés, pas par IA** : gratuit, prévisible, et le quota Gemini (bas, non
  publié) reste au briefing et à l'atelier.
- **Briefing = delta par rapport aux dossiers** : chaque dossier porte un état des lieux rédigé
  par MOH. Sans lui, le briefing devient générique.
- **Atelier : l'IA éprouve, elle ne rédige pas** (deux plans, avocat du diable, angles peu
  traités, angles morts). Pas de génération de brouillon.
- **Front React/Vite/Tailwind/zustand** : la stack de ses autres projets (Vitrine, sites).
  TypeScript partout pour partager les schémas zod.
- **Mode terminal sur grand écran**, vue simple sur téléphone.
- **Export neutre en Markdown** tant que le canal de publication n'est pas choisi.

## Faits vérifiés (14/11/2026)

- **Gemini, palier gratuit** : texte gratuit sur `gemini-3.8-flash`, `3.6-flash`,
  `3.5-flash-lite`, `3.1-flash-lite`, 2.5 (dépréciés, redirigés le 01/12/2026). Pro et Gemini 4
  principaux non gratuits. Quotas non publiés (visibles dans AI Studio). Pas de grounding Search
  gratuit sur les 3.x. Utilisateurs de l'EEE : conditions de l'offre payante, donc pas
  d'entraînement sur les données.
- **Cloudflare gratuit** : 100 000 req/j, 10 ms CPU par requête et par cron (I/O non compté),
  50 sous-requêtes, 5 crons. D1 : 5 M lectures/j, 100 000 écritures/j, 5 Go.
- **Hermes Agent** : Windows natif en Tier 1 (WSL2 aussi), macOS Apple Silicon Tier 1. Client MCP
  stdio et HTTP (`url` + `headers`). Cron intégré, passerelle Telegram.
- **Sources** : les 40 de `config/sources.yaml` répondaient. Écartées : Reuters, AP, Chatham
  House, ECFR, ISW, Brookings, Carnegie, CSIS, FRS, IFRI, ONU Info FR (détail en fin de yaml).
