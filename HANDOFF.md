# HANDOFF — Veille géopolitique

> **Ce fichier est court exprès** : il est relu au début de chaque session (« reprends »).
> Ordre : Prochaine étape, État, Journal (3 dernières notes, la plus récente en haut),
> Décisions, Faits vérifiés. Règles de mise à jour : `CLAUDE.md`, « Reprise de session ».

## Prochaine étape

**Rythme de publication (16/11, soir, suite) : déployé et poussé** (Worker `cb698dbd`, avec
l'accord de MOH ; migration 0010 en prod : colonnes `pieces.publie_le` et `pieces.lien` présentes ;
`/atelier` 200, API 401 sans session, bundle servi avec le bandeau « Rythme »).

**Lecture de la semaine (16/11, soir) : déployée et poussée** (Worker `807d4c7b`, avec l'accord
de MOH ; table `hebdos` en prod, `/semaine` 200, `GET`/`POST /api/hebdo` 401 sans session, bundle
servi avec « Angles à écrire »). À faire en prod :
« Faire la lecture » une première fois et juger avec MOH (fils transversaux vraiment transversaux ?
angles contestables et non génériques ?), régler `promptHebdo`. Rafraîchir le connecteur `veille`
pour `lire_semaine`. Ensuite : utile / inutile sur les sorties IA (point 3).

**Onglet Carte (16/11, soir) : déployé** (Worker `d89647bf`, avec l'accord de MOH ; `main` pas
encore poussée). Vérifié par curl : `/carte` 200, `/pays-110m.geojson` 200, worker MapLibre servi
en `text/javascript`, API 401 sans session. **Pas vu avec de vrais chiffres** (connexion prod =
phrase de MOH) : à regarder par lui. Avis de MOH à prendre : cadrages
de `shared/src/geo.ts`, seuil d'accélération 1,5, théâtre de « Russie – OTAN » (pays baltes,
Pologne, Finlande, Biélorussie). Passe `/impeccable critique` ou `/break-ui` possible sur l'écran.

**« Le fond » des grands dossiers (16/11, nuit) : déployé et poussé** (Worker `8d49758f`, table
`fonds` en prod, page 200, `POST /fronts/f-ukraine/fond` 401 sans session, bundle servi à jour).
À faire : sur l'Ukraine, « Construire le fond » (`f`) : juger les acteurs, les N.B. historiques (justes ?
assez anciens ? « (mémoire) » bien posé ?), régler `promptFond`. Rafraîchir le connecteur `veille`
pour `lire_grand_dossier`. MOH remet ses propres dossiers à plus tard : le fond en tient lieu.

**Thèse, indicateurs, grille, « Qu'est-ce que j'oublie ? » : déployés le 16/11 au soir**
(Worker `f4b38854`, migration 0008 en prod : colonnes `these`, `indicateurs`, `front_id`
présentes ; page 200, API 401 sans session, bundle servi à jour). Le connecteur `veille` de Claude
Desktop doit être rafraîchi pour voir les nouveaux champs de `creer_dossier`.

**Constat du 15/11 (soir)** : la prod tourne mais **0 dossier, 0 note** en base (toujours vrai le
16/11 au soir). Tout ce qui précède ne sert à rien sans dossiers : **s'en servir avant d'ajouter**.

1. **Créer avec MOH ses 5 à 8 premiers dossiers** par le MCP (`creer_dossier`), en commençant
   par l'Ukraine. Format : titre court ; état des lieux passé à la grille (`GRILLE_ANALYSE`, une
   dimension à la fois) ; **thèse** ; **3 à 5 indicateurs** observables ; `front_id` ; 5 à 15
   mots-clés FR + EN, jamais génériques seuls (« tanker »). L'état des
   lieux est **son** texte : Claude pose les questions et met en forme, ne rédige pas.
   Candidats : Ukraine négociations ; Chine–USA semi-conducteurs ; mer de Chine du Sud et ASEAN ;
   RDC–Rwanda ; Russie sanctions, flotte fantôme, mer Noire ; triangle Trump–Xi–Poutine ;
   Iran–Golfe (Ormuz, Bab el-Mandeb).
   *Reportée par MOH le 16/11 (« plus tard », puis « code d'abord »).* Ensuite : « Faire le point »
   sur l'Ukraine et juger « Face à ta lecture » ; essayer « Qu'est-ce que j'oublie ? » sur une pièce.
2. **Relire avec lui le premier briefing fait avec dossiers** et régler `shared/src/prompts.ts`.
3. **Boucle de publication** (le but du produit, absent de l'outil) : lecture hebdo qui relie la
   semaine, ses dossiers et un angle à écrire ; suivi idée → brouillon → publié et rythme. Plus
   tard : utile / inutile sur les sorties IA pour régler les prompts sur des preuves.

**Page d'un grand dossier enrichie (16/11) : déployée et poussée** (Worker `6aa1ae9a`, migration
0007 appliquée en prod : table `essentiels` et colonne `jalons.majeur` présentes ; la page répond
200, le bundle servi contient « Les grands moments », l'API répond 401 sans session). À faire : sur l'Ukraine, « Faire le point » (`e`) et
juger la fiche (trop générique ? sources bien citées ?), régler `promptEssentiel` ; « Proposer
les jalons antérieurs » pour voir si les grands moments marqués d'office tiennent.

**Lien archive.ph sur les articles payants (16/11, nuit)** : déployé (Worker `45a0f70c`, page 200,
API 401 sans session, bundle servi avec `archive.ph/newest`) ; rafraîchir le connecteur `veille`
pour le champ `archive`.

**Plafond du briefing (16/11)** : lire dans les logs Actions des prochains briefings la ligne
« Fenêtre de 24 h : … écartés » et « Tokens Gemini ». Si des articles de la fenêtre sautent
souvent : d'abord dédoublonner et plafonner par source (AP / Reuters / Al Jazeera dominent),
puis relever `MAX_ARTICLES` (et le `LIMIT 600` du Worker) si les tokens réels laissent de la marge.

**À vérifier quand l'occasion se présente** (ne pas en faire des chantiers) :
- premiers vrais appels Gemini : « Proposer les jalons antérieurs » (Ukraine), « Ça rappelle… »
  (`h`), journal de collecte « Jalons depuis… » (`CRITERES_JALON`) ;
- traduction `t` (qualité, quota lite) ; rattrapage réel du briefing un matin où le cron traîne ;
- consommation totale du quota Gemini (tri, sujets, briefing, traduction, jalons, précédents) ;
- PWA installée sur le téléphone (service worker jamais testé) ;
- archive.ph : `ARCHIVE_LISIBLE` repose sur un article par site ; retirer un site s'il échoue
  souvent, en ajouter un (Le Monde ?) si des instantanés lisibles apparaissent ;
- avis de MOH sur l'accueil, le terminal adouci, la liste `FRONTS`, le catalogue (mots-clés trop
  larges : « Défense », « Commerce » ?), la vue « Écartés » (AP, cas limites), les fusions de
  sujets (Nvidia, Trump–Xi–Poutine, pape FR/EN) ;
- connecteur `veille` rafraîchi (outil `supprimer_dossier`) ; dossier « [ESSAI] Iran–Golfe »
  déjà absent de la base au 15/11.

Décidé sans lui demander (à confirmer) : l'avant-novembre 2026 des chronologies vient de ses
jalons et des propositions de Gemini marquées « à vérifier », **pas** d'API Wikipédia.

**Secrets** : ne jamais lire le terminal de MOH juste après une génération (`node -e …`) : la
valeur y est en clair. Vérifier avec `wrangler secret list` / `gh secret list` (noms seulement).
Hors du dossier `worker`, les commandes wrangler demandent `--name veille-geopo`.

## État (15/11/2026)

- **En ligne : https://veille-geopo.moh-geopo.workers.dev** (sous-domaine `moh-geopo` du compte
  Cloudflare). D1 `veille` (WEUR, id dans `worker/wrangler.jsonc`), migrations 0001 à 0006
  appliquées. Worker `807d4c7b` (16/11 soir, lecture de la semaine), migrations jusqu'à 0011, `main` poussée. **0 dossier, 0 note** au 15/11 au soir.
- Dépôt privé **momow-cloud/veille-geopo** (compte `gh` : momow-cloud), `main` poussée.
- Secrets Worker : `APP_PASSPHRASE`, `SESSION_SECRET`, `INGEST_TOKEN`, `MCP_TOKEN`. `GEMINI_API_KEY`. Secrets
  GitHub : `VEILLE_API_URL`, `VEILLE_INGEST_TOKEN`, `GEMINI_API_KEY`. `SESSION_SECRET` et `INGEST_TOKEN` générés par Claude sans affichage :
  personne ne les connaît, il suffit d'en régénérer si besoin.
- **MCP branché** dans Claude Desktop (connecteur `veille`, URL `/mcp/<jeton>`), appel réel OK.
  `MCP_TOKEN` régénéré par Claude sans affichage, copié dans le presse-papiers de MOH.
- Prod : 1re collecte 854 articles (40 sources, 0 échec), 1er briefing réel OK
  (`gemini-3.6-flash`, 350 articles, 0 dossier ; celui du 15/11 est passé en `gemini-3.8-flash`). 138 tests verts au 16/11 (soir), typecheck propre.
- **Sujets en production** (migration 0002 appliquée, Worker redéployé) : 84 sujets à plusieurs
  articles au 14/11 au soir, 60 premiers apports écrits par Gemini (18 « rien de neuf »,
  4 fusions FR/EN). Correctifs du 14/11 (nuit, suite) en prod via la collecte. 85 tests
  verts, typecheck propre.
- **DNS de la box de MOH** : github.com ne se résout plus par moments. Contournement :
  `git -c "http.curloptResolve=github.com:443:$(dig +short @1.1.1.1 github.com | head -1)" push`,
  et l'API GitHub en `curl --resolve api.github.com:443:<ip>` avec `gh auth token` (gh seul échoue).

## Journal

> **16 novembre 2026 (soir, fin) — lecture de la semaine.** Suite de la boucle de publication.
> Écran `/semaine` (`g l`, palette, colonne de gauche, accueil, lien depuis le bandeau « Rythme »
> quand la semaine n'est pas tenue). `POST /hebdo` : 45 affaires les plus couvertes des 7 derniers
> jours + 15 analyses de fond, dossiers actifs, pièces en cours, titres publiés sur 90 j →
> `promptHebdo` (relier, signaux faibles, ce que les sources ne disent pas, delta dossiers et pièces,
> 3 angles en bloc JSON final) ; `lireReponseHebdo` sépare lecture et angles (JSON cassé : la lecture
> reste). Migration **0011** (`hebdos`, clé = lundi, heure de Paris ; refaire remplace).
> `POST /hebdo/:semaine/angles/:n/piece` crée l'idée (titre, thèse, articles) une seule fois.
> Outil MCP `lire_semaine`. 138 tests verts, typecheck propre ; vérifié en local (lecture d'essai
> insérée dans D1 puis retirée) : grand écran clair, `g l`, touche `1` → idée ouverte, mobile sombre,
> semaine passée. Pas d'appel Gemini réel (pas de clé en local). Déployé : Worker `807d4c7b`.

> **16 novembre 2026 (soir, suite) — rythme de publication dans l'atelier.** MOH : « continue à
> améliorer le site ». Première brique de la boucle de publication (le but du produit) : migration
> **0010** (`publie_le` jour AAAA-MM-JJ posé par le Worker au passage à « publie », gardé ensuite,
> corrigeable, effacé si on revient en arrière ; `lien` http(s) seulement, 400 sinon). Bandeau
> « Rythme » en tête de l'atelier (`web/src/lib/rythme.ts`, pur et testé : 12 semaines du lundi,
> série que la semaine en cours ne casse pas, dernière publication, 30 j, rappel de la pièce la plus
> avancée) ; dans une pièce publiée, champs « Publiée le » et « Lien » ; lien ↗ sur la carte.
> 134 tests verts, typecheck propre ; vérifié en local (instance d'essai :8789, phrase générée,
> pièces [ESSAI] supprimées) : grand écran sombre, mobile clair. Déployé : Worker `cb698dbd`.

> **16 novembre 2026 (soir) — onglet Carte : les grands dossiers sur un globe.** MOH a vu un
> globe dans une vidéo X (site d'emploi « Piston ») et le voulait dans le terminal. Site
> introuvable, donc REA (morluto/rea, MCP de rétro-ingénierie) n'a pas pu l'inspecter ; d'après
> l'image : MapLibre GL en projection globe. Ajouté : `maplibre-gl` **6.16.0** (chargé à la
> demande, ~296 ko gzip ; worker copié par Vite via `?url` + `setWorkerUrl`, sinon il est
> introuvable une fois construit), fond **Natural Earth 1:110m** dans `web/public/pays-110m.geojson`
> (54 ko gzip, refait par `web/scripts/pays.ts`), `shared/src/geo.ts` (théâtre, centre, zoom de
> chaque grand dossier ; `acceleration()` = 24 h / moyenne quotidienne 7 j), `jours` (1…30) sur
> `POST /catalogue/comptes`. Écran `/carte` (`g m`, palette, aide, tuile de l'accueil) : teinte =
> volume 7 j, pastille = 24 h, liseré = accélération ≥ 1,5 ; `j`/`k`, `Entrée` chronologie,
> `a` articles, `0` monde. Skills design installés dans `.claude/skills/` (lus avant) :
> emil-design-eng, review-animations, break-ui (Emil Kowalski), web-design-guidelines (Vercel),
> impeccable (son lanceur télécharge un binaire au 1er usage : jamais lancé). 130 tests verts,
> typecheck propre ; vérifié en local (terminal sombre et clair, mobile clair, `Entrée`). Local
> sans articles depuis le 14/11 : pastilles à 0. Déployé ensuite : Worker `d89647bf`.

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
- **Sujets : regroupement par mots, Gemini seulement pour le « neuf »** (un appel plafonné par
  collecte, dans Actions, pas dans le Worker à 10 ms de CPU). Le « neuf » est jugé sur titre +
  extrait, jamais sur le texte intégral. Embeddings Gemini envisagés plus tard pour mieux
  relier FR et EN.
- **Tri géopolitique par Gemini flash-lite, pas par mots-clés** : juger l'importance d'un article
  dépasse les mots-clés ; un appel plafonné par collecte, sur un modèle dont le quota est séparé.
  Masquer, jamais supprimer, et une vue « Écartés » pour contrôler.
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
