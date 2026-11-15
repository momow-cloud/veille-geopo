# HANDOFF — Veille géopolitique

> **Ce fichier est court exprès** : il est relu au début de chaque session (« reprends »).
> Ordre : Prochaine étape, État, Journal (3 dernières notes, la plus récente en haut),
> Décisions, Faits vérifiés. Règles de mise à jour : `CLAUDE.md`, « Reprise de session ».

## Prochaine étape

**Chronologies des grands dossiers + « Ça rappelle… » (15/11, nuit, très très tard)** : **déployé
et poussé** (Worker `e3a95c63`, migration 0006 appliquée en prod : tables `jalons`,
`precedents`, `meta` présentes ; `/grands-dossiers/f-ukraine` répond 200, le bundle servi
contient la page ; `/api/fronts/…/jalons` répond 401 sans session). Le premier passage
`npm run jalons` tournera avec la prochaine collecte planifiée. À faire :
1. sur l'Ukraine, « Proposer les jalons antérieurs » (premier vrai appel Gemini : qualité des
   dates ? jalons inventés ?) ; MOH valide ou corrige ;
2. « Ça rappelle… » sur 2 ou 3 sujets réels (`h` dans le fil) : précédents pertinents ou
   convenus ? régler `promptPrecedents` ;
3. le lendemain, journal de la collecte : ligne « Jalons depuis… » et jalons « veille » créés
   (critères dans `CRITERES_JALON`, `shared/src/prompts.ts`).
Suites possibles : outil MCP `lire_chronologie` ; croisements entre grands dossiers (un sujet
rangé sous deux dossiers) ; courbes d'attention 30/90 j ; échéances à venir ; lecture hebdo.
Décidé sans lui demander (à confirmer) : l'avant-novembre 2026 vient de ses jalons et des
propositions de mémoire de Gemini marquées « à vérifier », **pas** d'API Wikipédia (règle
« RSS seulement » gardée).

**Grands dossiers en cours sur l'accueil (15/11, nuit, très tard)** : **déployé** (Worker
`aec359c3`, le bundle servi contient la rubrique ; pas poussé). Revoir avec lui la liste `FRONTS` (affaires à ajouter ou
retirer, mots-clés trop larges ou trop étroits d'après les comptes 7 j).

**Accueil en blocs + terminal adouci (15/11, nuit, tard)** : **déployé** (Worker `83887ad3`,
`/fil` répond 200, le bundle servi contient l'accueil ; pas poussé). Recueillir l'avis de MOH (blocs qui manquent, ordre, « moins
agressif » suffisant ou à pousser sur le fil terminal lui-même : lignes, contrastes).

**Fil terminal (15/11, nuit, fin) : clic = détail à droite, double-clic / `Entrée` = en grand,
« Voir l'original » au survol** : **déployé** (Worker `ffcf3932`, le bundle servi contient
« Voir l'original » ; pas poussé). MOH l'essaie en prod ; vérifier aussi le thème clair.

**Terminal (15/11, nuit) : défilement réparé et traduction à la demande, déployés** (Worker
`cd5764bd`, migration 0005 appliquée en prod, `/api/traductions` répond 401 sans session ;
pas poussé). MOH essaie `t` sur un article anglais en prod : vérifier la qualité de la traduction (`promptTraduction`) et que le
quota lite tient. Suites possibles du terminal, à voir avec lui.

**Outil MCP `supprimer_dossier` (15/11, nuit) : déployé et poussé** (version Worker `3cb2ccd1`).
Reste à rafraîchir le connecteur `veille` (Réglages → Connecteurs) et ouvrir une nouvelle session.
Ensuite, supprimer le dossier d'essai « [ESSAI] Iran–Golfe… » s'il ne sert plus (ou le garder
comme vrai dossier en resserrant ses mots-clés). `creer_dossier` et `modifier_dossier` sont en
prod et ont servi (dossier d'essai créé le 15/11 au soir). Suite : **créer avec MOH ses 5 à 10
premiers dossiers** par le MCP. Format : titre court ; état des lieux (faits acquis, thèse
provisoire, questions ouvertes, ce qui le ferait changer d'avis) ; 5 à 15 mots-clés FR + EN.
L'état des lieux est **son** texte : Claude le met en forme, ne le rédige pas. Leçon du premier
essai : éviter les mots-clés génériques seuls (« tanker », « pétrolier »). Candidats : Ukraine
négociations ; Chine-États-Unis semi-conducteurs ; mer de Chine du Sud et ASEAN ; RDC-Rwanda ;
Russie sanctions et flotte fantôme, mer Noire ; triangle Trump-Xi-Poutine.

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

> **15 novembre 2026 (nuit, très très tard) — profondeur historique.** Demande de MOH : mieux
> comprendre l'actualité avec du temps long et des liens entre événements. Migration 0006
> (`jalons`, `precedents`, `meta`). **Chronologie** de chaque grand dossier, page
> `/grands-dossiers/:id` (accueil, palette, sujet) : jalons « veille » (script quotidien
> `npm run jalons`, `collector/src/chronologie.ts`, gardé à 20 h d'écart, ajouté aux deux
> workflows), « toi » (saisie), « de mémoire » (Gemini, à vérifier jusqu'à validation).
> **« Ça rappelle… »** en bas du suivi d'un sujet (touche `h`) : précédents, où l'analogie
> casse, place dans la chronologie, analogie piège ; cache en base. Action d'atelier
> « Précédents historiques ». Rattachement sujet → grands dossiers par `frontsDe`
> (`shared/src/catalogue.ts`, même règle que la recherche). Vérifié en local (8788, données
> d'essai retirées ensuite) : frise, étiquettes, « Voir le sujet », `h`, téléphone clair. Pas
> de clé Gemini en local : appels réels non essayés. 116 tests verts, typecheck propre.
> Déployé et poussé avec l'accord de MOH (Worker `e3a95c63`).

> **15 novembre 2026 (nuit, très tard) — grands dossiers en cours.** Demande de MOH : un accès
> aux affaires structurantes qui durent. Nouvelle famille du catalogue `fronts` (« Grands
> dossiers en cours », en tête) : 11 cibles `FRONTS` dans `shared/src/catalogue.ts` avec un
> champ `depuis` (Ukraine, Gaza, Iran, Chine–USA tech/commerce, Taïwan, Russie–OTAN, Soudan,
> RDC, Sahel, Corée du Nord, Birmanie). Sur l'accueil, rubrique juste sous les trois blocs,
> classée par compte 7 j (`/api/catalogue/comptes`) ; un appui ouvre le Catalogue sur la cible,
> période « tout ». Vérifié en local (clair, grand écran) : Ukraine 92 / 7 j, clic → catalogue
> filtré. 107 tests verts (dont la validité FTS des mots-clés). Déployé (Worker `aec359c3`).

> **15 novembre 2026 (nuit, tard) — écran d'accueil en blocs, terminal adouci.** Demande de
> MOH : un accueil où l'on appuie pour aller où l'on veut, et un terminal moins agressif.
> `/` est maintenant `pages/Accueil.tsx` ; le fil passe à **`/fil`** (Coquille, palette, `/`,
> `g f` suivis ; `g h` = accueil). Blocs : Briefing (accroche = 1re ligne, `accrocheBriefing`
> dans `lib/markdown.ts`, testée), À chaud (3 premières affaires de la vue « moment »), Fil du
> jour ; tuiles Régions et Thèmes (compte 24 h de `/api/etat`, un appui = fil remis à zéro puis
> filtré, vue « du jour ») ; Mes dossiers ; Aussi (Dossiers, Catalogue, Atelier, Carnet,
> Sources). Barre du bas du téléphone : Accueil, Fil, Briefing, Dossiers, Atelier (Catalogue et
> Sources sur l'accueil et dans la colonne latérale). Adouci : barre d'état et intitulés du
> fil terminal en casse normale, sans police machine. Vérifié en local : grand écran sombre,
> téléphone clair, clic sur une région → fil filtré (26 articles = compte de la tuile).
> 107 tests verts. Déployé avec l'accord de MOH (Worker `83887ad3`).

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
