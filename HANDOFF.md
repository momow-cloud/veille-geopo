# HANDOFF — Veille géopolitique

> **Ce fichier est court exprès** : il est relu au début de chaque session (« reprends »).
> Ordre : Prochaine étape, État, Journal (3 dernières notes, la plus récente en haut),
> Décisions, Faits vérifiés. Règles de mise à jour : `CLAUDE.md`, « Reprise de session ».

## Prochaine étape

**Outils MCP `creer_dossier` et `modifier_dossier` (15/11, soir) : déployés** par MOH depuis
sa machine, puis redéployés depuis `main` à jour (version Worker `d1f6c7b2`, 15/11 soir ; le
bundle contient bien les deux outils). Pas encore appelés en prod : après relance de Claude
Desktop (⌘Q), le connecteur `veille` montrait encore 7 outils, liste en cache côté claude.ai.
Rafraîchir le connecteur (Réglages → Connecteurs) puis ouvrir une nouvelle session. Premier
dossier à créer : « [ESSAI] Iran–Golfe : détroits et bases américaines » (texte fourni par MOH).
Ensuite : **créer avec
lui ses 5 à 10 premiers dossiers** par le MCP. Format demandé à MOH : titre court ; état des
lieux (faits acquis, thèse provisoire, questions ouvertes, ce qui le ferait changer d'avis) ;
5 à 15 mots-clés FR + EN (sinon Claude les propose, il valide). L'état des lieux est **son**
texte : Claude le met en forme, ne le rédige pas. Candidats proposés : Ukraine négociations ;
Iran-Golfe (Ormuz, Bahreïn, Houthis) ; Chine-États-Unis semi-conducteurs ; mer de Chine du Sud
et ASEAN ; RDC-Rwanda ; Russie sanctions et flotte fantôme, mer Noire ; triangle Trump-Xi-Poutine.
Calibrer sur un premier dossier avant de faire les autres.

**Rattrapage du briefing (15/11) : en ligne et poussé** (Worker `2ad895c8`). Vérifié en prod :
la collecte lancée à 18 h 49 UTC finit par « Pas de briefing : briefing du 2026-11-15 déjà
fait ». Le cron Briefing n'avait pas sauté mais tourné avec 7 h 30 de retard (12 h 49 UTC) ;
le planifié passe donc lui aussi `--si-absent` pour ne pas écraser un rattrapage. Le chemin
« rattrapage réel » (briefing absent après 6 h) n'a pas encore servi : à constater un matin
où le cron traîne (journal de la collecte de ~7 h 17 Paris).

**18 nouvelles sources** (15/11, dont 14 via Google News) : en production. Collecte lancée à la
main le 15/11 vers 10 h (run 43702791642) : 54 sources, 1 255 articles, 0 échec depuis GitHub
Actions, tri 200 jugés / 71 écartés, 377 écritures ; toutes « ok » dans `etat_des_sources`.
International Crisis Group (flux direct figé depuis le 30/10) passé par Google News le 15/11. Surveiller dans l'onglet Sources si Google limite les requêtes depuis GitHub Actions,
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

> **15 novembre 2026 (soir) — le MCP crée et modifie les dossiers.** « Reprends » : prod saine
> par le MCP (54 sources ok, briefing du 15/11 fait, **0 dossier**) ; le `curl` direct au Worker
> est refusé par le réseau du conteneur cloud, le MCP sert de vérification. Ajout dans
> `worker/src/mcp.ts` : `creer_dossier` (refuse un titre déjà pris, renvoie l'id existant) et
> `modifier_dossier` (champs partiels, `ajouter_mots_cles` / `retirer_mots_cles` sans doublon,
> insensibles à la casse, `actif:false` pour la mise en sommeil ; validation par `dossierSchema`).
> Pas d'outil de suppression, exprès. Correctif au passage : `heureParis` lisait NaN sous Node 22
> (ICU écrit « 06 h ») ; passe par `formatToParts` + `hourCycle: 'h23'`. 102 tests verts.

> **15 novembre 2026 (fin de matinée) — rattrapage du briefing.** « Reprends et améliore ».
> Constat à 11 h par le MCP : aucun briefing du 15/11 ; `gh run list` : le cron Briefing de
> 5 h 20 UTC n'avait pas démarré, et la collecte « toutes les 2 h » n'a tourné
> qu'à 1 h 55 et 9 h 25 UTC en planifié. Correctif : `collector/src/creneau.ts`
> (`raisonDeSauter` : déjà fait, avant 6 h Paris, ou Worker sans le champ), option
> `briefing --si-absent`, étape ajoutée en fin de `collecte.yml` (continue-on-error), champ
> `dernierBriefing` dans `contexteBriefing`. 101 tests verts, typecheck propre. Déployé et
> poussé avec l'accord de MOH ; en fait le cron n'avait pas sauté mais démarré à 12 h 49 UTC
> (briefing du 15/11 bon, `gemini-3.8-flash`), d'où `--si-absent` aussi sur le planifié.
> Les liens Reuters du briefing pointent vers news.google.com (redirection) : acceptable. Crisis Group : la prod lit encore
> le flux direct (« vide ») jusqu'à la prochaine collecte après le commit `2350437`, normal.
> 0 dossier en prod : le briefing reste générique tant que l'étape « dossiers » n'est pas faite.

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
