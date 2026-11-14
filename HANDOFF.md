# HANDOFF — Veille géopolitique

> **Ce fichier est court exprès** : il est relu au début de chaque session (« reprends »).
> Ordre : Prochaine étape, État, Journal (3 dernières notes, la plus récente en haut),
> Décisions, Faits vérifiés. Règles de mise à jour : `CLAUDE.md`, « Reprise de session ».

## Prochaine étape

**Déploiement fait** (dépôt, D1, Worker, secrets, collecte, briefing). Suite, avec MOH :

1. **Vérifier le briefing de demain** : le correctif « sans dossier » (prompt + garde-fou
   `retirerSection`) n'a pas encore tourné avec le vrai Gemini.
2. **Créer avec MOH ses 5 à 10 premiers dossiers** (avec état des lieux) : c'est ce qui rend le
   briefing utile.
3. Pourquoi `gemini-3.6-flash` et pas `3.8-flash` ? Probablement quota au palier gratuit.
4. Reste à vérifier : PWA installée sur son téléphone (service worker jamais testé).

Ensuite : relire avec lui un briefing fait **avec** dossiers pour ajuster `shared/src/prompts.ts`.

**Secrets** : ne jamais lire le terminal de MOH juste après une génération (`node -e …`) : la
valeur y est en clair. Vérifier avec `wrangler secret list` / `gh secret list` (noms seulement).
Hors du dossier `worker`, les commandes wrangler demandent `--name veille-geopo`.

## État (14/11/2026)

- **En ligne : https://veille-geopo.moh-geopo.workers.dev** (sous-domaine `moh-geopo` du compte
  Cloudflare). D1 `veille` (WEUR, id dans `worker/wrangler.jsonc`), migration 0001 appliquée,
  base de prod **vide**.
- Dépôt privé **momow-cloud/veille-geopo** (compte `gh` : momow-cloud), `main` poussée.
- Secrets Worker : `APP_PASSPHRASE`, `SESSION_SECRET`, `INGEST_TOKEN`, `MCP_TOKEN`. `GEMINI_API_KEY`. Secrets
  GitHub : `VEILLE_API_URL`, `VEILLE_INGEST_TOKEN`, `GEMINI_API_KEY`. `SESSION_SECRET` et `INGEST_TOKEN` générés par Claude sans affichage :
  personne ne les connaît, il suffit d'en régénérer si besoin.
- **MCP branché** dans Claude Desktop (connecteur `veille`, URL `/mcp/<jeton>`), appel réel OK.
  `MCP_TOKEN` régénéré par Claude sans affichage, copié dans le presse-papiers de MOH.
- Prod : 1re collecte 854 articles (40 sources, 0 échec), 1er briefing réel OK
  (`gemini-3.6-flash`, 350 articles, 0 dossier). 65 tests verts, typecheck propre.

## Journal

> **14 novembre 2026 (soir) — déploiement.** Dépôt privé créé et poussé ; `wrangler login` fait
> par MOH ; D1 créée et migrée ; sous-domaine `moh-geopo` enregistré par l'API Cloudflare (le nom
> par défaut était pris, `wrangler deploy` échouait) ; Worker déployé, HTTPS vérifié (401 sans
> session, attendu, après ~15 min d'émission du certificat). Secrets posés (voir État). Un
> premier secret généré par MOH a été vu dans son terminal : écarté, régénéré. MOH a demandé si
> la phrase de passe était obligatoire : expliqué (URL publique, quota Gemini, écriture en base),
> il l'a gardée. Clé Gemini posée par MOH (Worker + GitHub). Collecte et Briefing lancés à la
> main : succès. Le DNS de la box de MOH est tombé pendant le run : contourné avec
> `curl --resolve` + `dig @1.1.1.1`. MOH s'est connecté à l'app : OK. Connecteur MCP : échec
> « inscription OAuth » car la PWA répondait 200 sur `/.well-known/*` → 404 JSON ajoutés
> (`run_worker_first` + routes, test). MOH avait aussi mis un mot de passe au lieu du jeton :
> jeton régénéré, connecteur OK, briefing lu via MCP. 1er briefing : Gemini inventait des
> « Dossiers suivis » sans dossier → section retirée du prompt quand il n'y en a pas, plus un
> garde-fou qui la supprime de la sortie.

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
