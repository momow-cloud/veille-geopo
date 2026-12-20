# Veille géopolitique

Outil de veille personnel : un fil d'actualité géopolitique unifié (54 sources RSS), un briefing quotidien rédigé par IA qui ne te donne que **ce qui a changé** par rapport à ce que tu sais déjà, des dossiers suivis, un atelier pour préparer tes analyses, et un serveur MCP pour que Claude ou Hermes Agent puissent fouiller ta base et y écrire des notes.

Coût : **0 €**, sans carte bancaire (GitHub, Cloudflare Workers + D1, Gemini via Google AI Studio).

---

## Sommaire

1. [Comment c'est construit](#1-comment-cest-construit)
2. [Essayer en local](#2-essayer-en-local)
3. [Déployer, pas à pas](#3-déployer-pas-à-pas)
4. [Installer l'app sur téléphone et ordinateur](#4-installer-lapp-sur-téléphone-et-ordinateur)
5. [Brancher Claude ou Hermes Agent (MCP)](#5-brancher-claude-ou-hermes-agent-mcp)
6. [Utilisation au quotidien](#6-utilisation-au-quotidien)
7. [Faire évoluer le projet](#7-faire-évoluer-le-projet)
8. [Sécurité, droits d'auteur, limites](#8-sécurité-droits-dauteur-limites)

---

## 1. Comment c'est construit

```
            toutes les 2 h                          ┌───────────────────────────────┐
 GitHub Actions ─────────────► flux RSS             │  Cloudflare Worker            │
 (dépôt privé)   collecte, tri, extraits ─────────► │  • API privée (/api)          │
                 POST /api/ingest (jeton)           │  • base D1 (SQLite + FTS5)    │
                                                    │  • serveur MCP (/mcp)         │
 chaque matin    lit le contexte, appelle Gemini    │  • sert la PWA (web/dist)     │
 GitHub Actions ─────────────────────────────────►  └──────────────┬────────────────┘
                 POST /api/ingest/briefing                         │
                                                     téléphone, PC, Mac (PWA)
                                                     Claude, Hermes (MCP)
```

| Dossier | Rôle |
|---|---|
| `config/sources.yaml` | La liste des sources. C'est le fichier que tu modifieras le plus. |
| `shared/` | Modèle de données (zod), classement par région/thème, consignes envoyées à l'IA, client Gemini. Partagé par tout le reste. |
| `collector/` | Scripts Node exécutés par GitHub Actions : collecte RSS (`main.ts`), regroupement en sujets (`regroupement.ts`), briefing (`briefing.ts`) et jalons des grands dossiers (`chronologie.ts`). |
| `worker/` | Le Worker Cloudflare : API, authentification, base D1, serveur MCP. |
| `web/` | La PWA : React 19, Vite, Tailwind 4. |
| `.github/workflows/` | Collecte (toutes les 2 h), briefing (chaque matin), tests (à chaque push). |

**Pourquoi la collecte n'est pas dans Cloudflare ?** Le plan gratuit des Workers limite le temps de calcul à 10 ms par exécution et à 50 requêtes sortantes. Analyser 40 flux XML n'y tient pas de façon fiable. GitHub Actions n'a pas ces limites, et un dépôt **privé** dispose de 2 000 minutes gratuites par mois. Une collecte prend moins d'une minute, toutes les 2 h : environ 400 minutes par mois. La désactivation automatique au bout de 60 jours sans activité ne concerne que les dépôts publics.

**Pourquoi pas d'IA pour classer les articles ?** Le classement par région et par thème se fait par mots-clés (`shared/src/taxonomie.ts`). C'est gratuit, instantané et prévisible, et ça laisse le quota Gemini (non publié, bas) au briefing et à l'atelier.

---

## 2. Essayer en local

Prérequis : **Node.js 24 ou plus** ([nodejs.org](https://nodejs.org)) et git.

```bash
npm install
```

Crée le fichier des secrets locaux à partir du modèle, puis remplace les valeurs :

```bash
cp worker/.dev.vars.exemple worker/.dev.vars
```

Construis le front et lance le Worker local (base D1 locale incluse) :

```bash
npm run dev
```

L'app est sur http://localhost:8787, avec la phrase de passe de `worker/.dev.vars`. Pour la remplir avec de vrais articles, ouvre un second terminal :

```bash
VEILLE_API_URL=http://localhost:8787 VEILLE_INGEST_TOKEN=<INGEST_TOKEN de .dev.vars> npm run collecter
```

Pour un essai de collecte sans rien envoyer :

```bash
npm run collecter -- --a-sec
```

Pour travailler sur l'interface avec rechargement instantané, garde `npm run dev` lancé et ouvre en plus `npm run dev:web` (http://localhost:5173, l'API passe par le Worker local).

Tests et vérification des types :

```bash
npm test
```

```bash
npm run typecheck
```

---

## 3. Déployer, pas à pas

Compte environ 30 minutes la première fois. Aucune étape ne demande de carte bancaire.

### 3.1 Générer quatre secrets

Tu as besoin de trois longues chaînes aléatoires et d'une phrase de passe. Pour chaque chaîne, lance cette commande et garde le résultat dans ton gestionnaire de mots de passe :

```bash
node -e "console.log(crypto.randomBytes(32).toString('base64url'))"
```

| Nom | À quoi il sert |
|---|---|
| `APP_PASSPHRASE` | Ta phrase de passe (compte administrateur). Choisis-la longue (12 caractères minimum, idéalement une phrase). Les phrases des membres et des visiteurs se créent ensuite dans l'app, page **Comptes**. |
| `SESSION_SECRET` | Signe les cookies de connexion et les empreintes des phrases des membres. Chaîne aléatoire. **Le changer invalide toutes les sessions et toutes les phrases des membres et visiteurs** (à recréer dans Comptes). |
| `INGEST_TOKEN` | Autorise GitHub Actions à écrire dans ta base. Chaîne aléatoire. |
| `MCP_TOKEN` | Autorise Claude, Hermes et les autres clients MCP. Chaîne aléatoire. |

### 3.2 Créer le dépôt GitHub (privé)

1. Sur [github.com/new](https://github.com/new), crée un dépôt, par exemple `veille-geopo`, en cochant **Private**. Ne coche aucune option d'initialisation.
2. Dans ce dossier, envoie le code (remplace `<toi>` par ton identifiant GitHub) :

```bash
git add -A && git commit -m "Veille géopolitique v1"
```

```bash
git branch -M main && git remote add origin git@github.com:<toi>/veille-geopo.git && git push -u origin main
```

Les secrets ne partent pas : `worker/.dev.vars` est exclu par `.gitignore`.

### 3.3 Cloudflare : compte, base de données, Worker

1. Crée un compte gratuit sur [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up). Aucune carte n'est demandée pour Workers et D1.
2. Connecte l'outil en ligne de commande à ton compte (une page s'ouvre dans le navigateur) :

```bash
npx wrangler login
```

3. Crée la base de données :

```bash
npx wrangler d1 create veille
```

La commande affiche un `database_id`. Copie-le dans `worker/wrangler.jsonc`, à la place de `00000000-0000-0000-0000-000000000000`.

4. Enregistre les secrets dans Cloudflare. Chaque commande te demande la valeur :

```bash
cd worker && npx wrangler secret put APP_PASSPHRASE
```

```bash
npx wrangler secret put SESSION_SECRET
```

```bash
npx wrangler secret put INGEST_TOKEN
```

```bash
npx wrangler secret put MCP_TOKEN
```

Si `wrangler` répond que le Worker n'existe pas encore, accepte de le créer.

5. Déploie, depuis la racine du projet :

```bash
cd .. && npm run deployer
```

Cette commande construit le front, crée les tables dans D1 et publie le Worker. Elle affiche l'adresse de l'app, du type `https://veille-geopo.<ton-sous-domaine>.workers.dev`. Ouvre-la et connecte-toi avec ta phrase de passe.

Relance `npm run deployer` à chaque modification du code du Worker ou du front.

### 3.4 Clé Gemini (gratuite)

1. Va sur [aistudio.google.com](https://aistudio.google.com), connecte-toi avec un compte Google, puis **Get API key** et **Create API key**. N'active pas la facturation.
2. Donne-la au Worker, pour l'atelier :

```bash
cd worker && npx wrangler secret put GEMINI_API_KEY
```

3. Garde-la sous la main pour GitHub (étape suivante), pour le briefing.

Quotas : Google ne publie plus de chiffres pour le palier gratuit. Les tiens sont visibles dans AI Studio, à la rubrique *Rate limits*. Le code essaie les modèles dans l'ordre de `GEMINI_MODELS` (`worker/wrangler.jsonc`) et passe au suivant quand l'un est saturé. Comme tu es en France, Google applique à tes données les conditions de l'offre payante : elles ne servent pas à entraîner ses modèles.

**Secours quand Gemini est saturé** : constaté le 16/11/2026, la limite gratuite est de 20 requêtes par jour et par modèle *flash*. Quand tous les modèles de la liste échouent (quota, surcharge), l'appel passe à **Cloudflare Workers AI** (Mistral Small 3.1, `MODELE_SECOURS` dans `shared/src/gemini.ts`), inclus dans le compte Cloudflare gratuit : 10 000 « neurones » par jour, soit une vingtaine de gros appels, remis à zéro à minuit UTC, sans carte. Rien à configurer : le Worker y accède par sa liaison `AI` (`worker/wrangler.jsonc`), et le collecteur passe par le Worker (`/api/ingest/ia`, même jeton que l'ingestion). Le nom du modèle qui a répondu apparaît dans les logs (`workers-ai/mistral-small-3.1`). Pas de secours pour les fiches risque pays (PDF) : Gemini seulement. Si le secours échoue aussi, le collecteur fait son second tour Gemini après une minute, comme avant.

### 3.5 Secrets GitHub et première collecte

Sur GitHub, dans ton dépôt : **Settings**, **Secrets and variables**, **Actions**, **New repository secret**. Crée ces trois secrets :

| Secret | Valeur |
|---|---|
| `VEILLE_API_URL` | L'adresse du Worker, sans slash final (`https://veille-geopo.xxx.workers.dev`) |
| `VEILLE_INGEST_TOKEN` | La même valeur que `INGEST_TOKEN` |
| `GEMINI_API_KEY` | Ta clé Gemini |

Facultatif : dans l'onglet **Variables**, une variable `GEMINI_MODELS` (par exemple `gemini-3.8-flash,gemini-3.5-flash-lite`) remplace la liste de modèles du briefing sans toucher au code.

Lance ensuite la première collecte : onglet **Actions**, workflow **Collecte**, **Run workflow**. Au bout d'une minute environ, le fil se remplit et l'onglet **Sources** de l'app montre l'état de chaque source. Tu peux lancer **Briefing** de la même façon pour ne pas attendre le lendemain matin.

Ensuite, tout est automatique : la collecte tourne toutes les 2 h, le briefing chaque matin vers 6 h 20 (heure de Paris, 7 h 20 l'été). GitHub retarde parfois un cron de plusieurs heures : la collecte suivante rattrape alors le briefing du jour s'il manque (après 6 h). Lancer **Briefing** à la main le refait et remplace celui du jour.

### 3.6 Horloge fiable : le Worker lance les workflows

Les cron de GitHub Actions sautent parfois des passages entiers (le 17/11/2026 : briefing jamais parti, collectes de la nuit sautées). Les cron d'un Worker Cloudflare, eux, sont tenus et gratuits. Le Worker déclenche donc lui-même **Collecte** (toutes les 2 h, à la 17e minute) et **Briefing** (5 h 20 UTC), par l'API GitHub. Il lui faut un jeton GitHub :

1. Sur GitHub : photo de profil, **Settings**, **Developer settings**, **Personal access tokens**, **Fine-grained tokens**, **Generate new token**. Propriétaire : celui du dépôt. **Repository access** : *Only select repositories*, ce dépôt seul. **Permissions** : *Actions* en **Read and write** (rien d'autre). Expiration : un an au plus, note la date.
2. Pose-le dans le Worker (colle-le quand on te le demande) :

```bash
cd worker && npx wrangler secret put GITHUB_DISPATCH_TOKEN
```

3. Le nom du dépôt est dans `worker/wrangler.jsonc` (`GITHUB_DEPOT`) : change-le si ton dépôt s'appelle autrement, puis `npm run deployer`.
4. Quand une collecte lancée par le Worker est apparue dans l'onglet **Actions** (événement *workflow_dispatch* à h:17), coupe le cron de GitHub pour éviter les doublons : **Settings**, **Secrets and variables**, **Actions**, onglet **Variables**, **New repository variable** `HORLOGE` = `worker`. Pour revenir au cron de GitHub, supprime la variable.

Si le jeton expire, le Worker n'arrive plus à lancer les workflows (l'erreur est dans les logs du Worker, `npx wrangler tail`) : supprime `HORLOGE` le temps d'en refaire un.

### 3.7 Le briefing par mail (facultatif, par ton Gmail)

Chacun peut recevoir le briefing chaque matin : bloc **Par mail** en bas de la page Briefing, adresse confirmée par un lien, désinscription en un clic dans chaque mail. L'abonnement est **par adresse** : plusieurs personnes peuvent s'inscrire depuis le compte visiteur partagé, et aucune ne voit les adresses des autres (un visiteur ne voit que le formulaire, se désinscrit par le lien de ses mails). Une adresse inscrite depuis un compte visiteur reçoit la version sans tes dossiers ; depuis ton compte ou celui d'un membre, la version commune. La page **Comptes** donne le nombre d'abonnés par compte, jamais les adresses. Le Worker envoie dès que le collecteur dépose le briefing du jour, une seule fois par compte et par jour, depuis ton adresse Gmail (serveur SMTP de Google). Sans configuration, le bloc n'apparaît pas.

1. Sur ton compte Google : **Sécurité**, active la **validation en deux étapes** si ce n'est pas fait.
2. Puis [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) : crée un mot de passe d'application (nom : « Veille »). Google affiche 16 lettres, une seule fois.
3. Pose l'adresse et ce mot de passe dans le Worker (colle chaque valeur quand on te la demande), puis déploie :

```bash
cd worker && npx wrangler secret put GMAIL_ADRESSE
npx wrangler secret put GMAIL_MOT_DE_PASSE
cd .. && npm run deployer
```

Facultatif : le nom affiché de l'expéditeur, dans `vars` de `worker/wrangler.jsonc` (`"COURRIEL_NOM": "Veille géopolitique"`, valeur par défaut).

Limites : environ 500 mails par jour chez Gmail, 100 envois par briefing côté Worker. Les abonnés voient ton adresse Gmail. Si le mot de passe d'application est révoqué (ou ton mot de passe Google changé), les envois échouent : refais-en un et repose `GMAIL_MOT_DE_PASSE`. La page **Comptes** indique qui reçoit le briefing par mail. Un envoi raté est dans les logs du Worker (« Briefing par mail non envoyé »).

---

## 4. Installer l'app sur téléphone et ordinateur

L'app est une PWA : elle s'installe depuis le navigateur, sans store.

- **iPhone** : ouvre l'adresse dans Safari, puis **Partager** et **Sur l'écran d'accueil**.
- **Android** : dans Chrome, menu **⋮** puis **Installer l'application**.
- **Windows** (Chrome ou Edge) et **Mac** (Chrome) : icône d'installation dans la barre d'adresse. Avec Safari sur Mac : **Fichier**, **Ajouter au Dock**.

La session dure 90 jours par appareil. Hors ligne, les dernières pages consultées (fil, briefing, dossiers, analyses) restent lisibles ; les modifications demandent du réseau.

---

## 5. Brancher Claude ou Hermes Agent (MCP)

L'adresse du serveur MCP est `https://<ton-worker>.workers.dev/mcp`, avec l'en-tête `Authorization: Bearer <MCP_TOKEN>`.

**Outils exposés** : `rechercher_articles`, `lire_briefing`, `lire_grand_dossier` (fiche de fond, « L'essentiel », grands moments), `lire_semaine` (la lecture de la semaine et ses angles), `lire_risques_pays` (tes fiches de risque pays), `lister_dossiers`, `lire_dossier`, `creer_dossier`, `modifier_dossier`, `supprimer_dossier`, `lister_notes`, `ajouter_note`, `etat_des_sources`. Les notes écrites par un agent apparaissent dans l'app avec la mention « MCP ». `modifier_dossier` ne change que les champs fournis (mots-clés ajoutés ou retirés un à un, `actif: false` pour mettre en sommeil) ; `supprimer_dossier` efface un dossier pour de bon (le titre exact est demandé en confirmation ; ses notes sont gardées, détachées).

**Claude Code** :

```bash
claude mcp add --transport http veille https://<ton-worker>.workers.dev/mcp --header "Authorization: Bearer <MCP_TOKEN>"
```

**Claude Desktop ou claude.ai** (connecteur personnalisé) : **Paramètres**, **Connecteurs**, **Ajouter un connecteur personnalisé**, avec l'URL `https://<ton-worker>.workers.dev/mcp/<MCP_TOKEN>`. Le jeton est ici dans l'URL parce que ces connecteurs n'envoient pas d'en-tête personnalisé. Ne partage donc pas cette URL. Si elle fuit, change `MCP_TOKEN` (`npx wrangler secret put MCP_TOKEN`).

**Hermes Agent** (`~/.hermes/config.yaml`) :

```yaml
mcp_servers:
  veille:
    url: "https://<ton-worker>.workers.dev/mcp"
    headers:
      Authorization: "Bearer <MCP_TOKEN>"
```

Hermes peut ensuite, par exemple, t'envoyer le briefing sur Telegram chaque matin avec son cron et sa passerelle Telegram (`hermes gateway setup`). Son cron ne tourne que si la passerelle est lancée sur une machine allumée : c'est pour ça que le briefing lui-même est produit par GitHub Actions, et que Hermes reste un simple client.

---

## 6. Utilisation au quotidien

### Comptes : toi, des membres, des visiteurs

La phrase de passe tapée à la connexion décide du compte et de ce qu'il voit (pas de nom d'utilisateur).

- **Toi (administrateur)** : ta phrase est le secret `APP_PASSPHRASE`. Tu vois tout, et la page **Comptes** (colonne de gauche, ou « Aussi » sur l'accueil) où tu crées, renommes et supprimes les autres comptes.
- **Membres** : la même app que toi, avec leurs **propres** dossiers, notes, analyses (atelier), favoris et lecture de la semaine. Rubrique **Les autres** : les analyses passées au statut « Publiée » par les autres membres (et par toi), en lecture seule. Leurs dossiers, notes et brouillons restent privés. Ils partagent ton briefing (écrit face à tes dossiers) ; « Face à ta lecture » des grands dossiers et les avis « Utile ? » restent à toi.
- **Visiteurs** : accueil, fil, briefing, catalogue, carte, semaine et grands dossiers, en lecture seule. Ils ne voient rien des dossiers ni de l'atelier : leur briefing est une **deuxième version, écrite sans tes dossiers** (un appel Gemini de plus par jour, sauf si tu n'as aucun dossier), et leur lecture de la semaine est commune et sans dossiers.

Supprimer un compte coupe sa session et efface ce qu'il a écrit. Changer sa phrase n'arrête pas les sessions déjà ouvertes : supprime puis recrée le compte pour couper l'accès tout de suite. Le connecteur MCP reste le tien (tes dossiers).

### L'accueil

L'app s'ouvre sur un écran de blocs : **Briefing** (sa première ligne), **À chaud** (les trois affaires les plus actives), **Le fil du jour** (le volume sur 24 h), puis les **grands dossiers en cours** (guerre en Ukraine, Gaza, Iran, Chine–États-Unis, Taïwan, Soudan, RDC, Sahel…, classés par activité sur 7 jours ; un appui ouvre leur **chronologie**, voir plus bas ; la liste se règle dans `FRONTS`, `shared/src/catalogue.ts`), puis une tuile par **région du monde** et par **thème** avec le nombre d'articles des dernières 24 h (un appui ouvre le fil déjà filtré), tes **dossiers**, et les autres écrans. Sur ordinateur : `b`, `m` et `j` ouvrent les trois premiers blocs, `g` puis `h` ramène à l'accueil. Le fil est à l'adresse `/fil`.

### Du jour, du moment

Le fil a trois onglets, sur téléphone comme sur ordinateur :

- **Du jour** : ce qui est paru ces dernières 24 heures, une ligne par sujet. Une ligne marquée « ↺ 3 j » appartient à une affaire suivie depuis plusieurs jours.
- **Du moment** : les affaires en cours, c'est-à-dire les sujets d'au moins 3 articles de 2 sources qui ont bougé ces 7 derniers jours, classés par activité sur 72 heures (« J+3 » = suivie depuis 3 jours, « +5 » = 5 articles en 72 h). Le suivi d'une affaire montre sa chronologie, le neuf de chaque article, et des **sujets liés** (mêmes acteurs, autre épisode ou autre angle) qu'on ouvre sur place.
- **Tout** : le fil complet, pour remonter dans le temps ou chercher dans les archives.

Les filtres (régions, thèmes, dossier, recherche) s'appliquent aux trois. Les favoris ignorent l'onglet.

### Le tri géopolitique (faits divers, sport, culture…)

À chaque collecte, Gemini (modèles *flash-lite*, quota séparé de celui du briefing) lit le titre et un court extrait des nouveaux articles des **médias** et écarte ce qui n'a pas de portée géopolitique : faits divers, sport, culture, people, consommation, incidents techniques sans enjeu de souveraineté. Les revues, think tanks et institutions sont gardés d'office. Un fait divers qui devient une affaire entre États (otage, journaliste détenu, boycott) est gardé, et dans le doute aussi. Les articles écartés ne sont **pas supprimés** : ils disparaissent du fil, des sujets, des compteurs et du briefing, et restent visibles dans **Écartés** (panneau de gauche sur ordinateur, « Filtres » sur téléphone) pour vérifier le tri. Un favori reste toujours visible. Sans clé Gemini, ou si le quota est épuisé, rien n'est écarté et le tri est retenté au passage suivant (200 articles par passage, les plus récents d'abord).

### La profondeur historique : chronologies et précédents

Chaque **grand dossier** (Ukraine, Gaza, Iran, Soudan…) a sa page (`/grands-dossiers/…`, depuis l'accueil, la carte ou un sujet), en **quatre onglets** collés sous le titre, chacun avec son adresse (`/grands-dossiers/f-ukraine/chronologie`, `…/presse`, `…/fond`) : **Situation** (L'essentiel et les grands moments), **Chronologie**, **Presse** (À chaud, analyses de fond, favoris), **Fond & risque** (Le fond, risque pays). La carte et les sujets ouvrent directement la chronologie. Ce qu'on y trouve :
- **L'essentiel** : « Faire le point » demande à Gemini une fiche de situation — où on en est, ce qu'il faut avoir en tête, les désaccords entre sources, ce qui vient — tirée des affaires des 3 dernières semaines, des analyses de fond et de la chronologie, chaque fait lié à sa source. Elle est gardée en cache et signalée « à refaire » au bout de 3 jours ; « Refaire » en demande une nouvelle. Si un de tes dossiers est **rattaché** à ce grand dossier (champ « Grand dossier éclairé »), la fiche ajoute **Face à ta lecture** (ce qui conforte, contredit, a vieilli dans ton état des lieux, ce qui manque) et l'état de **tes indicateurs** ; elle se signale « à refaire » quand tu modifies ta lecture.
- **Le fond** : « Construire le fond » demande à Gemini une fiche de référence : les **acteurs** (ce que chacun veut, sa ligne rouge, ses leviers, ses contraintes), les **enjeux**, des **N.B. historiques** (faits anciens, parfois de plusieurs siècles, avec ce qu'ils éclairent aujourd'hui) et les lectures qui s'opposent. Elle s'appuie sur les analyses de fond d'un an (Diploweb, revues, think tanks), l'actualité du mois et la chronologie ; ce qui vient de la mémoire de Gemini et non d'un article est marqué « (mémoire) », à vérifier. Elle s’écrit **d’office** : à chaque collecte, le Worker en rédige une pour un grand dossier qui n’en a pas, ou dont le fond a dépassé son délai : 13 jours pour Ukraine et Gaza, 14 pour Iran et Chine – États-Unis, et ainsi de suite jusqu’à 18 pour la Birmanie, puis en boucle (un 13ᵉ grand dossier repartirait à 13 jours) (`joursFraicheurFond`, `shared/src/catalogue.ts`), pour que les fiches ne se refassent pas toutes le même jour ; la page la signale « à refaire » au même délai (le workflow « Chronologies », lancé à la main, les fait toutes d’un coup). « Refaire » en demande une nouvelle sans attendre.
- **Les grands moments** : les jalons marqués d'une étoile, dans l'ordre du temps. L'étoile se met ou s'enlève dans la chronologie (ou dans la fiche d'un jalon) ; les propositions de Gemini en marquent 5 à 8 d'office, à vérifier comme le reste.
- **À chaud** (7 jours) : les affaires du dossier suivies par plusieurs sources ; un appui ouvre leur suivi.
- **Analyses de fond** (90 jours) : ce qu'ont publié les revues, think tanks et institutions suivis.
- **Tes favoris** sur ce dossier.
- **Toute la chronologie** : les 12 derniers mois dépliés, puis une rubrique par année plus ancienne, qu'un appui déplie ; « Relire les N à vérifier » n'affiche que les jalons à vérifier, toutes années ouvertes.
- **Risque pays** : un tableau, le pays du théâtre en tête et déplié, puis une ligne par voisin (notes, ancienneté de la fiche) qu'un appui déplie.

Dans **L'essentiel**, « Où on en est » et « À surveiller » sont ouverts, les autres parties se déplient ; les sources sont regroupées à la fin de chaque puce.

Les jalons ont quatre origines, signalées par une étiquette :
- **veille** : deux fois par jour, `npm run jalons` (après la collecte) soumet à Gemini les sujets repris par au moins deux sources de chaque dossier ; il garde ce qui fera date (accord, rupture, offensive majeure, escalade, négociation ouverte ou rompue, décision inédite, changement de dirigeant…), trois au plus par dossier. « Voir le sujet » rouvre les articles d'origine.
- **toi** : « Ajouter un jalon », à la date connue, pas plus précise (`2014`, `2014-03` ou `2014-03-18`).
- **de mémoire** : le même script remplit tout seul l'historique des grands dossiers qui n'en ont pas (deux par passage, une seule fois chacun) ; « Proposer les jalons antérieurs » le redemande à la main. Gemini, sans accès au web, propose 12 à 20 tournants depuis l'ouverture du dossier. Ils restent **à vérifier** (pastille ambre, filtre « N à vérifier ») jusqu'à ce que tu cliques « Vérifié » ; corrige ou supprime ceux qui sont faux.
- **presse** : la mémoire de Gemini s'arrête vers fin 2024 et la veille commence en novembre 2026. Pour la période entre les deux, le même script relève mois par mois les titres d'une recherche RSS Google News datée (français et anglais, requêtes par dossier dans `collector/src/rattrapage.ts`) et Gemini n'en tire que ce que ces titres établissent. Chaque jalon garde le lien d'un article (« Lire la source ») et reste **à vérifier**. Un dossier par collecte ; pour tout remplir d'un coup : onglet Actions > **Chronologies** > Run workflow.

**« Ça rappelle… »** : en bas du suivi d'un sujet, Gemini propose 2 ou 3 précédents historiques — ce qui rapproche, **où l'analogie casse**, quoi surveiller —, situe l'événement dans la chronologie des grands dossiers concernés, et signale l'analogie piège. C'est de mémoire : à vérifier. La réponse est gardée en cache ; « Refaire » en demande une autre. Dans l'atelier, l'action **Précédents historiques** fait la même chose contre ta thèse.

### Le mode terminal (ordinateur)

Sur un écran de 1024 px de large ou plus, le fil devient un terminal en trois colonnes :

- **à gauche**, tes dossiers, les régions et les thèmes, avec le nombre d'articles des dernières 24 heures ; un clic filtre ;
- **au centre**, une ligne par **sujet** : quand plusieurs sources couvrent le même événement, tu ne vois qu'une ligne, avec le nombre de sources et, en dessous, ce que le dernier article apporte de neuf ;
- **à droite**, le sujet sélectionné : chaque article avec seulement ce qu'il ajoute aux précédents, les reprises sans rien de neuf repliées en une ligne, et tes notes.

Les régions et les thèmes sont repliés par défaut (un clic sur le titre les ouvre) et n'affichent que ce qui a bougé en 24 h. La colonne de droite se replie (l'icône en haut à droite) pour donner toute la largeur au fil ; le choix est mémorisé.

### Le catalogue : viser un sujet

L'onglet **Catalogue** propose une centaine de cibles prêtes, rangées par famille : régions, pays, organisations (UE, OTAN, BRICS, OPEP+…), **géoéconomie** (droits de douane, sanctions, monnaies, dette, semi-conducteurs, minerais critiques, routes maritimes…), énergie et ressources, écologie et climat, sécurité et puissance, tech et normes. Chaque cible affiche son volume sur 7 jours.

Coche-en plusieurs : **dans une même famille, elles s'additionnent** (Chine *ou* Taïwan) ; **entre familles, elles se croisent** (*et* Semi-conducteurs). Le champ du haut cherche aussi dans les mots-clés (« lithium » trouve « Terres rares & minerais critiques ») et `Entrée` coche la première. « + » crée ta propre cible (un libellé, des mots-clés FR et EN), gardée sur l'appareil ; l'icône dossier transforme la sélection en **dossier**, pour que le briefing en tienne compte. Période : 24 h ou tout. Les cibles se règlent dans `shared/src/catalogue.ts`.

### La carte : les grands dossiers sur un globe

L'onglet **Carte** (colonne de gauche, ou la tuile « Carte » de l'accueil sur téléphone) pose les grands dossiers sur un globe. Chaque **théâtre** est teinté selon son volume sur 7 jours ; la **pastille** donne le nombre d'articles des dernières 24 h ; un **liseré** signale une zone qui accélère (24 h ≥ 1,5 × sa moyenne quotidienne de la semaine). La liste à gauche les classe par activité du jour, avec ce **rythme** (×1,0 = une journée normale).

Un appui sur une zone, un pays coloré ou une pastille y amène le globe. Sa fiche ouvre sa **chronologie** ou ses **articles** (catalogue) ; « Monde entier » revient à la vue d'ensemble. Les théâtres (pays, cadrage) se règlent dans `shared/src/geo.ts`. Le fond de carte est Natural Earth (1:110m, domaine public), servi par l'app elle-même : aucune tuile, aucune clé.

### Les sujets et « ce qu'il y a de neuf »

Après chaque collecte, `npm run sujets` (dans le même workflow) regroupe les articles des 96 dernières heures qui parlent du même événement. Le regroupement se fait par mots, sans IA (`shared/src/sujets.ts`). Ensuite, un seul appel Gemini par collecte, plafonné à 30 sujets et 100 articles, rédige pour chaque nouvel article ce qu'il apporte par rapport aux précédents (ou « rien de neuf »), donne un titre court au sujet et fusionne deux sujets qui sont le même événement dans deux langues. Le même passage calcule, sans IA, les **sujets liés** : deux sujets partagent au moins deux noms rares dans leurs titres (le vocabulaire de dépêche comme « tués » ou « frappes » ne compte pas). Sans clé Gemini, ou si le quota est épuisé, le regroupement est quand même enregistré et les apports sont tentés au passage suivant. Le « neuf » est jugé sur le titre et l'extrait (600 caractères au plus), jamais sur l'article entier. Sur téléphone, la pastille « N sources » d'une carte ouvre ce suivi.

En haut, une barre d'état indique l'heure de Paris, la santé des sources, l'ancienneté de la dernière collecte, le volume sur 24 h et si le briefing du jour est prêt. Sur téléphone, l'app garde sa vue simple, utilisable au pouce.

**Commence par les dossiers.** Un dossier, c'est un sujet suivi, des mots-clés et un **état des lieux** : ce que tu sais déjà, en quelques lignes. Le briefing compare les nouveaux articles à cet état et ne te sort que le delta : faits nouveaux, ce qui contredit ta lecture, signaux faibles, désaccords entre sources, angles possibles. Sans état des lieux, il retombe dans le résumé générique. Mets-le à jour quand ta lecture change.

Chaque dossier porte aussi **ta thèse** (2 à 5 lignes) et **ce qui te ferait changer d'avis** : 3 à 5 indicateurs observables, un par ligne. Le briefing marque d'un ⚑ le jour où un fait touche l'un d'eux. La **grille** (« La grille : ne rien oublier », sous l'état des lieux) rappelle les dimensions à couvrir : acteurs, militaire, économie et sanctions, droit, politique intérieure, alliances, échelles, temporalités. Un dossier créé depuis le catalogue sur un seul grand dossier lui est rattaché d'office.

**Mots-clés et recherche** : insensibles aux accents et à la casse, comparés en début de mot (`sanction` trouve « sanctions »). Les sources sont en français **et** en anglais : mets les deux langues dans les mots-clés d'un dossier (`Soudan, Sudan, RSF, Hemedti`). Dans la recherche du fil, `"mer Rouge"` cherche l'expression exacte et `-Houthis` exclut un mot.

**Atelier** : depuis le fil, l'icône ⊕ ajoute un article à une analyse, et l'icône carnet note une idée. Dans une analyse, tu écris ta thèse et ton brouillon (enregistrement automatique), puis tu la mets à l'épreuve :
- **Deux plans possibles**
- **Avocat du diable** : les objections les plus sérieuses à ta thèse
- **Angles peu traités**
- **Angles morts** : ce qui manque, les biais de sources
- **Qu'est-ce que j'oublie ?** : ton analyse passée à la grille, dimension par dimension (traité, effleuré, absent), les points de vue que ta sélection d'articles ne voit pas (langues, types et noms de sources), et les 3 trous à combler d'abord
- **Précédents historiques** : un précédent qui appuie ta thèse, un qui la contredit, un inattendu, et la place de ton sujet dans la chronologie du grand dossier

L'IA ne rédige pas à ta place. L'export Markdown (copier ou télécharger) ajoute la liste des sources et se colle dans n'importe quel outil de publication.

**La semaine** (`/semaine` ; « Semaine » sur l'accueil et dans la colonne de gauche) : quand tu cherches quoi écrire, « Faire la lecture » demande à Gemini de relire les affaires les plus couvertes des sept derniers jours et les analyses de fond, face à tes dossiers et à tes analyses en cours. Il ne refait pas la revue de presse : ce qui relie la semaine, les signaux faibles, ce que les sources ne disent pas, le delta pour tes dossiers et tes analyses en cours, puis **trois angles à écrire** (titre provisoire, thèse contestable, pourquoi maintenant, la lecture dominante prise à contre-pied, articles d'appui). « Créer l'idée » en fait une analyse de l'atelier au statut Idée, avec sa thèse et ses articles ; une seule fois par angle. La lecture est gardée pour la semaine (un appel Gemini) ; « Refaire » la refait, et les semaines passées restent consultables.

**Rythme de publication** : passe une analyse au statut **Publié** et l'outil note le jour (modifiable) ; ajoute le lien de la version en ligne. En tête de l'atelier, le bandeau « Rythme » montre les douze dernières semaines (une case par semaine, pleine si tu as publié), la série de semaines tenues, la dernière publication, le total sur 30 jours et, si rien n'est sorti cette semaine, l'analyse la plus avancée à finir. Objectif : une analyse par semaine.

**Utile ? 👍 / 👎** : sous chaque sortie de l'IA (briefing, réponse de l'atelier, « L'essentiel », « Le fond », « Ça rappelle… », lecture de la semaine), un pouce, puis un motif (générique, déjà su, faux, mal sourcé, trop long, hors sujet ; ou angle neuf, signal faible, m'a fait réviser, bien sourcé) et un mot si tu veux. Un second appui sur le même pouce retire l'avis. Le bilan est en bas de l'écran **Sources** : avis par type de sortie, motifs les plus cités, et les derniers avis négatifs « à corriger d'abord ». Chaque avis garde une copie de la sortie jugée (dans l'export JSON) : c'est la matière pour régler `shared/src/prompts.ts` sur des preuves.

**Risque pays** : télécharge toi-même les fiches PDF (Bpifrance Assurance Export ou autre organisme), puis « Déposer des fiches risque (PDF) », sur la page d'un grand dossier ou dans l'écran **Sources**. Tu peux en sélectionner plusieurs d'un coup : elles passent l'une après l'autre (pause de 4 s, une minute d'attente puis un nouvel essai si Gemini refuse pour quota), avec l'avancement et la liste des échecs ; « Arrêter après cette fiche » interrompt. 4 Mo au plus par PDF ; lien facultatif vers la fiche quand tu n'en déposes qu'une. Gemini en garde les notes telles que publiées, la date, la tendance et 3 à 5 points reformulés (600 caractères au plus) ; **le PDF n'est pas conservé**. Un nouveau dépôt remplace la fiche du même pays. Une fiche de plus de six mois est marquée « ancienne ». Le briefing (notes et dates seulement), « L'essentiel » des grands dossiers (rubrique « Face au risque pays » : pays du théâtre plus voisins et acteurs régionaux, liste `PAYS_RISQUE` de `shared/src/geo.ts`) et l'atelier (« Qu'est-ce que j'oublie ? », « Angles morts », « Contradiction ») s'en servent comme point de comparaison, jamais comme source de faits. Rien n'est récupéré automatiquement sur le site de Bpifrance : il bloque les téléchargements hors navigateur.

**Sources** : la pastille verte signale une source en forme, l'orange une source sans article depuis 7 jours, la rouge une source en panne (avec le message d'erreur). La page offre aussi l'export JSON de toutes tes notes et analyses, à faire de temps en temps comme sauvegarde.

---

## 7. Faire évoluer le projet

| Tu veux… | Où |
|---|---|
| Ajouter ou retirer une source | `config/sources.yaml`, puis commit et push : prise en compte à la collecte suivante. Teste d'abord avec `npm run collecter -- --a-sec`. |
| Améliorer le classement région/thème | `shared/src/taxonomie.ts` (listes de mots-clés commentées) |
| Ajouter ou régler une cible du catalogue | `shared/src/catalogue.ts` (familles et mots-clés, FR + EN) |
| Régler le théâtre d'un grand dossier sur la carte | `shared/src/geo.ts` (codes pays Natural Earth, centre, zoom) ; le fond se refait avec `web/scripts/pays.ts` |
| Régler le regroupement en sujets | `shared/src/sujets.ts` (seuil, alias FR/EN) ; plafonds Gemini dans `collector/src/sujets.ts`. Essai sans rien écrire : `npm run sujets -- --a-sec` |
| Changer le ton ou la structure du briefing, ou les actions de l'atelier | `shared/src/prompts.ts` |
| Régler ce qui compte comme jalon d'un grand dossier | `CRITERES_JALON` et `promptJalons`, `shared/src/prompts.ts` ; plafonds dans `collector/src/jalons.ts`. Essai sans rien écrire : `npm run jalons -- --a-sec --forcer` |
| Changer de modèle Gemini | `GEMINI_MODELS` dans `worker/wrangler.jsonc` (atelier) et la variable GitHub (briefing) |
| Ajouter un outil MCP | une entrée dans `OUTILS`, `worker/src/mcp.ts` (schéma zod + fonction) |
| Modifier la base | un nouveau fichier `worker/migrations/0003_….sql`, jamais modifier les précédents ; `npm run deployer` l'applique |
| Ajouter un écran | `web/src/pages/` + une route dans `web/src/main.tsx` + un onglet dans `web/src/components/Coquille.tsx` |
| Changer les couleurs ou la typographie | les jetons en tête de `web/src/styles.css` (clair et sombre) |

Règles de structure côté front : les écrans n'appellent jamais `fetch` directement (tout passe par `web/src/services/api.ts`), et l'état global est dans `web/src/stores/`.

---

## 8. Sécurité, droits d'auteur, limites

- **Contenus** : on ne stocke que le titre, un extrait (600 caractères au plus, 300 pour une source payante) et le lien. La base ne garde jamais le texte intégral : la collecte ne lit que les flux RSS publiés par les sites. **Lire l'article dans l'app** : au clic sur un article (panneau de droite en grand écran, feuille sur téléphone), le Worker va chercher la page et le navigateur en extrait le texte (Readability). Si le site bloque le Worker, le navigateur passe par Jina Reader (`r.jina.ai`, gratuit, sans clé ni carte). Rien n'est enregistré, hormis un cache Cloudflare de 6 h. Certains sites restent illisibles (Ouest-France, Libération, NYT, Reuters) et un article payant n'affiche que son début. Les liens Google News sont remplacés par l'adresse de l'article après chaque collecte. Pour un article payant du NYT, du FT, du Washington Post, de Foreign Policy, de Foreign Affairs, de Nikkei Asia ou du Monde diplomatique, un lien ouvre sa version archivée sur archive.ph (icône d'archive sur la carte, « Archivé » dans le suivi d'un sujet, « Lire archivé » en mode terminal, champ `archive` dans le MCP) : c'est toi qui l'ouvres, l'outil ne télécharge ni ne garde rien. Les autres sources payantes n'ont pas de lien : archive.ph n'en a pas de copie lisible (liste dans `ARCHIVE_LISIBLE`, `shared/src/constantes.ts`).
- **Secrets** : uniquement dans Cloudflare (`wrangler secret`), dans GitHub (Secrets) et dans `worker/.dev.vars` en local, qui est exclu du dépôt.
- **Accès** : toutes les données passent par l'API, protégée par cookie de session (HttpOnly, SameSite=Strict, signé, lié au compte). Les droits (membre, visiteur) sont vérifiés par le Worker, pas seulement masqués dans l'interface. Les phrases des membres et visiteurs ne sont gardées que sous forme d'empreinte (HMAC). Au-delà de 10 essais ratés en une heure, la connexion est bloquée pour l'IP. La coquille de l'app (HTML, JS) est publique mais ne contient aucune donnée, et la page est marquée `noindex`.
- **Pourquoi pas Cloudflare Access ?** Son plan gratuit demande un moyen de paiement à l'inscription.
- **Limites connues** :
  - L'horaire GitHub Actions peut glisser, voire sauter : d'où le cron du Worker (3.6).
  - Les quotas Gemini gratuits ne sont pas publiés et peuvent baisser.
  - Les chapôs RSS de certaines sources payantes sont maigres.
  - La recherche est lexicale, pas sémantique.
  - Reuters, AP, Chatham House, ECFR, ISW, Brookings, Carnegie, CSIS, RUSI, FPRI, IFRI et la FRS n'ont pas de flux utilisable : ils sont suivis par une recherche Google News (`news.google.com/rss/search?q=site:…`). On n'a alors que le titre (le « - Éditeur » final est retiré) et un lien qui passe par Google, sans extrait ; le tri et les sujets ne jugent que sur le titre. Pour en ajouter une, copie une ligne de la section « Via Google News » de `config/sources.yaml` en changeant le `site:`. Google peut limiter les requêtes : une source en panne apparaîtra dans l'onglet Sources.

### Pistes pour la v2

Livraison du briefing sur Telegram via Hermes, regroupement en sujets par embeddings (meilleur entre langues), recherche sémantique (Workers AI ou embeddings Gemini), statistiques de publication, déploiement automatique à chaque push.
