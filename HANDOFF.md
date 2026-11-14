# HANDOFF — Veille géopolitique

> **Ce fichier est court exprès** : il est relu au début de chaque session (« reprends »).
> Ordre : Prochaine étape, État, Journal (3 dernières notes, la plus récente en haut),
> Décisions, Faits vérifiés. Règles de mise à jour : `CLAUDE.md`, « Reprise de session ».

## Prochaine étape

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
  (`gemini-3.6-flash`, 350 articles, 0 dossier). 65 tests verts, typecheck propre.
- **Sujets en production** (migration 0002 appliquée, Worker redéployé) : 84 sujets à plusieurs
  articles au 14/11 au soir, 60 premiers apports écrits par Gemini (18 « rien de neuf »,
  4 fusions FR/EN). Correctifs du 14/11 (nuit, suite) en prod via la collecte. 85 tests
  verts, typecheck propre.
- **DNS de la box de MOH** : github.com ne se résout plus par moments. Contournement :
  `git -c "http.curloptResolve=github.com:443:$(dig +short @1.1.1.1 github.com | head -1)" push`,
  et l'API GitHub en `curl --resolve api.github.com:443:<ip>` avec `gh auth token` (gh seul échoue).

## Journal

> **14 novembre 2026 (nuit, suite) — revue du fil, cinq correctifs aux sujets.** Revue des
> 81 sujets multiples en prod (lecture D1). Constats : un « me » parasite en fin du dernier
> apport de chaque sujet (artefact Gemini) ; faux regroupements (paires d'une même source sur des
> mots banals, revues de presse rattachées au plus gros sujet) ; affaires coupées (Nvidia en 4,
> Trump-Xi-Poutine FR/EN en 2) ; neuf parfois anecdotique. Fait (`4c9bb86`) : `estRevueDePresse`
> (motifs de titres, revues seules et rien ne s'y rattache) ; sujet mono-source = 3 mots rares
> ET seuil ; `sujetsVoisins` (mots rares partagés des titres, candidats `meme_que` cités sous
> chaque sujet dans le prompt) ; prompt : détail sans portée = null, `meme_que` étendu à la même
> affaire ; `nettoyerApport` ; plafonds 30 sujets / 100 articles ; alias Italie, Espagne. Banc
> d'essai : rejouer `regrouper` sur un export D1 (95 → 81 sujets, mono-source 23 → 9). Prod :
> 14 « me » retirés et 6 revues de presse détachées en SQL. Collecte lancée à la main : 35
> apports, 30 titres, 1 fusion, pas d'artefact ; 140/179 suites évaluées. Pas de redéploiement
> du Worker (rien côté Worker). 85 tests verts. MOH n'a pas encore relu le fil lui-même.

> **14 novembre 2026 (nuit) — sujets et terminal désencombré, en production.** MOH : le
> terminal est « trop chargé » et les mêmes infos reviennent de plusieurs sources ; il veut ne
> garder que le neuf. Choix validé par question : regroupement gratuit + Gemini plafonné.
> Fait (dans un worktree, l'autre session déployait sur `main`) : `shared/src/sujets.ts`
> (TF-IDF titre ×2, alias FR/EN, mots « maison » d'une source écartés, rattachement au cœur du
> sujet pour éviter la dérive ; réglé sur les 858 articles locaux : 89 sujets multi-articles,
> peu de faux regroupements, FR/EN encore souvent séparés) ; collecteur `regroupement.ts`
> (`npm run sujets`, ajouté aux workflows Collecte et Briefing, `continue-on-error`) ; un appel
> Gemini JSON par collecte (20 sujets, 60 articles max) : apport de chaque nouvel article ou
> null, titre court, fusion des sujets identiques entre langues ; migration 0002 (`sujets`,
> `articles.sujet_id/apport/apport_le`) ; `GET /api/articles` groupé par sujet (sauf favoris et
> `?brut=1`, MCP inchangé), `GET /api/sujets/:id`. Front : une ligne par sujet avec le neuf,
> détail en chronologie (reprises repliées), régions/thèmes repliés, recherche FTS « Même sujet »
> supprimée ; carte mobile avec pastille « N sources » qui ouvre le suivi. Apports de démo
> écrits à la main en local seulement. Fusionné (fast-forward), déployé, poussé. En prod, 1er
> passage : 752 articles rattachés, mais 0 apport lu : Gemini glisse parfois un artefact
> (`{"ref><suppressed due to overlap>"`) qui casse le JSON → lecture tolérante puis
> récupération objet par objet (regex), références `[a12]` retirées, budget de sortie à 32k.
> 4e passage : 60 apports, 14 titres, 4 fusions, qualité bonne à la relecture (détecte aussi les
> désaccords). Ajouté : `HORS_SUJET` détache un article mal regroupé (1 corrigé à la main en prod).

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
