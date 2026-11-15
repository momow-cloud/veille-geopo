# HANDOFF — Veille géopolitique

> **Ce fichier est court exprès** : il est relu au début de chaque session (« reprends »).
> Ordre : Prochaine étape, État, Journal (3 dernières notes, la plus récente en haut),
> Décisions, Faits vérifiés. Règles de mise à jour : `CLAUDE.md`, « Reprise de session ».

## Prochaine étape

**18 nouvelles sources** (15/11, dont 14 via Google News) : en production. Collecte lancée à la
main le 15/11 vers 10 h (run 43702791642) : 54 sources, 1 255 articles, 0 échec depuis GitHub
Actions, tri 200 jugés / 71 écartés, 377 écritures ; toutes « ok » dans `etat_des_sources`.
International Crisis Group est « vide » (0 article sur 7 j, flux direct) : candidat à Google News. Surveiller dans l'onglet Sources si Google limite les requêtes depuis GitHub Actions,
et dans « Écartés » si le tri sur titre seul tient avec AP. Si AP noie le fil, le retirer.

**Catalogue et repli de la colonne droite** (15/11) : **en ligne et poussés** (`25956df`,
version Worker `7d266ba6`). MOH l'essaie : cibles qui manquent, mots-clés
trop larges (comptes 7 j anormalement hauts : « Défense », « Commerce » ?), réglage dans
`shared/src/catalogue.ts`. Idée suivante possible : compteurs du catalogue en « nouveaux 24 h ».

**Tri géopolitique en ligne** (déployé, poussé, deux collectes lancées à la main le 14/11).
Le reste des ~750 articles non triés se trie à 200 par collecte (quelques heures). MOH relit la
vue « Écartés » ; cas limites connus : visite du pape au Pérou (écartée en FR, gardée en EN),
Eurovision sous angle géopolitique, Oscars/Palestine, procès Zecler. Réglage : `promptTri`.
Toujours en attente : sujets liés en prod après collecte, relecture de « Du moment ».

**Déploiement fait** (dépôt, D1, Worker, secrets, collecte, briefing). Suite, avec MOH :

0. **Sujets : MOH doit relire le fil lui-même** (Claude a fait une revue et corrigé cinq points
   le 14/11). À surveiller : les fusions (`meme_que` + « sujets proches ») prennent-elles
   enfin Nvidia, Trump-Xi-Poutine, pape FR/EN ? Sinon, fusion déterministe quand les voisins
   partagent 3 mots rares. Banc d'essai : export D1 + `regrouper` (voir journal). Le plafond
   de 30 sujets par passage limite plus que celui de 100 articles.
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
  (`gemini-3.6-flash`, 350 articles, 0 dossier). 65 tests verts, typecheck propre (89 au 14/11 au soir).
- **Sujets en production** (migration 0002 appliquée, Worker redéployé) : 84 sujets à plusieurs
  articles au 14/11 au soir, 60 premiers apports écrits par Gemini (18 « rien de neuf »,
  4 fusions FR/EN). Correctifs du 14/11 (nuit, suite) en prod via la collecte. 85 tests
  verts, typecheck propre.
- **DNS de la box de MOH** : github.com ne se résout plus par moments. Contournement :
  `git -c "http.curloptResolve=github.com:443:$(dig +short @1.1.1.1 github.com | head -1)" push`,
  et l'API GitHub en `curl --resolve api.github.com:443:<ip>` avec `gh auth token` (gh seul échoue).

## Journal

> **15 novembre 2026 (suite) — sources via Google News, inspirées de World Monitor.** MOH a
> demandé ce qui existe déjà : World Monitor (koala73/worldmonitor, AGPL-3.0, très suivi) est le plus
> proche (tableau de bord de crises, carte, ~700 flux). Son MCP et son API exigent une clé « pro » :
> non retenus. Son code n'est pas repris (licence AGPL, architecture sans rapport). Idée reprise :
> les recherches RSS Google News `site:…` pour les sites sans flux. Collecteur : `estGoogleNews`,
> `nettoyerTitreGoogleNews` (retire « - Éditeur »), pas d'extrait (la description ne contient que
> le titre). 14 sources Google News (Reuters World et Business, AP, Chatham House, ECFR, ISW,
> Brookings, Carnegie, CSIS, RUSI, FPRI, IFRI, FRS, Arctic Today) et 4 RSS directes (Responsible
> Statecraft, Jamestown, InSight Crime, AIEA) : 54 sources, collecte à sec 1 264 articles, 0 échec.
> AP est bruyant (actualité américaine) : c'est au tri de filtrer. Les think tanks sont gardés
> d'office (un « mug Chatham House » passera). Rien à déployer côté Worker : le collecteur lit
> `sources.yaml` depuis le dépôt. Idées notées, non faites : un niveau de fiabilité par source,
> un baromètre des tensions bilatérales par GDELT (API de données, pas RSS : à décider avec MOH).

> **15 novembre 2026 — colonne de droite repliable, onglet Catalogue.** Demande de MOH : pouvoir
> réduire la partie droite du fil, et un onglet « catalogue / recherche » pour cibler des sujets
> (régions, pays, économie, écologie…) proches de la géopolitique et de la géoéconomie. Fait :
> repli du détail dans le fil terminal (touche `p`, icône ; mémorisé, store `useMiseEnPage`).
> Catalogue : `shared/src/catalogue.ts` (~100 cibles en 10 familles, mots-clés FR + EN, mots
> courts entre guillemets pour éviter les préfixes parasites : « ble », « inde », « ai »…),
> `filtresSelection` (OU dans une famille, ET entre familles) ; API : filtre `mots` répétable
> (`mots=a|b&mots=c`, groupes passés à `requeteMotsCles`) et `POST /api/catalogue/comptes`
> (volume 7 j par cible, un `db.batch`). Page `/catalogue` (`g c`, onglet mobile et latéral,
> palette « Viser une cible ») : cibles avec comptes, recherche dans libellés et mots-clés,
> période 24 h / tout (`t`), cibles perso locales (`+`), « Suivre en dossier » (crée un dossier
> avec les mots-clés, 30 max). Vérifié au navigateur sur la base locale : 1440 px sombre
> (Chine ou Taïwan ET Semi-conducteurs → Nvidia, TSMC, Huawei), mobile clair, console propre.
> Non testé : « Suivre en dossier » et la création de cible perso au clic. 97 tests verts.
> **Déployé et poussé le 15/11** : `/catalogue` servi en prod, nouveau bundle, route de comptage
> présente (401 sans session) ; non essayé connecté en prod.

> **14 novembre 2026 (nuit, tard) — tri géopolitique.** MOH : enlever faits divers et tout ce qui
> n'a pas de portée géopolitique. « Aucun thème détecté » ne convient pas (sur 625 articles de
> médias locaux, 270 sans thème, dont Ukraine, Haïti/Bukele, sécurité européenne), et les
> mots-clés ne jugent pas l'importance. Choix : Gemini **flash-lite** (quota séparé), un appel par
> collecte, 200 articles max (titre + 220 caractères), médias seulement (revues, think tanks,
> institutions gardés d'office), « dans le doute, garde », réponse = liste des seuls écartés ;
> illisible → rien décidé. Migration 0004 `articles.hors_champ` (NULL non trié, 0, 1) ; le tri
> passe dans `regroupement.ts` avant `planifier` (les écartés ne forment plus de sujets) ;
> masqués partout (`VISIBLE` dans `worker/src/db/articles.ts`, compteurs de `/etat`, briefing, MCP
> via `listerArticles`) sauf favoris ; vue « Écartés » (`?ecartes=1`, panneau gauche, filtres
> mobile, palette) ; `ecartes24h`. Pas de clé Gemini en local : qualité du tri **non vérifiée**,
> affichage vérifié avec des verdicts simulés. **Suite (déployé)** : 1re collecte, 94/200 écartés,
> trop sévère (Nvidia, TSMC, Reko Diq, yen, Brexit, manifestations Portugal) ; consignes
> resserrées (listes ÉCARTE / GARDE explicites, même verdict quelle que soit la langue), 94
> verdicts remis à NULL en prod, 2e collecte : 62/200 écartés, liste propre. Incident : un `document.cookie` de test posé par
> erreur dans l'onglet prod du navigateur intégré (pas de session prod dans ce panneau, donc
> aucun effet) ; retiré aussitôt. Toujours viser l'onglet `seed` par `tabId`. 94 tests verts.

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
