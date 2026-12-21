# HANDOFF — Veille géopolitique

> **Ce fichier est court exprès** : il est relu au début de chaque session (« reprends »).
> Ordre : Prochaine étape, État, Journal (3 dernières notes, la plus récente en haut),
> Décisions, Faits vérifiés. Règles de mise à jour : `CLAUDE.md`, « Reprise de session ».

## Prochaine étape

**1. Suivre les liens Google News (correctif du 21/12).** Dans le journal d'une collecte : « N lien(s) Google News
remplacé(s) » et « Google freine (… 429) … pause de 45 s ». Le 21/12 avant correctif : 429 dans 6 collectes sur 8 (0 à 37 liens),
713 liens en attente sur 3 jours. Si N ne dépasse pas ~40 malgré les pauses, elles ne servent à rien : faire plutôt un second passage en fin
de collecte. Compter le retard : `SELECT COUNT(*) FROM articles WHERE url LIKE 'https://news.google.com/%' AND publie_le >
datetime('now','-3 days')`. Au briefing suivant : « Liens Google News cités : N décodé(s) sur M », et aucun `news.google.com` dans le texte.
Vérifier aussi que `jamestown` est revenu en « ok » (`etat_des_sources`).

**2. Le vrai blocage, inchangé : 0 dossier** (vérifié le 21/12). Sans dossier, le briefing ne peut pas donner le delta par rapport à
ce que MOH sait. Commencer par **l'Ukraine** (`front_id` = `f-ukraine`), feuille « Nouveau dossier, pas à pas » ou MCP : état des lieux
passé à la grille, thèse, 3 à 5 indicateurs, 5 à 15 mots-clés FR + EN. C'est **son** texte : Claude pose les questions et met
en forme, ne rédige pas. Le lendemain, juger le briefing avec lui et régler `shared/src/prompts.ts`. Puis 4 à 7 autres dossiers.

**3. À juger par MOH quand l'occasion se présente** : première synthèse de la semaine des visiteurs ; jalons « majeurs » des chronologies
(5 encore « à vérifier ») ; `POINTS_CHAUDS` et lieux de la carte ; avis utile / inutile (dès une dizaine de négatifs, corriger les prompts dessus).

**Rappels** : dépôt **public** depuis le 18/12 (minutes Actions illimitées), ne jamais rien committer de secret ; Firecrawl cloud : pas de
carte (0 €) ; ne jamais lire le terminal de MOH après une génération de secret (`wrangler secret list` / `gh secret list`, noms seulement) ;
hors de `worker/`, wrangler demande `--name veille-geopo` ; MOH tape lui-même sa phrase de connexion ; quota D1 de 5 M lignes lues par jour
commun avec `veille-ecofi`. Le détail des étapes passées (déploiements du 16/11 au 15/12, à vérifier, à juger) est dans `HANDOFF-archive.md`,
« Ancienne section Prochaine étape ».

## État (23/11/2026)

- **Machine de MOH : un PC Windows** depuis le 22/11, **Mac nettoyé** le 23/11 (dépôt cloné dans
  `C:\Users\ouakl\agent géopo` — pas `transfert-veille\projet`, simple copie du zip —, 4 secrets dans `worker/.dev.vars`,
  `gh` sur le compte momow-cloud, connecteur MCP `veille` branché, wrangler connecté au bon compte
  Cloudflare). **Firecrawl Local installé** (22/11, `~/firecrawl`, Docker Desktop + WSL2 ; détail : Journal
  du 22/11 après-midi). Démarrer : Docker Desktop, puis `docker compose up -d` dans `~/firecrawl`.
  `fiches-bpifrance.html` copié à la racine (non suivi). Contournement DNS : `dig` absent sous Windows,
  `Resolve-DnsName github.com -Server 1.1.1.1`. Connexion sur `localhost:8787` vérifiée le 22/11 (admin « MOH ») : la
  phrase locale est celle de `worker/.dev.vars`, **différente** de celle de la prod.
- **En ligne : https://veille-geopo.moh-geopo.workers.dev** (sous-domaine `moh-geopo` du compte
  Cloudflare). D1 `veille` (WEUR, id dans `worker/wrangler.jsonc`), migrations 0001 à 0006
  appliquées. Worker `39b870ab` (01/12, aide de recherche), Worker `7c4b77ae` (01/12, citations compactées), Worker `c023540c` (01/12, contexte du briefing à 1 000 articles), Worker `f075afb7` (17/11, page d'un grand dossier en onglets), migrations jusqu’à 0015 en prod, Worker `6a8c1fb7` (17/11, comptes), Worker `bf3dd06e` (17/11, collecte Google News / état « limitée »), Worker `240014ce` (17/11, secours maxSortie), Worker `29855d02` (17/11, cron du Worker), `main` poussée. **0 dossier, 0 note** au 15/11 au soir.
- Dépôt privé **momow-cloud/veille-geopo** (compte `gh` : momow-cloud), `main` poussée.
- Secrets Worker : `APP_PASSPHRASE`, `SESSION_SECRET`, `INGEST_TOKEN`, `MCP_TOKEN`. `GEMINI_API_KEY`. Secrets
  GitHub : `VEILLE_API_URL`, `VEILLE_INGEST_TOKEN`, `GEMINI_API_KEY`. `SESSION_SECRET` et `INGEST_TOKEN` générés par Claude sans affichage :
  personne ne les connaît, il suffit d'en régénérer si besoin.
- **MCP branché** dans Claude Desktop (connecteur `veille`, URL `/mcp/<jeton>`), appel réel OK.
  `MCP_TOKEN` régénéré par Claude sans affichage, copié dans le presse-papiers de MOH.
- Prod : 1re collecte 854 articles (40 sources, 0 échec), 1er briefing réel OK
  (`gemini-3.6-flash`, 350 articles, 0 dossier ; celui du 15/11 est passé en `gemini-3.8-flash`). 189 tests verts au 22/11, typecheck propre.
- **Sujets en production** (migration 0002 appliquée, Worker redéployé) : 84 sujets à plusieurs
  articles au 14/11 au soir, 60 premiers apports écrits par Gemini (18 « rien de neuf »,
  4 fusions FR/EN). Correctifs du 14/11 (nuit, suite) en prod via la collecte. 85 tests
  verts, typecheck propre.
- **DNS de la box de MOH** : github.com ne se résout plus par moments. Contournement :
  `git -c "http.curloptResolve=github.com:443:$(dig +short @1.1.1.1 github.com | head -1)" push`,
  et l'API GitHub en `curl --resolve api.github.com:443:<ip>` avec `gh auth token` (gh seul échoue).

## Journal

> **21 décembre 2026 (après-midi) — liens Google News freinés, Jamestown réparé.** « Aucun 429 » n'a tenu qu'une collecte : 429 dans 6 des 8 suivantes, 713 liens en attente, et un lien illisible figé dans le briefing du 21/12. Le collecteur passe à 80 liens par collecte et, sur un 429, souffle 45 s puis retente (deux pauses au plus) ; le briefing décode les liens qu'il cite avant d'être enregistré (`decoderLiensDuTexte`). Jamestown (403 depuis le 15/12, 75 échecs) passe par Google News : 25 articles à l'essai à sec, 3 liens décodés sur 3 en réel. 213 tests. Rien à déployer (collecteur et `config/` seulement) : actif dès que `main` est poussée. **Effet des pauses pas encore vu sur GitHub Actions.** HANDOFF allégé, ancien contenu dans l'archive.

> **21 décembre 2026 (nuit) — liens Google News décodés sur GitHub Actions.** Les deux commits de la lecture dans l’affaire étaient restés en local : poussés. Collecte de 00 h 17 UTC (run 50699883134) : 40 liens remplacés, aucun 429. Vérifié par `rechercher_articles` (MCP) : 0 lien Google News sur les 100 derniers articles, Reuters et AP sur `reuters.com` et `apnews.com`.

> **21 décembre 2026 — un article d’une affaire se lit dans le panneau.** Demande de MOH : dans la chronologie d’une affaire (panneau de droite, feuille du téléphone, grand dossier), un appui sur le titre d’un article ouvrait le site ; il ouvre maintenant le texte sur place (`LectureDansSujet` dans `web/src/components/Sujet.tsx`, même `TexteArticle` que pour un article seul), avec « Retour au sujet » et « Voir l’original » toujours visible. Le lien externe au survol reste. 211 tests ; vérifié en local sur une affaire de test (grand écran sombre, téléphone clair). Déployé (Worker `ff953f35`), bundle servi vérifié (« Retour au sujet »).

## Décisions (et pourquoi)

- **Briefing par mail par le Gmail de MOH, envoyé par le Worker** (05/12) : Brevo d'abord retenu, puis écarté par MOH
  (inscription : entreprise, adresse, téléphone). Gmail : aucun compte à créer, ~500/jour, mot de passe d'application ; prix :
  les abonnés voient son adresse. Resend exigerait un domaine ; l'envoi natif de Cloudflare ne va qu'à des adresses vérifiées.
  Double opt-in et désinscription en un clic (RGPD, exigences de Gmail). Abonnement lié à un compte, pas d'inscription publique.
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
- **Secours de Gemini = Cloudflare Workers AI** : déjà dans le compte gratuit, sans carte ni
  nouveau secret ; le collecteur y passe par le Worker. GitHub Models fermé (30/07/2026).
  DeepSeek écarté le 14/12 : payant chez Cloudflare comme en direct.
- **Export neutre en Markdown** tant que le canal de publication n'est pas choisi.
- **Comptes sans nom d'utilisateur, phrase → compte** (17/11) : demandé par MOH (« diffère selon le mot de
  passe écrit »). Empreinte HMAC déterministe plutôt que PBKDF2 : il faut retrouver le compte sans nom, et
  le Worker gratuit n'a que 10 ms de CPU ; la force brute reste bornée à 10 essais/h/IP.
- **Pas de scraping dans l'outil, même à la demande** (18/11) : l'outil a des membres et des visiteurs, donc
  du texte scrapé affiché ou résumé chez eux serait de la redistribution ; GitHub Actions et le Worker sont
  souvent bloqués ; un sélecteur par site casse sans prévenir. Pour lire un article en entier, MOH utilise
  Firecrawl Local (Docker sur son PC Windows depuis le 22/11) en MCP dans Claude, à côté du MCP de la veille : texte lu puis jeté.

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
