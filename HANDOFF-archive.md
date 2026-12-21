# HANDOFF — archive du journal

> **20 décembre 2026 (soir) — lecture de l’article dans le panneau (Worker `1fc96eec`).** Demande de MOH (« lire l’article directement à droite », « passe outre les règles » ; ouvert à tous, visiteurs compris) : la règle du 18/11 est levée, CLAUDE.md réécrit. Au clic : `GET /api/articles/:id/texte` (le Worker cherche la page, cache Cloudflare 6 h, rien en D1), sinon Jina Reader appelé **depuis le navigateur** (Jina et Google répondent 429 aux IP de Cloudflare, vérifié dans `wrangler tail`) ; extraction Readability dans le navigateur, rendu en texte seul (aucun HTML du site injecté) ; contrôle du titre contre les pages d’accueil. Testé en prod : 9 sites sur 14 en direct (Le Monde, FT, Nikkei (début seulement), DW, Figaro, Al Jazeera, Le Temps, Kyiv Independent) ; Ouest-France, Libération, NYT, Reuters illisibles. Liens Google News (~25 % des articles) : décodés par le collecteur après l’ingestion (`collector/src/liensGoogle.ts`, 40 par collecte, pause 1,5 s, arrêt au premier 429), `url` remplacée, identifiant inchangé. **Pas encore vu tourner sur GitHub Actions.** 211 tests ; vérifié mobile et grand écran, clair et sombre.

> **20 décembre 2026 — panneau de droite vide sur les grosses affaires : corrigé et déployé (Worker `ab1bf5fb`).** Sous le titre d’une affaire, « … » sans fin : `GET /api/sujets/:id` en 500, « too many SQL variables » (logs `wrangler tail`). `avecFavoris` liait un paramètre par article, et D1 en refuse plus de 100 : toute affaire de plus de ~99 articles tombait. Requête découpée par paquets de 90 dans un `db.batch`. Test ajouté (affaire de 150 articles, échoue sans le correctif). 206 tests. En prod : les 10 premières affaires « Du moment » en 200, chronologie visible (Chrome, compte visiteur).

> **18 décembre 2026 — quota GitHub Actions épuisé : dépôts passés en public.** Mails lus : quota Actions du compte
> (2 000 min) épuisé le 18/12, collectes et briefing des deux veilles en échec depuis 4 h. Consommé du 01 au 18/12 : Collecte éco
> ~1 040 min, géopo ~740, briefings ~210, tests ~30. Historiques et workflows contrôlés, puis veille-geopo et veille-ecofi passés
> en public ; collectes relancées à 15 h 30 UTC : passées (collecte + sujets) dans les deux. Rattrapage du briefing géopo dans
> la collecte coupé à 20 min (3.8 et 3.6-flash en 503, échecs affichés seulement à la fin) ; relancé seul : enregistré par
> 3.5-flash-lite à 16 h. Éco : briefing rattrapé, « jalons » coupé par le timeout de 10 min (jamais porté à 20 dans l'éco). Firecrawl cloud à 50 % le 11/12 : ne pas ajouter de carte. Rien changé au code.

> **15 décembre 2026 — vérification des déploiements du 14/12, rien changé au code.** Briefing du 15/12 : aucune mention
> Bpifrance, signaux faibles propres, pas de « Désaccords », prompt à 289 226 caractères pour 962 articles, rien d'écarté.
> Collectes : 3.8-flash écarté par le délai de 180 s (06 h 17 UTC) ou en 503, 3.6-flash prend le relais ; « sujets » 3 min 42.
> Toujours 0 dossier en base.

> **14 décembre 2026 (nuit, suite) — audit des briefings du 04 au 14/12 : fin du tic Bpifrance.** 14 mentions de fiches en 11 jours, une au
> moins par jour, presque toutes pour dire qu'une fiche de 2025 « n'intègre pas » l'événement de la veille (et « Allemagne AAA » à propos de l'AfD).
> Cause : `CONSIGNE_RISQUES` le demandait. Réécrite : seulement si un fait change le risque de payer, d'investir ou de commercer et va à l'encontre
> de la note ; une remarque au plus par briefing. Âge des fiches faux d'un mois (jours / 30) : `moisFiche`, au calendrier,
> dans les prompts et à l'écran (pas revu dans le navigateur, seul le nombre change). Signaux faibles : plus de « marque
> l'incertitude », qui donnait des chutes creuses. 205 tests. Consignes pas essayées avec un vrai Gemini.

> **14 décembre 2026 (nuit) — briefing : la matinée de la veille n'est plus perdue.** Sous le plafond de 800, on gardait les plus
> récents : tombaient les articles parus juste après le briefing précédent, donc lus par aucun briefing (le 11/12, de 5 h 20 à
> 10 h 44 UTC). Rejoué sur les vrais articles des 09, 10 et 11/12 : 46 à 76 sujets entiers perdus par jour (gallium chinois vers les
> États-Unis, mobilité militaire de l'UE, AP au Darfour), quand le plus gros gardait jusqu'à 78 articles. Désormais `choisirArticlesBriefing` prend un
> article par sujet, puis un deuxième…, sources différentes d'abord, et le plafond passe à 1 000 (~300 000 caractères) : plus
> rien d'écarté ces trois jours-là. 205 tests. Usage en base : 0 dossier, 0 note, 0 favori, 0 pièce, 1 abonné au mail
> (envoyé chaque matin depuis le 06/12) : c'est le briefing qui sert, l'améliorer d'abord.

> **14 décembre 2026 (soir) — collecte coupée à 10 min : délais et budget de temps pour Gemini ; « Désaccords » resserrés.**
> La collecte de 14 h 17 UTC a été coupée par GitHub pendant « sujets » (9 min de silence), sujets du passage perdus. Mesuré sur
> 100 collectes : 3.8-flash répond aux apports en 110 s (médiane), presque toujours en moins de 180 s, ou jamais ; Node abandonne à 5 min
> (« fetch failed », 6 fois depuis le 07/12), puis 3.6-flash répond en 70 s au plus. Seul le briefing avait un délai. Désormais :
> `budgetMs` dans `appelerGemini` (temps total, second tour compris ; ensuite le secours), apports 180 s par modèle et 300 s en tout,
> tri 60 s et 120 s, Worker 90 s par modèle (20 s pour la traduction), job de collecte à 20 min. **Briefing** : 8 des
> 10 briefings de décembre ayant la section y mettaient des bilans qui montent dans la journée ou des arrondis (410, 411 ou 413 milliards de dollars
> pour le même budget japonais) ; consigne réécrite (pas essayée avec un vrai Gemini : pas de clé en local). 204 tests, typecheck
> propre, essai réel contre un serveur muet. Toujours **0 dossier** en base.

> **14 décembre 2026 — DeepSeek en secours : essayé, écarté, rien de changé au code.** Question de MOH (« il n'y a que
> Gemini »). Via Workers AI, `deepseek-v4.1-flash-1017` est refusé (« not available on the Workers Free plan ») et les autres
> DeepSeek sont retirés depuis le 20/11 ; l'API DeepSeek directe est payante (solde à recharger). Pas de comparaison de qualité,
> donc. Répondent en gratuit : Mistral Small 3.1 (vérifié avec le vrai `demanderSecours`, texte et JSON), `qwen3.8-27b`,
> `gpt-oss-120b`, `gemma-4-26b-a4b-it`, `glm-4.7-flash` (appel minuscule seulement, qualité non jugée). Briefings du 03 au 14/12 :
> tous écrits par Gemini (7 fois 3.8-flash, 4 fois 3.6-flash, 1 fois flash-lite le 08/12), jamais par le secours.

> **6 décembre 2026 — fil mobile : toucher un article ouvre une fiche de lecture dans l'appli.** Demande de MOH :
> sur téléphone, la carte menait droit au site de la source. Désormais (`FeuilleLecture`, `components/articles.tsx`)
> une feuille montre titre et chapô (traduits si le mode est actif), puis : Traduire le titre et le chapô, Lire
> l'article traduit (Google Translate, `lienTraduit` : la page est chargée par le navigateur, rien n'entre dans l'outil),
> Lire l'original, version archivée (payants), favori, note, analyse. Un sujet ouvre son suivi. « Lire traduit » ajouté
> aussi au détail du mode terminal. 202 tests, vérifié en mobile clair/sombre en local. Déployé (Worker `74506cf5`),
> bundle servi vérifié. Non testé : que chaque source s'affiche bien via Google Translate (certaines le bloquent).

> **5 décembre 2026 (soir, fin) — briefing par mail : abonnement par adresse, plus par compte.** MOH signale que le
> compte visiteur sert à plusieurs personnes : avec une adresse par compte, chaque visiteur voyait l'adresse de l'abonné dans le
> bloc « Par mail », pouvait la désabonner ou la remplacer. Migration 0017 : `abonnements` clé `jeton`, `email` unique,
> `compte_id` = compte d'où vient l'inscription (son rôle choisit la version) ; `envois_briefing` par (`email`, date).
> `GET /api/abonnement` rend `partage` et `adresses` (vide pour un visiteur) ; `PUT` répond pareil qu'une adresse soit déjà
> inscrite ou non (pas d'oracle), 5 demandes au plus par compte en 10 min ; `DELETE` réservé aux comptes personnels (un
> visiteur se désinscrit par le lien du mail) ; `POST /api/abonnement/envoi {email}` : « Recevoir celui d'aujourd'hui », une fois
> par adresse et par jour, même réponse pour une adresse inconnue. Comptes : nombre d'abonnés, jamais les adresses. Test
> réécrit (deux personnes sur un compte visiteur), 202 tests ; vu en local (visiteur, 375 px clair). Déployé (Worker
> `7adf658f`) : l'abonnement existant (1, confirmé) a passé la migration.

> **5 décembre 2026 (nuit, suite) — briefing par mail, construit et testé, pas déployé.** Question de MOH (« envoyer
> chaque jour par mail le briefing aux inscrits ? »), puis « choisis ce qu'il y a de mieux » : **Brevo** (API HTTP, 300 mails/jour,
> sans carte bancaire). Migration 0016 (`abonnements` : une adresse par compte, jeton aléatoire, `confirme_le` ; `envois_briefing` :
> un envoi par compte et par date). `worker/src/courriel.ts` : envoi Brevo, mail de confirmation, mail du briefing (Markdown rendu
> par `rendreMarkdown`, **déplacé de `web/src/lib` vers `shared/src/markdown.ts`**, sources en fin de puce séparées par « · »,
> en-têtes List-Unsubscribe). Envoi déclenché par `POST /api/ingest/briefing` pour le briefing **du jour** seulement : version
> publique aux visiteurs, commune à MOH et aux membres ; 35 envois au plus par appel. Routes `GET/PUT/DELETE /api/abonnement`
> (tous les rôles) et liens sans session `/api/courriel/confirmer` (GET) et `/desinscrire` (GET = page avec bouton, POST =
> désinscription, aussi en un clic RFC 8058). Écran : bloc « Par mail » en bas de la page Briefing (masqué sans configuration) ;
> Comptes affiche « briefing par mail ». 202 tests verts, typecheck OK ; vu en local (grand écran sombre, 375 px clair, page de
> désinscription, aperçu du mail sur un vrai briefing). Config locale de test retirée de `.claude/launch.json`.
> **Puis, Brevo jugé trop lourd par MOH à l'inscription : envoi par Gmail SMTP** (`smtp.gmail.com:465`, bibliothèque
> `worker-mailer` 1.3.1, MIT, sockets TCP du Worker). Secrets `GMAIL_ADRESSE`, `GMAIL_MOT_DE_PASSE` (mot de passe d'application) ;
> une connexion SMTP par briefing, rouverte après une erreur ; 100 envois au plus. `transport.ouvrir` remplacé dans le test
> par une session factice. 202 tests, typecheck, `wrangler deploy --dry-run` OK. Déployé (Worker `20e2e45b`). Claude ne crée pas
> le mot de passe d'application ni ne pose les secrets (sécurité du compte Google de MOH) : à lui.
> **Puis** : secrets posés par MOH, une adresse (compte visiteur) abonnée et confirmée le 05/12 à 17 h 18 UTC (le mail de
> confirmation est donc parti par Gmail). Ajout « Recevoir celui d'aujourd'hui » (`POST /api/abonnement/envoi`, dernier briefing
> dans la version du compte, une fois par jour, clé `maintenant:AAAA-MM-JJ` dans `envois_briefing`). Déployé (Worker `f84fa242`).

> **5 décembre 2026 (nuit) — plus aucune mention de Gemini ni d'« IA » dans l'interface.** Demande de MOH :
> en dehors des articles, titres et noms propres, rien ne doit nommer Gemini ou l'IA (exemple : « La semaine »). Retiré :
> les « Gemini relit / cherche / lit… » des chargements (Semaine, grand dossier, « Ça rappelle… », fiches pays), les noms de
> modèle affichés (« Rédigé par gemini-… », « · gemini-… · » sous L'essentiel, le fond, les précédents, l'atelier), « l'IA »
> de l'atelier, le titre « Sorties de l'IA : tes avis » (→ « Textes rédigés : tes avis ») et la mention de Claude dans Sources.
> Côté Worker, `messageRedaction` (`routes/app.ts`) remplace les erreurs qui citaient les modèles par un message neutre
> (le détail part dans `console.error`) ; il garde « quota » pour que le dépôt des fiches pays réessaie. Typecheck,
> 201 tests, bundle sans « Gemini ». Déployé (Worker `8542daa1`), bundle servi vérifié.

> **5 décembre 2026 (soir) — « La semaine » des visiteurs devient une synthèse à la Diploweb.** Demande de MOH :
> pour les visiteurs, l'onglet Semaine doit être une synthèse de l'actualité internationale « écrite exactement de la même
> façon » que les synthèses mensuelles d'Axelle Degans (Diploweb ; novembre 2026 relue pour la forme). Nouveau prompt
> `promptSynthese` (`shared/src/prompts.ts`) : chapeau de deux phrases adressé au lecteur, ligne « Au sommaire : … ; etc. »,
> 6 à 9 blocs thématiques sous des intertitres éditoriaux (« Le sort des urnes »), paragraphes de 60 à 150 mots ouverts
> sur le pays (« Au Chili, »), date dans la phrase et année en entier, citations courtes en « », puis « Ne pas oublier » et
> « Bonnes nouvelles » ; 1 200 à 1 800 mots ; prose sans puces ni gras ni références (`lireReponseSynthese` retire titre,
> [aN] et blocs de code). Gardés : aucun fait hors des extraits, les mots des sources. Pas de signature ni de copyright
> (on imite une forme, on ne se fait pas passer pour l'autrice). Le Worker (`ecrireSynthese`, `routes/app.ts`) lui donne
> 70 affaires (45 pour la lecture d'analyste), température 0,6, 8 192 tokens. Clé des visiteurs `'public'` → `'synthese'`
> (`HEBDO_PUBLIC`, `db/hebdo.ts`) : l'ancienne lecture publique de la semaine en cours ne bloque plus la nouvelle (lignes
> `'public'` laissées en base, plus lues). Écran : titre « Synthèse de l'actualité internationale du … au … », colonne de
> lecture centrée, bouton « Écrire la synthèse ». La lecture d'analyste (MOH, membres) est inchangée. 201 tests verts,
> typecheck propre ; rendu vu en local (visiteur de test, texte d'exemple, supprimés ensuite) en grand écran sombre et
> 375 px clair. **Déployé** (Worker `7cfd17d5`, accord de MOH) ; pas encore de vraie synthèse générée.

> **5 décembre 2026 — « Le fond » des grands dossiers s'écrit d'office.** Demande de MOH (onglet « Fond & risque »
> de Gaza vide, bouton « Construire le fond »). Génération sortie de la route dans `construireFond` (`worker/src/routes/app.ts`),
> appelée par le bouton et par la nouvelle route `POST /api/ingest/fond` (jeton) : un dossier par appel, d'abord ceux
> sans fond, puis ceux au fond de plus de 30 jours (`fondsAFaire`, `db/jalons.ts`) ; dossier sans article sauté, Gemini
> en panne arrête. Le collecteur l'appelle à chaque passage (étape 4 de `npm run jalons`, `--seulement=fond`) ; le
> workflow manuel « Chronologies » en fait 12 d'un coup. Assertions ajoutées au test du grand dossier (198 tests verts),
> typecheck OK. **Déployé (Worker `5696aade`, accord de MOH) et poussé** : `POST /api/ingest/fond` 401 sans jeton, bundle servi avec « s’écrit d’office ». La partie
> « Risque pays » reste au dépôt manuel de PDF Bpifrance (règle de CLAUDE.md : jamais d'import automatique) ; à rediscuter
> si MOH veut aussi l'automatiser.
> **Puis, à la demande de MOH, délai étalé** : plus 30 jours pour tous, mais 13 jours pour les deux premiers grands dossiers
> (Ukraine, Gaza), 14 pour les deux suivants… 18 pour la Birmanie, puis en boucle : un nouveau grand dossier repart à 13 (`joursFraicheurFond`, `shared/src/catalogue.ts`) ; la page
> dit « à refaire » au même délai. 199 tests verts. Déployé (Worker `272824db`, accord de MOH) ; bundle servi avec `%12/2`.

> **2 décembre 2026 — alerte Cloudflare : D1 à 76 % du quota de lignes lues (5 M/jour), atteinte le 01/12
> au soir (journée de relances et d’essais).** `wrangler d1 insights veille --sort-by reads` donne les coupables
> (à refaire au prochain avertissement). Sur 7 jours : titres des sujets du regroupement 1,8 M (14 000 lignes par
> appel : la sous-requête sur `articles` parcourait tout l’index `articles_par_sujet`), vue « du moment »
> 43 000 lignes **par affichage** (même cause, plus les stats de chaque sujet), purge des sujets orphelins
> 15 500 par collecte. Corrigé : titres des sujets cherchés par leurs identifiants (`json_each`) ; `+a.sujet_id`
> dans la vue du moment (36 000 lignes mesurées) **et** cache dans `meta` (clé `moment:<sha1 des filtres>`,
> 10 min, vidé par la collecte et par l’enregistrement des sujets) ; purge des sujets orphelins seulement
> quand des articles sont purgés, ou au passage de 3 h UTC. Tests (198) et typecheck verts. Le 02/12 à 21 h UTC :
> 1,1 M lignes lues sur 24 h. Déployé sur accord de MOH (« Oui, déploie ») : Worker `f7bcf3ce`.

> **1er décembre 2026 (soir) — « améliore l'app » : les quatre défauts du briefing, le plafond, le Guardian,
> le délai Gemini (accord de MOH : « améliore tout ce qu'il y a d'améliorable »).** `shared/src/prompts.ts` :
> le profil du lecteur exige de garder les mots des sources (pas de « milices » pour des forces armées, pas
> de « blocus » pour deux navires) ; « Désaccords entre sources » exige deux médias distincts dans la même
> puce ; santé et vie privée des personnalités hors champ (les procès restent : CPI). Garde-fou en code,
> `filtrerDesaccords` : une puce de cette section qui cite moins de deux sources distinctes saute, la
> section aussi si elle reste vide. `MAX_ARTICLES` 350 → 600 (= le `LIMIT 600` du Worker ; le secours
> accepte 400 000 caractères). Appels Gemini du briefing bornés à 180 s (`delaiMs`, réponse lue comprise),
> le modèle est écarté comme sur un 503. **The Guardian – World était en panne depuis le 23/11** (HTTP 403,
> 107 échecs) : le flux répond 200 depuis le PC, même agent utilisateur, donc blocage des IP de GitHub
> Actions ; passé en recherche RSS Google News `site:theguardian.com/world` (60 articles/24 h, mais
> plus de chapô). Le Monde Afrique : fausse alerte (voir « Prochaine étape »). 195 tests verts, typecheck
> propre. Rien à déployer (collecteur et `sources.yaml` lus depuis le dépôt) : actif au prochain passage.
> **Puis, sur accord de MOH (« Oui, déploie »)** : `LIMIT` du contexte du briefing 600 → 1 000 dans le
> Worker et `MAX_ARTICLES` 600 → 800 (~355 000 caractères de prompt à 430 par article : sous les 400 000
> du secours ; au-delà, seul le secours échoue). **Déployé** (Worker `c023540c`, crons intacts ; accueil
> 200, contexte du briefing 401 sans jeton). Limite non vérifiable sans le jeton d'ingestion : lire
> « Fenêtre de 24 h : N articles » dans le journal du briefing du 02/12.
> **Puis, revue de l'app en prod avec MOH connecté en admin (« améliore l'app là »)** : défaut le plus
> visible, les murs d'étiquettes de source dans le briefing (6 d'affilée en milieu de phrase, doublons
> « Al Jazeera » « Al Jazeera »). `compacterCitations` (`web/src/lib/markdown.ts`) : chaque source une
> fois (ses autres articles numérotés, « Al Jazeera 2 »), au-delà de trois étiquettes les deux premières +
> bouton « +N » qui ouvre le reste ; sources gardées à leur place ; pas en mode `sourcesEnFin` (grands
> dossiers). Vaut pour briefing, semaine, atelier, anciens briefings. **Déployé** (Worker `7c4b77ae`, accord
> de MOH ; vu en prod sur le briefing du 01/12 en 375 px, « +4 » ouvert ; l'index servi a mis ~30 s à
> changer). 198 tests verts. **Puis « corrige aussi le fil et la recherche »** : le tri « hors champ » marche
> (0 article non trié sur 24 h ; Nikkei Asia 70 articles, 15 écartés) mais se trompe dans les deux sens :
> garde la vie d'entreprise (NTT East en Indonésie, Komatsu, IPO de Tata), écarte Jensen Huang et les liens
> de sa compagne avec la Chine, l'alliance japonaise sur la fusion. `promptTri` resserré sur ces deux cas
> (poussé, actif à la collecte suivante, verdicts passés inchangés). Aide de la recherche raccourcie
> (« Rechercher… « exact » -exclure ») : **déployée** (Worker `39b870ab`, accord de MOH), vue entière en prod
> en 375 et 360 px. Encore coupée en 320 px : le champ est `type="search"` et Chrome y réserve ~15 px pour
> sa croix d'effacement (232 px de contenu, 227 de texte). Laissé tel quel (écrans de 320 px rares).
> le briefing du 01/12 a été **regénéré à 22 h 25 UTC** (350 articles, `gemini-3.6-flash`, sans ligne
> « Tour de la nuit, non retenu ») : origine non élucidée.

> **1er décembre 2026 — le tour de la nuit de Courrier international mal pris en compte (signalé par MOH).**
> Diagnostic sur le briefing du 01/12 (run 46582178175) : l'article « Pendant que vous dormiez » (04 h 00 UTC)
> était bien dans le prompt, mais **titre seul** (le flux RSS ne donne qu'un chapô générique, parfois vide).
> Sur ses quatre sujets, un seul traité (houthistes). Macron (ingérence de Trump, Le Monde 00 h 14) était dans
> la fenêtre et a été ignoré ; **Philippines (procès Duterte à la CPI) était tombé sous le plafond de 350**
> (coupure à 18 h 06 la veille, 250 articles écartés) ; Émilie König : aucun article dans la base. Correctif
> (`shared/src/prompts.ts`, `collector/src/briefing.ts`) : `choisirArticlesBriefing` garde, en plus du tour,
> jusqu'à 6 articles par sujet du tour (racines des noms propres : « Philippines » → `philip`), même plus
> anciens que la coupure ; le prompt exige que chaque sujet soit traité ou nommé sur une dernière ligne « Tour
> de la nuit, non retenu : X (raison) ». Le collecteur journalise le titre du tour. 191 tests verts. Rien à
> déployer (le collecteur lit `shared/` depuis le dépôt) : **actif au premier briefing après le push**.
> Poussé (`3b809d6`). Relance à 23 h 23 (heure de Paris, demande de MOH, run 46759133047) : **test nul** — à cette heure, les
> 600 articles que rend le Worker s'arrêtent à 15 h 27, le tour de 5 h n'y est plus (« Tour de la nuit : absent de la
> fenêtre »). Le briefing du 01/12 a été remplacé par cette version du soir. Le vrai test est le run de 6 h 20.

> **23 novembre 2026 — migration terminée, Mac nettoyé.** Vérifié par MOH sur le Mac : `~/firecrawl`
> supprimé, plus aucun conteneur, volume ni image Firecrawl, plus de jeton `veille-geopo.moh-geopo` dans
> `~/.claude.json` ni dans la config de Claude Desktop. **VM Colima `default` gardée** : elle sert à Vitrine
> (images `node:26-slim`, `vitrine-service:essai`) ; `colima stop` pour libérer 5 Gio, rien d'autre.
> Non vérifié : la disparition du dossier du dépôt sur le Mac et `wrangler logout`. Sur le PC : `wrangler
> whoami` OK depuis `agent géopo\worker` (4.162.0, OAuth, Workers et D1 en écriture), le PC déploie seul.
> **Piège rencontré** : `Desktop\transfert-veille\projet` est la copie du zip, **pas un dépôt git** et sans
> `node_modules` (npx y propose de télécharger wrangler : répondre `n`). Le vrai clone est
> `C:\Users\ouakl\agent géopo`. `transfert-veille` garde des secrets en clair (copie de `.dev.vars`,
> `firecrawl.env`) : à supprimer ou ranger hors du Bureau, sur accord de MOH. **Autre projet à ne pas
> confondre** : `Desktop\veille éco` = `momow-cloud/veille-ecofi`, avec 1 commit non poussé et une fonction
> « séries / indicateurs » non commitée (13 fichiers modifiés, 5 nouveaux) qui n'existe que sur ce PC : à
> commiter et pousser dans une session de ce projet-là. Rien touché au code ni à la prod.

> **22 novembre 2026 (soir) — PC Windows : installation vérifiée, Firecrawl répond en MCP.** Bilan point
> par point à la demande de MOH : Node 24.16, npm 11.13, git 2.55, `gh` sur momow-cloud ; `main` = `origin/main`
> (`2d1fec9`), seul `fiches-bpifrance.html` non suivi (prévu) ; `worker/.dev.vars` avec ses 4 clés ;
> `npm install`, build, typecheck et **189 tests verts** ; écran de connexion sur `localhost:8787` ; prod en
> HTTP 200 ; MCP `veille` répond (`etat_des_sources`, `lister_dossiers` vide) ; mémoire du projet,
> `~/.claude/CLAUDE.md` et `SIGNETS-X.md` en place, identiques au zip. **MCP Firecrawl vu répondre** :
> `firecrawl_scrape` d'un article du Guardian (Ukraine war briefing du 22/11) rend le texte, et les journaux
> du `playwright-service` local montrent les requêtes : l'appel passe bien par `localhost:3002`, pas par le
> service hébergé. Rien touché au code ni à la prod. Une session cloud propose d'attaquer le dossier Ukraine
> (dimension 1 : les acteurs), en attente de la réponse de MOH.

> **22 novembre 2026 (après-midi) — PC Windows : connexion locale et Firecrawl.** `main` avancée de
> `1b62f0e` à `3cf2378` (ff-only, poussée, sans le contournement DNS). Connexion sur `localhost:8787`
> **réussie, compte admin « MOH »**, après un faux départ : MOH tapait sa phrase de prod, or l'`APP_PASSPHRASE`
> de `worker/.dev.vars` est **une autre phrase** (celle du dev local, venue du Mac) ; 10 refus puis 429.
> Compteur vidé dans la D1 **locale** seulement (`DELETE FROM tentatives_connexion`, accord de MOH). En
> local, seul l'admin existe (Simon et User sont en D1 distante). **Firecrawl installé sur le PC** (demande
> de MOH) : MOH a activé SVM dans le BIOS, installé WSL2 et Docker Desktop (29.9.3, sans compte). Claude :
> `~/firecrawl` cloné en v2.11.162, `.env` = `firecrawl.env`, `docker-compose.override.yaml` (images ghcr
> `latest` amd64 — pas de tag v2.11.162 sur ghcr —, `pull_policy: missing`, FoundationDB dans un profil
> `fdb` donc éteint). Images ≈ 6 Go ; ≈ 3 Go de RAM en marche. Scrape vérifié (Guardian /world, 200,
> 28 572 car. de markdown). MCP `firecrawl-mcp@3.40.0` (`cmd /c npx`, `FIRECRAWL_API_URL=http://localhost:3002`)
> ajouté à `~/.claude.json` (portée user) et à `claude_desktop_config.json` ; sauvegardes `.avant-firecrawl`.
> **Pas vu répondre en MCP** : Claude Desktop à redémarrer, nouvelle session Claude Code. Les conteneurs
> n'ont pas de politique de redémarrage : après un reboot, Docker Desktop puis `docker compose up -d` dans
> `~/firecrawl`. Rien touché au code, à la prod ni aux prompts.

> **22 novembre 2026 — PC Windows et briefing du jour relu.** MOH travaille désormais depuis un **PC
> Windows** (le Mac et son Firecrawl ne sont plus la machine de référence) ; installation vérifiée par lui,
> les huit points au vert. Restent ouverts : la connexion en local jamais essayée (il doit taper sa phrase
> sur `localhost:8787`, jamais Claude) ; **Firecrawl Local absent de ce PC** (`firecrawl.env` est dans
> `transfert-veille`, ni Docker ni le MCP en place — ça ne bloque que la lecture d'un article en entier).
> Briefing du 22/11 relu : écrit par **gemini-3.6-flash**, repli tranché (voir « Prochaine étape »),
> correct avec quatre défauts de prompt listés. **Le Monde Afrique** : le flux répond et rend 20 entrées
> à chaque lecture, mais 1 seul article en 7 jours — rien de neuf depuis le 19/11 côté source, pas une
> panne de collecte. Depuis le conteneur cloud : `npm install`, build, typecheck et **189 tests verts**
> (sous Node 22, hors norme du projet). Rien déployé, rien touché au code.

> **18 novembre 2026 (nuit) — scraping : décision.** MOH a demandé pourquoi pas de scraping, puis
> s'il fallait Firecrawl Local (open source, gratuit, MCP). Décidé (« fais ce qui est mieux pour le site ») :
> rien dans l'outil ; lecture du texte complet à la demande via le MCP de Firecrawl Local dans Claude, à côté
> du MCP de la veille. Noté dans `CLAUDE.md` et « Décisions ». Puis, à sa demande, **installé** : `~/firecrawl`
> (v2.11.162, images ghcr arm64 via `docker-compose.override.yaml`, 2 workers, `.env` local) sur Colima
> (4 CPU, 5 Go) ; API `localhost:3002`, scrape vérifié (Guardian). MCP `firecrawl-mcp@3.40.0` ajouté à
> `~/.claude.json` et à Claude Desktop (sauvegardes `.avant-firecrawl`). Démarrer : `colima start` puis
> `docker compose up -d` dans `~/firecrawl`. Images ≈ 10 Go. Aucun code de l'outil touché.

> **18 novembre 2026 (nuit) — skill humanizer.** Ajoutée dans `.claude/skills/humanizer/` (blader, MIT,
> v4.0.0) pour relire les textes rédigés (analyses, notes, briefings) et chasser les tics d'IA. Adaptée au
> français dans `CLAUDE.md` : guillemets « » gardés, tiret d'incise permis quand il est correct. Branche
> `skill-humanizer` fusionnée dans `main`. Aucun code touché.

> **18 novembre 2026 (soir) — carte et semaine.** Carte : une croix (en haut à droite) ferme le
> panneau d'un sujet, en plus de « Monde entier » ; vérifiée grand écran (sombre) et mobile (clair).
> Semaine : les visiteurs ne voient plus « Angles à écrire » (la lecture prend toute la largeur).
> Non vérifié en compte visiteur dans le navigateur. 189 tests verts. Pas encore déployé.

> **18 novembre 2026 — briefing du jour relu, repli de modèle journalisé.** Horloge du Worker
> vérifiée : briefing lancé à 5 h 20 UTC, collectes de 6 h 17 à 14 h 17 UTC réussies (0 source en échec).
> Briefing du 18/11 relu : mieux que celui du 17/11 (rien de recopié, pas de doublon, liens justes, vrais
> désaccords), mais rédigé par **gemini-3.5-flash-lite** (3.8-flash et 3.6-flash écartés sans trace), court
> (1 139 tokens), avec des défauts : contresens sur le Sénat (« parti au pouvoir » pour les démocrates), titre
> absurde (Awá), rougeole et Nvidia dans l'essentiel, Iran/Yémen/Soudan absents, tour de la nuit peu visible.
> Fait : `appelerGemini` rend `echecs` (modèles abandonnés et cause) ; le briefing et les apports de sujets
> l'écrivent dans le journal (« Modèle écarté : … »). Puis, avec l'accord de MOH (« fais ce qu'il y a de mieux »),
> second tour des modèles forts avant le léger pour le briefing (`appelerGeminiExigeant`). 189 tests verts. Rien à déployer.

> **17 novembre 2026 (soir) — collecte de 18 h tombée sur ECONNRESET.** Reprise : la collecte de
> 18 h 17 UTC a échoué à l'envoi vers le Worker (`fetch failed`, `read ECONNRESET`), après 0 échec
> sur les sources ; celles de 16 h et 20 h ont réussi. Fait : nouvel essai dans `appeler`
> (`collector/src/api.ts`), seulement pour les appels rejouables (lectures, `/api/ingest`). 3 tests
> (`collector/test/api.test.ts`), 186 tests en tout, typecheck propre. Rien à déployer.

> **17 novembre 2026 (après-midi) — lieux stratégiques sur la carte.** MOH : mettre aussi les
> endroits importants en géopolitique, pas seulement les guerres et tensions. Fait :
> `LIEUX_STRATEGIQUES` (`shared/src/geo.ts`), 18 lieux en trois genres : passages (Ormuz, Bab
> el-Mandeb/Djibouti, Suez, détroits turcs, Gibraltar, Malacca, Panama, Arctique), territoires
> convoités (mer de Chine méridionale, Senkaku, Kaliningrad/Suwałki, Zanguezour, Sahara occidental,
> Chagos, Nouvelle-Calédonie), ressources (barrage de la Renaissance, Caspienne, triangle du lithium).
> Chacun a une ligne d'enjeu et ses mots-clés. Petit losange neutre (encre) sur le globe, jamais éteint ;
> liste « Lieux stratégiques » sous les points chauds ; au clic, fiche (genre, enjeu, volumes,
> derniers articles). Vu en local en 1400 px sombre (fiche Ormuz : articles justes) et 375 px clair
> (pas de débordement). 183 tests verts. Déployé (Worker `658e7ccc`, accord de MOH). Puis, à la demande de MOH, détroit de Taïwan (mots : détroit, TSMC, première chaîne d'îles ; pas « taiwan » seul, déjà grand dossier) et canal de Kiel (pas « kiel » seul : institut de Kiel).

> **17 novembre 2026 (après-midi) — tour de la nuit de Courrier international.** MOH : s'aider des
> « ce qui s'est passé dans la nuit » de Courrier international pour le briefing. Déjà collectés (flux
> `courrier-international`, un par jour vers 4-5 h, URL `pendant-que-vous-dormiez-…`), mais le flux
> n'en donne que le titre (la liste des sujets) et un chapô générique ; pas de texte intégral (règle
> RSS seul). Fait : `estTourDeLaNuit` (`shared/src/prompts.ts`) ; le prompt du briefing reçoit un bloc
> « Le tour de la nuit » (sujets du titre) et la consigne de s'en servir comme liste de contrôle,
> de chercher les autres articles sur chaque sujet et de ne citer le tour qu'à défaut (« à recouper »).
> `collector/src/briefing.ts` le garde toujours, même au-delà du plafond de 350 articles. 182 tests verts.

> **17 novembre 2026 (nuit) — étincelles sur la carte.** MOH : des étincelles sur les guerres et
> fortes tensions actuelles, avec les articles, pas seulement les grands dossiers. Fait : champ
> `niveau` (`guerre` | `tension`) sur les zones, et `POINTS_CHAUDS` (`shared/src/geo.ts`) : 16 points
> hors grands dossiers (Haïti, Venezuela, Colombie, Mexique, Groenland, Syrie, Irak, Libye,
> Afghanistan–Pakistan, Cachemire, Éthiopie–Érythrée, Somalie, Soudan du Sud, Nigeria, Mozambique,
> Thaïlande–Cambodge), chacun avec ses mots-clés, comptés comme le catalogue. Étincelles en CSS
> (halo + 4 éclats, transform/opacity, figées si mouvement réduit), rouge = guerre, ambre = tension,
> plus rapides si ça accélère ; un point sous 3 articles en 7 j s'éteint (gris). Au clic, fiche avec
> les 5 derniers articles (CarteArticle compacte, « N de plus »), aussi pour les grands dossiers.
> Liste « Autres points chauds » sous les grands dossiers. Mobile : un choix dans la liste remonte
> au globe. Vu en local (8788) en 1400 px sombre et 375 px clair. Tests 179 verts. Déployé (Worker `c06cddcf`). MOH : « beaucoup trop », déplaisant ; ramené à une
> petite étoile fixe par point, sans halo, sans animation, sans « vive » (déployé, Worker `d0384c14`).

> **17 novembre 2026 (soir) — défauts de la version mobile.** MOH : « dans briefing on ne peut pas
> avoir accès aux liens des sources ». Deux causes. (1) Rendu : `[A](…)[B](…)` donnait des `<a>`
> insécables accolés, sans point de coupure ; sur 375 px la page du 16/11 faisait 717 px de large et les
> dernières sources étaient hors écran. `rendreMarkdown` met une espace entre `</a><a`. (2) Le
> briefing du 17/11, écrit par Mistral (secours), cite `[BBC World]` au lieu de `[a12]` et recopie
> presque mot pour mot « L'essentiel » du 16/11 (que le prompt lui donnait, liens compris). Fait :
> le briefing de la veille part sans ses liens (`sansLiens`) avec « ne le recopie pas » ;
> `resoudreReferences` relie en secours un `[Nom de source]` à l'article de cette source le plus proche
> de la phrase (mots communs titre + chapô). Audit mobile de tous les écrans en prod (375 px, mesures JS) :
> pas d'autre débordement ; au doigt (`pointer: coarse`), étiquettes de source portées de 18 à 31 px,
> actions de la chronologie (étoile, Lire la source, Modifier…) à 40 px (`.cible-tactile`) ; onglet
> Chronologie sans le « · 30 à vérifier » sur téléphone pour que « Fond » tienne. 178 tests verts.
> Déployé ensuite (Worker `dffcb30d`).

> **17 novembre 2026 (soir) — vérification des chronologies.** MOH : beaucoup de dates à vérifier
> dans les grands dossiers. Fait : export des 277 jalons `a_verifier = 1` de D1 (prod), relecture un
> par un ; ceux d'avant mi-2026 de mémoire, ceux de 2026 par recherche web (presse datée). 95
> corrections (ex. séisme birman 28/03/2025 et « plus de 3 700 morts », Hwasong-20 et non 21, N'Djamena
> en février 2021, Confédération de l'AES signée le 06/07/2024 à Niamey, Sabre chassée par le Burkina
> et non le Mali, Istanbul 16/05/2025, complot Rheinmetall révélé en juillet 2024, drone lituanien
> confondu avec un incendie visant Starlink). Sauvegarde complète de la table `jalons` prise avant
> (scratchpad de la session, non durable). « Majeur » pas revu.

> **17 novembre 2026 (fin d'après-midi) — l'ancienne version reste affichée.** MOH (compte
> visiteur, téléphone) ne voyait pas la barre à 7 onglets déployée. En-têtes du site bons
> (`max-age=0, must-revalidate`) et navigation en réseau d'abord dans `sw.js` : seul un vrai
> rechargement donne le nouveau code, et une page restée ouverte n'en fait jamais. Fait :
> `components/MiseAJour.tsx` (dans la Coquille) relit `/` au retour sur la page et toutes les 30 min,
> compare le script `index-<hash>.js`, et propose « Mettre à jour » (pas de rechargement automatique,
> pour ne pas perdre un texte en cours). Piège trouvé en testant : `sw.js` servait son `/` en cache à
> ce `fetch` ; il laisse maintenant passer toute requête `cache: 'no-store'`. Vu en local : aucun faux
> avis, avis après une nouvelle construction, le bouton recharge. Cause exacte chez MOH non prouvée. Déployé ensuite (Worker `72c6c2f4`).

> **17 novembre 2026 (après-midi, fin) — marqueur des États-Unis sur la carte.** MOH : le point
> Chine–États-Unis était au milieu du Pacifique (il prenait le `centre` du cadrage, [-170, 38]).
> Fait : champ optionnel `point` dans `Zone` (`shared/src/geo.ts`), posé à [-98.5, 39.5] pour
> `f-chine-usa` ; `Carte.tsx` pose le marqueur sur `point ?? centre`, le cadrage ne change pas.
> Vu en local (grand écran, sombre) : marqueur sur les États-Unis. 173 tests verts. Déployé ensuite (Worker `554da9ae`).

> **17 novembre 2026 (après-midi, suite) — barre du bas des visiteurs.** MOH veut, pour les
> visiteurs sur téléphone : Accueil, Fil, Briefing, Carte, Catalogue, Semaine, Grands dossiers
> (membres et admin gardent leurs 5). Fait : nouvelle page `/grands-dossiers` (index ; la liste de
> l'accueil sortie dans `components/GrandsDossiers.tsx`), onglets réordonnés dans `Coquille.tsx`,
> barre resserrée au-delà de 5 (libellés 0,6 rem sur deux lignes au besoin). Vu en local en visiteur
> (compte d'essai créé puis supprimé), mobile sombre et clair ; barre admin vérifiée inchangée. Déployé ensuite (Worker `8ef91964`).

> **17 novembre 2026 (après-midi) — carte introuvable sur téléphone.** MOH : « sur téléphone je ne
> vois pas la carte » ; précisé : pas de bouton. La barre du bas des membres/admin est pleine
> (Accueil, Fil, Briefing, Dossiers, Atelier) et le seul lien était dans « Aussi », tout en bas de
> l'accueil. Fait : bouton « Carte » à droite de « Où veux-tu aller ? » (d'abord posé à côté des grands
> dossiers, mais encore sous le pli sur téléphone : MOH l'a fait remonter). Vu en local, mobile clair et sombre, grand écran. Piège noté : panneau navigateur
> de Claude masqué ⇒ `requestAnimationFrame` suspendu ⇒ MapLibre ne charge jamais son style (globe
> vide) ; ce n'est pas un bug de l'app. Déployé ensuite (Worker `13cf01e2`).

> **17 novembre 2026 (0 h 30) — sources « en panne » = 429 de Google News.** MOH : « pq des sources
> sont en pannes ? ». Constaté par le MCP : Reuters World, Chatham House, ISW, Crisis Group, toutes en
> `HTTP 429`, toutes des recherches Google News ; les flux directs étaient OK. Cause : 8 requêtes en
> parallèle depuis les IP de GitHub Actions, aggravée par deux collectes manuelles rapprochées (21 h 57
> et 22 h 09 UTC). Fait, sur son accord : `collecterTout` (collecteur) envoie les recherches Google News
> **une par une avec 2 s de pause**, en même temps que les autres flux (8 en parallèle) ; `telecharger`
> **réessaie une fois après un 429** (`Retry-After` borné à 30 s, sinon 10 s) — vaut aussi pour le
> rattrapage des chronologies. Nouvel état **`limite`** (Worker `listerSources`/`etatGeneral`, front) :
> 1 ou 2 refus 429 d'affilée, pastille ambre, « limitée » dans la barre d'état ; à 3, « panne ».
> 170 tests verts (4 nouveaux), typecheck propre. Rendu **pas vu** : la connexion locale demande la
> phrase de `.dev.vars`, lecture refusée à Claude. Déployé ensuite (Worker `bf3dd06e`) ; la
> 1re collecte avec le nouveau code (manuelle, 11 h 54 UTC) : 0 échec, Reuters World revenu.

> **17 novembre 2026 (nuit, suite) — plusieurs comptes.** La phrase de passe désigne le compte
> (pas de nom) : `APP_PASSPHRASE` = MOH (admin) ; les autres phrases sont en base (`comptes.empreinte`
> = HMAC(SESSION_SECRET, phrase), déterministe pour retrouver le compte ; changer SESSION_SECRET les
> invalide). Cookie v2 `v2.<compte>.<exp>.<sig>`, v1 accepté comme admin ; compte relu à chaque requête
> (supprimer = déconnecter). Droits dans `permis()` (`auth.ts`) : visiteur = liste blanche (GET fil,
> sujets, grands dossiers, semaine, risques, sources, état, briefings ; POST catalogue, traductions,
> semaine si pas encore faite) ; `comptes` et `avis` réservés à l'admin. Données perso filtrées par
> `compte_id` (atelier.ts, favoris, hebdo, état, export) ; MCP = admin. « Face à ta lecture » retirée de
> L'essentiel pour tout autre que MOH, et sa lecture n'entre dans le prompt que s'il le lance. Collecteur :
> 2e briefing `public: true` sans dossiers (réutilise le commun si MOH n'a aucun dossier). Front :
> `useDroits()`, onglets par rôle, pages `/autres` et `/comptes`, boutons Gemini / favoris / notes /
> jalons / dépôt risque masqués aux visiteurs, déconnexion en bas de la colonne et de l'accueil.
> 166 tests verts (6 nouveaux), typecheck propre. Vu en local (secrets jetables, comptes d'essai
> supprimés ensuite) : visiteur grand écran sombre et mobile clair, membre (« Les autres », dossiers
> vides), admin (Comptes, feuille de création). Déployé ensuite (Worker `6a8c1fb7`).

> **17 novembre 2026 (nuit) — page d'un grand dossier refaite.** MOH : « la page des grands dossiers
> n'est pas du tout optimale ». Mesuré en prod (Ukraine, 1 024 px) : 11 400 px d'un seul tenant, dont
> 3 800 de risque pays (Hongrie d'abord, Ukraine en dernier) et 6 000 de chronologie. Fait, sur son
> accord : **quatre onglets** collés sous le titre (Situation, Chronologie, Presse, Fond & risque),
> chacun avec son adresse (`/grands-dossiers/:id/:onglet?`, changement d'onglet en `replace`) ;
> la carte et les puces de sujet ouvrent directement la chronologie. **Risque pays** en tableau
> compact (`RisquesPays compact enTete=…`) : pays du théâtre (`ZONES.pays`) en tête et déplié,
> voisins en une ligne qu'on déplie ; `/sources` garde les cartes. **Chronologie** repliée
> (`lib/chronologie.ts` : « 12 derniers mois » ouvert, puis une rubrique par année), bouton
> « Relire les N à vérifier » en premier. **L'essentiel** découpé à ses `##` en parties repliables
> (« Où on en est » et « À surveiller » ouvertes) ; sources regroupées en fin de puce
> (`rendreMarkdown(…, { sourcesEnFin })`, sans doublon). Vu en local sur une copie des tables jalons,
> risques, essentiels, fonds de prod : grand écran sombre et clair, mobile clair (les 4 onglets
> tiennent en 375 px). Ukraine : 2 200 px sur Situation, 1 900 sur Chronologie. 160 tests verts,
> typecheck propre. Déployé ensuite (Worker `f075afb7`).

> **17 novembre 2026 (nuit) — secours de Gemini.** MOH : « on est obligé de passer par Gemini ? ».
> Quota constaté : 20 requêtes/jour par modèle flash. GitHub Models vérifié : fermé le 30/07/2026.
> Retenu : Cloudflare Workers AI, offre gratuite du compte existant (10 000 neurones/j, sans carte,
> sans nouveau secret), Mistral Small 3.1 (format `messages` / `response` documenté, bon en français).
> `appelerGemini` accepte `secours` (essayé après l'échec du 1er tour, avant la pause du 2e ; jamais
> avec un PDF joint). Worker : `src/secours.ts`, liaison `AI`, 7 routes de `app.ts`, route
> `POST /api/ingest/ia` pour le collecteur (`secoursParWorker`, briefing, sujets, tri, jalons).
> 157 tests verts (4 nouveaux), typecheck propre. Groq (1 000 req/j annoncées, inscription) écarté pour
> l'instant : demande un compte, chiffres non confirmés par une source officielle.

> **16 novembre 2026 (nuit, fin) — le trou des chronologies.** MOH : « comble le trou entre fin 2024
> et novembre 2026 ». Recherche RSS Google News datée (`after:` / `before:`, vérifiée : elle respecte
> les bornes), mois par mois, FR + EN, requêtes par dossier (`REQUETES`, `collector/src/rattrapage.ts`) :
> ~380 titres sur 24 mois en 4 s (essai réel, Sahel). Un appel Gemini par dossier (`promptRattrapage`) :
> seulement ce que les titres établissent, chaque jalon cite ses titres [tN] (sinon écarté), le lien du
> premier est gardé. Origine `presse`, à vérifier, colonne `lien` (migration 0014), « Lire la source »
> sur la page. 3e étape de `npm run jalons` (un dossier par collecte, budget 4 min, arrêt net à 7 min),
> `--seulement=jour|histoire|rattrapage`, workflow manuel `chronologies.yml`. Défaut trouvé par test :
> « Titre - Ouest-France » gardait l'éditeur (coupe au dernier « - » entouré d'espaces). 152 tests verts.

> **16 novembre 2026 (nuit, fin) — chronologies qui se remplissent.** MOH : « la chronologie sert à
> rien, tu ne la remplis pas ». Prod : 2 jalons en tout (Estonie, Iran, 15/11), aucun historique.
> Causes : l'historique ne venait que du bouton « Proposer les jalons antérieurs » (jamais cliqué) ;
> le passage quotidien était réglé pour ne rien garder (« zéro est la réponse la plus fréquente »,
> deux au plus) ; un seul passage réussi. Fait : `chronologie.ts` remplit d'abord l'historique des
> grands dossiers qui n'en ont pas (`sansHistoire` dans `GET /api/ingest/jalons` : ni jalon
> `modele` ni clé `jalons_histoire:<front>` dans `meta`), 2 par passage, via
> `POST /api/ingest/jalons/histoire` (« à vérifier ») ; réponse vide = marqué fait, illisible = réessayé.
> `CRITERES_JALON` élargis (escalade, négociation, sommet qui engage), trois au plus par dossier,
> passage toutes les 11 h au lieu de 20. 147 tests verts, typecheck propre. README mis à jour.
> 1re collecte en prod coupée à 10 min (requête Gemini pendue sur Gaza) : délai de 90 s par
> requête (`fetch` avec `AbortSignal.timeout`), passage du jour d'abord, historique dans un budget de
> 4 min. 2e collecte : tout passé.

> **16 novembre 2026 (nuit, fin) — fiches de risque pays.** Idée de MOH : récupérer les analyses
> risque pays de Bpifrance (PDF par pays). Le scraping est exclu par les règles du projet : c'est donc
> MOH qui télécharge le PDF et le dépose (« Déposer une fiche risque (PDF) », page d'un grand dossier
> et écran Sources). Gemini lit le PDF (`appelerGemini` accepte `fichiers`, en `inlineData`) et rend
> une fiche : pays ISO-3, notes recopiées, date, tendance, 3 à 5 points reformulés plafonnés à 600
> caractères. Le PDF n'est pas gardé. Table `risques_pays` (migration 0013), une fiche par pays,
> remplacée au dépôt suivant (le lien précédent est gardé si aucun n'est donné). Servie à « L'essentiel »
> (rubrique « Face au risque pays », pays du théâtre via `ZONES` + `versIso`), à l'atelier
> (oublis, angles morts, contradiction), au briefing (notes et dates seulement) et au MCP
> (`lire_risques_pays`). Consigne commune `CONSIGNE_RISQUES` : point de comparaison, jamais source de
> faits ; fiche de plus de 180 jours marquée ANCIENNE. 145 tests verts, typecheck propre ; vu en
> local (instance :8789, D1 jetable dans le scratchpad, deux fiches [ESSAI]) : mobile clair, grand
> écran sombre, fenêtre de dépôt, erreur 503 sans clé Gemini bien affichée.

> **16 novembre 2026 (nuit, fin) — raccourcis clavier retirés.** Demande de MOH : « enlève les
> raccourcis ». Retirés : palette ⌘K (`Palette.tsx` supprimé), aide « ? », boutons « Commandes / Aide »
> de la barre d'état, tous les `useRaccourcis` (fil terminal, accueil, semaine, carte, catalogue, grand
> dossier), ⌘ Entrée dans les zones de saisie, les `<kbd>` et les « (x) » dans les infobulles, le store
> `useInterface`, la note rapide `c` (les notes restent dans le fil, le carnet, les dossiers).
> `lib/clavier.ts` ne garde que `useGrandEcran` et `scoreFlou`. Carte : bouton « Monde entier » à la place
> de `0` / Échap. Échap ferme toujours une fenêtre. README, CLAUDE.md et la mémoire mis à jour (ne pas en
> rajouter). 140 tests verts (4 tests de raccourcis retirés), typecheck propre ; vérifié en local (fil,
> carte, accueil, grand écran sombre ; ⌘K et `g d` ne font plus rien). Déployé : Worker `e95a6fbe`.

> **16 novembre 2026 (nuit, suite) — création d'un dossier pas à pas.** MOH : « continue à améliorer
> le site ». Le blocage reste 0 dossier : on allège la création dans le site, sans IA. Feuille en
> 10 étapes : le sujet (choisir un grand dossier pré-remplit titre et mots-clés, sans écraser ce qui
> a été saisi), la grille une question à la fois (`GRILLE_ANALYSE`, « Passer » si vide, ⌘ Entrée),
> puis thèse et indicateurs. L'état des lieux est assemblé en sections `## Dimension` (seulement celles
> remplies, `web/src/lib/nouveauDossier.ts`, testé). « Créer déjà » dès l'étape 1. Brouillon gardé en
> localStorage (« Brouillon repris · Repartir de zéro »). `/dossiers?nouveau` ouvre la feuille. Aperçu des cartes sans les `##` bruts. 144 tests verts, typecheck propre ;
> vérifié en local (instance :8789, phrase et D1 d'essai dans le scratchpad, rien dans la D1 locale de
> MOH) : grand écran sombre, mobile clair, palette, dossier créé avec les bons champs. Dans le panneau
> navigateur de Claude, le service worker n'atteint pas le réseau (ERR_FAILED) : le désinscrire pour
> tester ; pas vu de problème en prod. Déployé : Worker `5d0a3b08`.

> **16 novembre 2026 (nuit) — collecteur plus résistant aux pannes de Gemini.** Preuve dans les logs
> Actions : collecte de 18 h 34, tous les modèles en **503 « high demand »** (apports sautés) et tri
> « réponse illisible (479 caractères) » sans rien pour diagnostiquer. `appelerGemini` accepte
> `secondTourApresMs` : si tout a échoué pour une cause passagère (429, 5xx, réseau, réponse vide),
> une pause puis un second tour sur la liste ; jamais après 400/401/403. Le collecteur (tri, apports,
> briefing, jalons) attend `SECOND_TOUR_COLLECTEUR_MS` = 60 s ; le Worker n'en use pas. `lireReponseTri`
> tolère une liste nue, une clé renommée (seul tableau de l'objet) et des objets `{ref}` ; un tri
> illisible affiche désormais les 500 premiers caractères. 142 tests verts, typecheck propre.
> Rien à voir dans le navigateur. **Ne joue qu'une fois `main` poussée** (Actions lit `main`).

> **16 novembre 2026 (soir, avis) — utile / inutile sur les sorties de l'IA.** Fin du point 3 de
> la boucle. Composant `AvisIa` (👍 / 👎, motifs selon le verdict, commentaire ; second appui = retrait)
> sous le briefing, les réponses de l'atelier, « L'essentiel », « Le fond », « Ça rappelle… » et la
> lecture de la semaine. Clé = type + objet + **version** (`creeLe`), car les fiches en cache sont
> écrasées quand on les refait ; l'avis garde une **copie du contenu** jugé (envoyée au 1er avis ou au
> changement de verdict). Migration **0012** (`avis`), routes `GET/PUT /avis`, `DELETE /avis/:cle`,
> `GET /avis/bilan` ; bilan en bas de Sources (par type, motifs, « À corriger d'abord ») ; avis dans
> l'export JSON (`avisIa`). 139 tests verts, typecheck propre ; vérifié en local (briefing d'essai
> inséré puis retiré) : avis + motif + commentaire, relu au rechargement, bilan sur mobile sombre. Déployé : Worker `639476eb`.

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

> **16 novembre 2026 (nuit, suite) — « Le fond » des grands dossiers.** MOH n'a pas le temps
> d'écrire ses dossiers ; il veut que l'outil comprenne lui-même, à partir de Diploweb et des
> analyses, les acteurs, les enjeux et l'histoire, avec des **N.B. historiques** sur chaque grand
> dossier (« l'histoire est extrêmement importante »). Ajouté : migration **0009** (table `fonds`),
> `promptFond` (acteurs : veut / ligne rouge / leviers / contraintes ; enjeux ; N.B. historiques
> datés avec « *Aujourd'hui :* » ; lectures qui s'opposent ; ce qui vient de la mémoire de Gemini
> finit par « (mémoire) »). Route `POST /fronts/:id/fond` (analyses de fond sur 365 j, 40 au plus,
> puis 25 affaires du mois, chronologie), en cache ; rubrique « Le fond » sur la page d'un grand
> dossier, touche `f`, « à refaire » à 30 j. Outil MCP **`lire_grand_dossier`** (fond, essentiel,
> grands moments) pour que Claude s'en serve aussi. 126 tests verts, typecheck propre ; vérifié
> en local (instance :8789, phrase générée ; fiche d'essai insérée puis retirée) : mobile clair,
> grand écran sombre. Pas d'appel Gemini réel. Déployé et poussé avec l'accord de MOH (Worker `8d49758f`). Note : en local,
> un vieux service worker servait l'ancien bundle (désinscrit à la main).

> **16 novembre 2026 (fin d'après-midi) : mesure du plafond de 350 articles du briefing.**
> Question de MOH : pourquoi 350 ? C'est `MAX_ARTICLES` (`collector/src/briefing.ts`), posé à la
> v1 par prudence, sans mesure ; le Worker en renvoie 600 au plus. Mesuré en prod (D1, lecture
> seule) : **briefing du 16/11 : 426 articles dans la fenêtre, 76 écartés, tous publiés avant le
> début des 24 h** (perte quasi nulle). Mais à 17 h 50 la fenêtre en compte **796** (43 sources ;
> AP 81, Reuters 80, Al Jazeera 73, SCMP 66) : un jour chargé, le plafond couperait la moitié.
> Taille du prompt réel (sans dossier) : 350 articles ≈ 112 k caractères (~32 k tokens estimés),
> 600 ≈ 186 k (~53 k), 796 ≈ 247 k (~70 k). Ajouté : `appelerGemini` renvoie `jetons`
> (usageMetadata) ; le briefing logge articles écartés, heure de coupure, taille du prompt et
> tokens réels. 125 tests verts, typecheck propre. Pas d'appel Gemini réel (pas de clé en local).

> **16 novembre 2026 (nuit) — lien archive.ph sur les articles payants.** Demande de MOH :
> passer par archive.md / archive.ph pour lire vraiment les articles payants. Choix (validé par
> lui) : un **simple lien**, l'outil ne va rien chercher, les règles « RSS seulement » et
> « jamais le texte intégral » tiennent. `lienArchive()` dans `shared/src/constantes.ts`
> (`https://archive.ph/newest/<url>`). Partout où un article payant apparaît : icône d'archive
> sur la carte mobile, bouton « Lire archivé » et touche `l` dans le terminal, « Archivé » dans le
> suivi d'un sujet, lien dans les lectures d'un grand dossier et les articles d'une pièce, champ
> `archive` dans `rechercher_articles` (MCP). 121 tests verts, typecheck propre ; vérifié en
> local (terminal sombre, mobile clair, `l` ouvre la bonne URL). Déployé : Worker `45a0f70c`.
> **Suite, même nuit : MOH essaie 5-6 articles, aucun ne marche.** Cause : archive.ph ne trouve
> que l'adresse **exacte**, or la collecte gardait l'URL canonique (sans www, sans slash final ;
> `?syn-…` du FT gardé). Correctif : `nettoyerUrl()` (pistage retiré, www et slash gardés) pour
> l'URL stockée, `normaliserUrl()` seulement pour l'identifiant (ids inchangés) ; `lienArchive()`
> retire les paramètres et rétablit www / slash pour les anciens articles (`SANS_WWW`,
> `AVEC_SLASH`). Vérifié sur archive.ph : NYT, FT, Foreign Policy, WaPo en entier ; Nikkei,
> Foreign Affairs, Monde diplo trouvés. **Pas d'instantané** pour Le Monde, Libé, Courrier,
> Jeune Afrique, Le Temps, SCMP (personne ne les archive) ; Figaro : instantané vide.
> Correctif déployé : Worker `34202841` ; la collecte (Actions, depuis main) garde l’URL publiée.
> **Puis, à la demande de MOH : lien gardé seulement là où il marche** (`ARCHIVE_LISIBLE`,
> `shared/src/constantes.ts`) : NYT, FT, WaPo, Foreign Policy, Foreign Affairs, Nikkei Asia,
> Monde diplo (article entier vu sur archive.ph, un chacun). Ailleurs, pas de lien ni de touche
> `l`. The Economist ajouté aux écartés (instantané vide). Déployé : Worker `279c7a62`.

> **16 novembre 2026 (soir) — thèse, indicateurs, grille.** MOH demande comment mieux comprendre
> les grands dossiers et ne rien oublier ; il choisit « code d'abord ». Migration **0008** (dossiers :
> `these`, `indicateurs` JSON, `front_id`). Un dossier se **rattache à un grand dossier** (select
> « Grand dossier éclairé », d'office depuis le catalogue si un seul front choisi ; validé contre
> `FRONTS`). **L'essentiel** reçoit la lecture des dossiers actifs rattachés : sections « Face à ta
> lecture » (Conforte / Contredit / A vieilli / Absent) et « Ses indicateurs » ; bandeau sous la fiche
> (« Confrontée à ta lecture… », « ta lecture a changé depuis : à refaire »). **Briefing** : thèse
> et indicateurs numérotés I1…, ligne « ⚑ Indicateur » quand un fait les touche. **Grille**
> `GRILLE_ANALYSE` + `MODELE_ETAT` (constantes) : aide-mémoire dépliable sous l'état des lieux,
> consignes du MCP `creer_dossier`. **Atelier** : action `oublis` « Qu'est-ce que j'oublie ? »
> (grille dimension par dimension, couverture de la sélection par langue / type / source via
> `decrireCouverture`, 3 trous à combler). MCP : `these`, `indicateurs`, `front_id` sur
> créer / modifier. Vérifié en local (instance d'essai :8789 avec phrase générée, sans lire celle
> de MOH ; dossier d'essai supprimé) : dossier sur téléphone clair, grand dossier en sombre.
> Pas d'appel Gemini réel. 120 tests verts, typecheck propre. Déployé et poussé avec l'accord de
> MOH (Worker `f4b38854`).

> **16 novembre 2026 — page d'un grand dossier enrichie.** Demande de MOH : les grands moments,
> ce qu'il faut savoir absolument, les articles importants. `/grands-dossiers/:id` montre
> maintenant, dans l'ordre : **L'essentiel** (fiche Gemini « où on en est / ce qu'il faut avoir
> en tête / désaccords / à surveiller », d'après les affaires de 21 j, les analyses de 90 j et
> la chronologie ; cache en table `essentiels`, `e` ou « Refaire », signalée « à refaire » après
> 3 j ; `promptEssentiel`), **Les grands moments** (jalons `majeur`, étoile dans la chronologie,
> case dans la feuille ; « Proposer les jalons antérieurs » en marque 5 à 8 d'office), **À chaud**
> (vue « du moment » filtrée, un appui ouvre le sujet), **Analyses de fond** (sources revue,
> think-tank, institution, 90 j), **Tes favoris**, puis toute la chronologie. Sur grand écran,
> les articles passent dans une colonne à droite. Migration 0007, routes `GET /fronts/:id/page`
> et `POST /fronts/:id/essentiel`. Vérifié en local (8788, données d'essai retirées) : grand
> écran sombre, téléphone clair, étoile, ouverture d'un sujet. Pas de clé Gemini en local : la
> fiche réelle n'a pas été générée. 117 tests verts, typecheck propre. Déployé et poussé avec l'accord de MOH (Worker `6aa1ae9a`).

> Notes sorties de HANDOFF.md, la plus récente en haut. Ne pas lire en entier : grep, puis sed.

> **15 novembre 2026 (soir) — bilan et HANDOFF remis au court.** MOH demande ce qui peut être
> mieux. Constat vérifié par le MCP : 0 dossier, 0 note ; briefing du 15/11 correct mais
> générique faute de dossiers. Conclusion : arrêter d'ajouter des fonctions, créer les dossiers,
> puis construire la boucle de publication. « Prochaine étape » réduite à 3 actions + une liste
> « à vérifier » ; l'ancienne version est en tête de `HANDOFF-archive.md`. Aucun code modifié.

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

> **Ancienne « Prochaine étape » (remplacée le 15/11 au soir), telle quelle :**
>
> **Chronologies des grands dossiers + « Ça rappelle… » (15/11, nuit, très très tard)** : **déployé
> et poussé** (Worker `e3a95c63`, migration 0006 appliquée en prod : tables `jalons`,
> `precedents`, `meta` présentes ; `/grands-dossiers/f-ukraine` répond 200, le bundle servi
> contient la page ; `/api/fronts/…/jalons` répond 401 sans session). Le premier passage
> `npm run jalons` tournera avec la prochaine collecte planifiée. À faire :
> 1. sur l'Ukraine, « Proposer les jalons antérieurs » (premier vrai appel Gemini : qualité des
>    dates ? jalons inventés ?) ; MOH valide ou corrige ;
> 2. « Ça rappelle… » sur 2 ou 3 sujets réels (`h` dans le fil) : précédents pertinents ou
>    convenus ? régler `promptPrecedents` ;
> 3. le lendemain, journal de la collecte : ligne « Jalons depuis… » et jalons « veille » créés
>    (critères dans `CRITERES_JALON`, `shared/src/prompts.ts`).
> Suites possibles : outil MCP `lire_chronologie` ; croisements entre grands dossiers (un sujet
> rangé sous deux dossiers) ; courbes d'attention 30/90 j ; échéances à venir ; lecture hebdo.
> Décidé sans lui demander (à confirmer) : l'avant-novembre 2026 vient de ses jalons et des
> propositions de mémoire de Gemini marquées « à vérifier », **pas** d'API Wikipédia (règle
> « RSS seulement » gardée).
>
> **Grands dossiers en cours sur l'accueil (15/11, nuit, très tard)** : **déployé** (Worker
> `aec359c3`, le bundle servi contient la rubrique ; pas poussé). Revoir avec lui la liste `FRONTS` (affaires à ajouter ou
> retirer, mots-clés trop larges ou trop étroits d'après les comptes 7 j).
>
> **Accueil en blocs + terminal adouci (15/11, nuit, tard)** : **déployé** (Worker `83887ad3`,
> `/fil` répond 200, le bundle servi contient l'accueil ; pas poussé). Recueillir l'avis de MOH (blocs qui manquent, ordre, « moins
> agressif » suffisant ou à pousser sur le fil terminal lui-même : lignes, contrastes).
>
> **Fil terminal (15/11, nuit, fin) : clic = détail à droite, double-clic / `Entrée` = en grand,
> « Voir l'original » au survol** : **déployé** (Worker `ffcf3932`, le bundle servi contient
> « Voir l'original » ; pas poussé). MOH l'essaie en prod ; vérifier aussi le thème clair.
>
> **Terminal (15/11, nuit) : défilement réparé et traduction à la demande, déployés** (Worker
> `cd5764bd`, migration 0005 appliquée en prod, `/api/traductions` répond 401 sans session ;
> pas poussé). MOH essaie `t` sur un article anglais en prod : vérifier la qualité de la traduction (`promptTraduction`) et que le
> quota lite tient. Suites possibles du terminal, à voir avec lui.
>
> **Outil MCP `supprimer_dossier` (15/11, nuit) : déployé et poussé** (version Worker `3cb2ccd1`).
> Reste à rafraîchir le connecteur `veille` (Réglages → Connecteurs) et ouvrir une nouvelle session.
> Ensuite, supprimer le dossier d'essai « [ESSAI] Iran–Golfe… » s'il ne sert plus (ou le garder
> comme vrai dossier en resserrant ses mots-clés). `creer_dossier` et `modifier_dossier` sont en
> prod et ont servi (dossier d'essai créé le 15/11 au soir). Suite : **créer avec MOH ses 5 à 10
> premiers dossiers** par le MCP. Format : titre court ; état des lieux (faits acquis, thèse
> provisoire, questions ouvertes, ce qui le ferait changer d'avis) ; 5 à 15 mots-clés FR + EN.
> L'état des lieux est **son** texte : Claude le met en forme, ne le rédige pas. Leçon du premier
> essai : éviter les mots-clés génériques seuls (« tanker », « pétrolier »). Candidats : Ukraine
> négociations ; Chine-États-Unis semi-conducteurs ; mer de Chine du Sud et ASEAN ; RDC-Rwanda ;
> Russie sanctions et flotte fantôme, mer Noire ; triangle Trump-Xi-Poutine.
>
> **Rattrapage du briefing (15/11) : en ligne et poussé** (Worker `2ad895c8`). Vérifié en prod :
> la collecte lancée à 18 h 49 UTC finit par « Pas de briefing : briefing du 2026-11-15 déjà
> fait ». Le cron Briefing n'avait pas sauté mais tourné avec 7 h 30 de retard (12 h 49 UTC) ;
> le planifié passe donc lui aussi `--si-absent` pour ne pas écraser un rattrapage. Le chemin
> « rattrapage réel » (briefing absent après 6 h) n'a pas encore servi : à constater un matin
> où le cron traîne (journal de la collecte de ~7 h 17 Paris).
>
> **18 nouvelles sources** (15/11, dont 14 via Google News) : en production. Collecte lancée à la
> main le 15/11 vers 10 h (run 43702791642) : 54 sources, 1 255 articles, 0 échec depuis GitHub
> Actions, tri 200 jugés / 71 écartés, 377 écritures ; toutes « ok » dans `etat_des_sources`.
> International Crisis Group (flux direct figé depuis le 30/10) passé par Google News le 15/11. Surveiller dans l'onglet Sources si Google limite les requêtes depuis GitHub Actions,
> et dans « Écartés » si le tri sur titre seul tient avec AP. Si AP noie le fil, le retirer.
>
> **Catalogue et repli de la colonne droite** (15/11) : **en ligne et poussés** (`25956df`,
> version Worker `7d266ba6`). MOH l'essaie : cibles qui manquent, mots-clés
> trop larges (comptes 7 j anormalement hauts : « Défense », « Commerce » ?), réglage dans
> `shared/src/catalogue.ts`. Idée suivante possible : compteurs du catalogue en « nouveaux 24 h ».
>
> **Tri géopolitique en ligne** (déployé, poussé, deux collectes lancées à la main le 14/11).
> Le reste des ~750 articles non triés se trie à 200 par collecte (quelques heures). MOH relit la
> vue « Écartés » ; cas limites connus : visite du pape au Pérou (écartée en FR, gardée en EN),
> Eurovision sous angle géopolitique, Oscars/Palestine, procès Zecler. Réglage : `promptTri`.
> Toujours en attente : sujets liés en prod après collecte, relecture de « Du moment ».
>
> **Déploiement fait** (dépôt, D1, Worker, secrets, collecte, briefing). Suite, avec MOH :
>
> 0. **Sujets : MOH doit relire le fil lui-même** (Claude a fait une revue et corrigé cinq points
>    le 14/11). À surveiller : les fusions (`meme_que` + « sujets proches ») prennent-elles
>    enfin Nvidia, Trump-Xi-Poutine, pape FR/EN ? Sinon, fusion déterministe quand les voisins
>    partagent 3 mots rares. Banc d'essai : export D1 + `regrouper` (voir journal). Le plafond
>    de 30 sujets par passage limite plus que celui de 100 articles.
> 1. **Vérifier le briefing de demain** : le correctif « sans dossier » (prompt + garde-fou
>    `retirerSection`) n'a pas encore tourné avec le vrai Gemini.
> 2. **Créer avec MOH ses 5 à 10 premiers dossiers** (avec état des lieux) : c'est ce qui rend le
>    briefing utile.
> 3. Pourquoi `gemini-3.6-flash` et pas `3.8-flash` ? Probablement quota au palier gratuit.
> 4. Reste à vérifier : PWA installée sur son téléphone (service worker jamais testé).
>
> Ensuite : relire avec lui un briefing fait **avec** dossiers pour ajuster `shared/src/prompts.ts`.
>
> **Secrets** : ne jamais lire le terminal de MOH juste après une génération (`node -e …`) : la
> valeur y est en clair. Vérifier avec `wrangler secret list` / `gh secret list` (noms seulement).
> Hors du dossier `worker`, les commandes wrangler demandent `--name veille-geopo`.

> **15 novembre 2026 (nuit, fin) — fil terminal : clic, double-clic, « Voir l'original ».**
> Demande de MOH. Clic sur une ligne : sélection et colonne de droite dépliée si elle était
> repliée. Double-clic (ou `Entrée`) : sujet **en grand** à la place du fil (contenu centré,
> 48 rem), `Échap` ou le bouton réduire pour revenir ; `j`/`k` marchent toujours. `o` ouvre
> l'original (`Entrée` ne le fait plus). Dans la chronologie d'un sujet, un lien « Voir
> l'original » apparaît au survol de chaque article (toujours visible sur écran tactile) ; le
> bouton « Ouvrir » du détail s'appelle « Voir l'original ». État `detailAgrandi` dans
> `useMiseEnPage`, non mémorisé. Aide `?` et README à jour. Vérifié en local à 1440 px (clic,
> double-clic, Échap, survol). 105 tests verts. Déployé avec l'accord de MOH (Worker `ffcf3932`).

> **15 novembre 2026 (nuit, suite) — terminal : défilement réparé, traduction à la demande.**
> Bug : la grille du mode terminal n'avait pas de hauteur de ligne fixée ; la ligne grandissait
> avec le contenu, `overflow-hidden` coupait tout, donc ni le fil ni le détail ne défilaient et la
> suite (pagination) ne se chargeait jamais. Correctif `grid-rows-[minmax(0,1fr)]` (fil et
> Catalogue) + chargement de la suite au défilement en plus de la sentinelle (vérifié : 30 → 117
> lignes en vue « Tout » ; « Du moment » reste plafonné à 60 affaires, exprès). Traduction :
> touche `t` / bouton « Traduire » (détail du terminal, carte mobile), mode global mémorisé ;
> traduit titre et extrait (jamais le texte intégral) des articles hors sujet, et les titres de
> la chronologie d'un sujet. `POST /api/traductions` (40 ids max, lots groupés côté front),
> modèles lite d'abord, cache en D1 (migration **0005**, table `traductions`). Vérifié en local
> avec une traduction factice (pas de clé Gemini en local) : desktop sombre, mobile clair.
> 105 tests verts. Déployé avec l'accord de MOH (Worker `cd5764bd`, 0005 appliquée) ; pas
> encore appelé en prod (il faut la session de MOH).

> **15 novembre 2026 (nuit) — premier dossier par le MCP, outil `supprimer_dossier`.** Le
> connecteur rafraîchi expose bien `creer_dossier` : dossier « [ESSAI] Iran–Golfe : détroits et
> bases américaines » créé en prod (id `a2332cd3…`), 30 articles rattachés à la lecture. Bruit
> dû aux mots-clés trop larges : « tanker » (Mississippi, flotte fantôme russe), « pétrolier »
> (blocus de Cuba), « Gardiens de la révolution » (Lahav 433). À la demande de MOH, ajout de
> `supprimer_dossier` (titre exact exigé en confirmation, notes gardées et détachées, annotation
> MCP `destructiveHint`). 103 tests verts, typecheck propre. Déployé (Worker `3cb2ccd1`, `/mcp`
> répond 401 sans jeton) et poussé avec l'accord de MOH ; pas encore appelé en prod.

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

> **14 novembre 2026 (nuit, fin) — fil en trois onglets : du jour, du moment, tout.** Demande de
> MOH : une partie « information du jour » et une « information du moment » avec les liens vers
> d'autres articles. Fait : `GET /api/articles?vue=jour` (24 h, groupé) et `?vue=moment`
> (`listerMoment` : sujets ≥ 3 articles et 2 sources, actifs sur 7 j, classés par articles en
> 72 h, une ligne par sujet, sans pagination ; filtres appliqués aux articles récents) ; filtres
> SQL extraits dans `conditionsFiltres`. **Sujets liés** : migration 0003 (`sujets.lies`, JSON),
> calculés par le collecteur (`sujetsLies` : `sujetsVoisins` avec rareté jugée sur tout le lot,
> articles seuls compris, 1 %, 2 mots communs, liste `MOTS_GENERIQUES_LIENS`), envoyés avec les
> apports, remappés en cas de fusion ; `GET /api/sujets/:id` renvoie `lies`. Réglage sur une
> collecte locale réelle (730 articles, 71 sujets) : 19 sujets liés, tous justes (Nvidia, RDC /
> Ebola, Kushner / pourparlers, Apec / Trump-Xi-Poutine) ; sans la rareté globale, Gaza ↔ Ukraine
> par « killed, injured ». Bug corrigé au passage : `envoyerSujets` n'envoyait que les champs
> connus. Front : `OngletsVue` (mobile et terminal, touche `v`, palette), lignes « J+n » / « +n »
> dans « du moment », « ↺ n j » dans « du jour », `SuiviSujet` (chronologie + sujets liés ouverts
> sur place avec retour) dans le panneau terminal et la feuille mobile. Vérifié au navigateur :
> terminal sombre 1440 px, mobile clair. 89 tests verts, typecheck propre. Déployé (migration 0003 appliquée, colonne `lies` vérifiée
> en prod) et poussé (`dd17007`).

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

## Ancienne section « Prochaine étape » (retirée de HANDOFF.md le 21/12/2026)

**Lecture dans le panneau : décodage des liens Google News vérifié en prod le 21/12 (rien à faire).** Collecte de 00 h 17 UTC : « 40 lien(s) Google News remplacé(s) », aucun 429 ; sur les 100 derniers articles, plus aucun lien `news.google.com`, Reuters et AP sur leur adresse réelle. Si un jour « non décodé (batchexecute 429) » revient à chaque collecte : baisser à 15 par collecte ou allonger la pause.

**GitHub Actions : dépôts passés en public le 18/12 (décision de MOH : « fais ce qu'il y a de mieux »).** Le quota de 2 000 min
du compte momow-cloud était épuisé depuis le 18/12 vers 4 h (collectes et briefings des deux veilles en échec, « spending limit »).
En public, les minutes sont illimitées et gratuites. Contrôlé avant : historiques sans secret, aucun `pull_request_target`, les PR de
fork n'ont pas les secrets et attendent une approbation (« first_time_contributors »). Désormais visibles de tous : le code,
`HANDOFF.md`, `CLAUDE.md`, l'adresse du Worker et l'e-mail des commits. **Ne jamais rien committer de secret** (règle déjà en place).
Éco : `timeout-minutes` de la collecte porté à 20 le 18/12 (commit `416f3a3` de veille-ecofi, poussé).
Si un jour on repasse en privé : ~3 400 min/mois au rythme actuel, donc réduire d'abord (collecte toutes les 4 h).

Firecrawl (cloud, offre gratuite) : 50 % des 1 000 crédits consommés le 11/12, renouvelés le 25/12. Le mail propose d'ajouter une
carte (1 500 crédits, puis passage automatique à 19 $/mois) : **refusé d'office**, contrainte 0 €. Lecture d'articles : Firecrawl Local.

**Briefing du 15/12 relu (premier après les trois déploiements du 14/12) : tout tient.** Zéro remarque Bpifrance ;
signaux faibles sans chute creuse (un seul faible : « nouveaux billets en euros », anecdotique) ; pas de section « Désaccords » ;
« Prompt : 289 226 caractères », 962 articles, aucune ligne « Fenêtre de 24 h » (rien d'écarté) ; écrit par 3.6-flash
(3.8 en 503). Collecte de 06 h 17 UTC : « délai dépassé (180 s) » a joué à la place du « fetch failed », « sujets » en 3 min 42.
**Rien à régler.** Juger encore « Désaccords » quand la section reviendra (bilans qui montent, arrondis).

**Briefing par mail : abonnement par adresse depuis le 05/12 au soir (Worker `7adf658f`, migration 0017)** — le compte visiteur est partagé, une adresse par compte faisait voir l'adresse de l'abonné à tous les visiteurs. **Historique** : déployé d'abord (Worker `20e2e45b`, accord de MOH « fais tout seul »), secrets GMAIL_ADRESSE et GMAIL_MOT_DE_PASSE posés par MOH (vérifié par wrangler secret list) ; envoi par le Gmail de MOH** (Brevo abandonné :
inscription trop lourde, décision de MOH). À MOH : validation en deux étapes Google, mot de passe d'application
(myaccount.google.com/apppasswords), `npx wrangler secret put GMAIL_ADRESSE` et `GMAIL_MOT_DE_PASSE` depuis `worker/`
(README §3.7) (pas besoin de redéployer : migration 0016 en prod, tables vérifiées ; `/api/abonnement` 401 sans session, lien de confirmation inconnu 404). Ensuite : s'abonner soi-même depuis la page Briefing, confirmer, et
vérifier le lendemain vers 6 h 30 l'arrivée du mail. **Jamais testé contre le vrai smtp.gmail.com** : premier vrai essai = le mail
de confirmation.

**Interface sans « Gemini » ni « IA » (05/12) : déployée** (Worker `8542daa1`, accord de MOH ; bundle servi vérifié, zéro « Gemini »).

**Synthèse de la semaine des visiteurs à la Diploweb (05/12) : déployée** (Worker `7cfd17d5`, accord de MOH ; bundle servi
avec « Écrire la synthèse »). À faire : connecté en visiteur, « Écrire la synthèse » et juger le premier texte contre une synthèse d'Axelle Degans :
intertitres éditoriaux, ouvertures par pays, longueur (1 200 à 1 800 mots), aucun fait hors des extraits. Une seule synthèse
par semaine pour tous les visiteurs, sans « Refaire » : si la première est ratée, la supprimer en base
(`DELETE FROM hebdos WHERE compte_id = 'synthese' AND semaine = '…'`) avant d'en relancer une.

**« Le fond » d'office (05/12) : déployé et poussé, délais en boucle 13 à 18 jours compris** (Worker `272824db`, accord de MOH).
**Marche en prod** : la collecte de 17 h 17 a écrit le fond de Gaza (« 8 dossier(s) encore à faire »). Suivre dans le
journal du pas « npm run jalons » : « Fond de f-… écrit (N dossier(s) encore à faire) » ; les 11 grands dossiers en un jour environ.

**Allègement D1 du 02/12 vérifié le 05/12** : `veille` lit 0,3 M lignes sur 24 h (1,1 M avant). Le quota
de 5 M/jour est **commun au compte Cloudflare** : la nouvelle alerte (77 %, journée du 03/12) vient de
`veille-ecofi` (2,75 M sur 24 h), surtout la purge `DELETE FROM series_observations … NOT IN (…)` de
`worker/src/db/series.ts` (3,3 M en 3 jours, ~900 lignes par série et par collecte), plus l'ancienne requête
des titres de sujets corrigée ici le 02/12. **Corrigé et déployé le 05/12** dans `veille-ecofi` (`Desktop\veille éco`,
Worker `81e1542b`) ; le 06/12, vérifier `npx wrangler d1 info veille-ecofi` (2,75 M avant).
Diagnostic : `npx wrangler d1 info <base>` puis `npx wrangler d1 insights <base> --sort-by reads`.

**Juger le premier briefing après le correctif du tour de la nuit (01/12)** : chaque sujet de « Pendant que vous
dormiez » est-il traité ou nommé sur la ligne « Tour de la nuit, non retenu » ? Les articles repêchés sont-ils
bien sur le sujet (racines larges : « France », « Chine ») ? Le journal du run donne le titre du tour.

**Le vrai blocage, inchangé : 0 dossier.** `lister_dossiers` rend une liste vide au 22/11. Le briefing ne
peut pas faire son travail — le delta par rapport à ce que MOH sait — et sort un digest d'actualité
générale. **Rien d'autre à construire avant d'écrire les premiers dossiers**, l'Ukraine d'abord (point 1
de « Pour la reprise de MOH », plus bas).

**Juger aussi, sur le briefing du 02/12 (premier après le commit du 01/12 au soir)** : plus de « Désaccords
entre sources » à une seule source (garde-fou `filtrerDesaccords`), plus de surenchère ni de « milices »
pour des forces armées, plus de santé de personnalités ; 800 articles au plus, sur 1 000 renvoyés par le Worker (le journal
dit combien sont écartés) ; The Guardian revenu par Google News (`etat_des_sources` : `guardian-world` en « ok »
après la première collecte). Reste en attente de MOH : **écrire le dossier Ukraine**. Firecrawl Local
répond en MCP sur le PC (vérifié le 22/11 au soir).

**Repli de modèle : question tranchée (22/11). Ne rien changer.** Deux matins de suite, `gemini-3.8-flash`
est écarté au run de 5 h 20 UTC et le briefing est écrit par `gemini-3.6-flash` — plus par flash-lite comme
le 18/11 : la parade `appelerGeminiExigeant` fait ce qu'on lui demandait. Les causes ne sont **pas** des 429
de quota : « HTTP 503 … experiencing high demand » le 22/11 (dans « sujets » **et** dans le briefing),
« réseau (fetch failed) » le 21/11. Donc **ne pas** mettre 3.6-flash en tête. Coût du repli : 45 s en tout
le 22/11, la pause de 60 s ne se déclenchant que si *tous* les modèles forts échouent au premier tour
(c'est la logique de `appelerGeminiExigeant`). Seul coût réel vu : **5 min 32 s le 21/11**, mangées par un
`fetch failed` qui traîne. Si ça se répète, borner le délai de l'appel Gemini — pas toucher à l'ordre des
modèles.

**Fenêtre du briefing : c'est `MAX_ARTICLES` qui serre, pas les tokens.** 22/11 : 422 articles dans la
fenêtre de 24 h, 72 écartés, 39 260 tokens en entrée. 21/11 : « 600 ou plus », **250 écartés (42 %)**,
36 569 tokens. Le plafond de 350 (`collector/src/briefing.ts:15`) et le `LIMIT 600` du Worker coupent très
au-dessous du budget de tokens : les relever ne menace aucun quota. Décision de MOH.

**Briefing du 22/11 relu : correct, quatre défauts à régler dans `shared/src/prompts.ts`.**
Ce qui marche : toutes les citations sont sur le sujet (le seuil de ≥ 2 mots communs tient, plus de
DW-Guinée) ; Courrier international cité deux fois à bon droit (cargo en Baltique, COP31) ; le croisement
Bpifrance joue son rôle (fiche Éthiopie de 2024-12 déclarée obsolète par les 700 000 déplacés). À corriger :
1. « Désaccords entre sources » : la seule puce cite **deux fois le même article du Guardian** (Trump contre
   Vance). C'est un désaccord entre deux responsables rapporté par une source, pas entre sources. Exiger
   ≥ 2 sources distinctes qui racontent le même fait autrement, sinon supprimer la rubrique du jour.
2. Surenchère : « blocus de fait dans le Golfe » pour deux pétroliers touchés.
3. Glissement factuel : « milices des régions Somali et Oromia » là où Le Monde écrit « forces armées des
   régions » — ce ne sont pas des milices, et ça change la nature du conflit.
4. Hors champ : l'occlusion intestinale de Bolsonaro en signal faible.
Noté sans remède : 3 citations Reuters sont des liens `news.google.com/rss/articles/CBMi…` illisibles,
conséquence connue du RSS Google News.

**Le Monde Afrique : fausse alerte, élucidée le 01/12.** Le flux publie normalement (articles du jour), mais
ses articles entrent sous « Le Monde – International », collecté avant lui, dont le flux reprend les mêmes
liens (même identifiant d'article). Rien n'est perdu ; ne pas le remplacer par Google News (doublons à liens
illisibles). Ancienne note, pour mémoire : **Le Monde Afrique à surveiller (22/11).** `etat_des_sources` : `dernierNb` 20, `articles7j` **1**, état
« ok », aucun échec. Le dernier article entré date du 19/11 (Éthiopie), le précédent du 15/11 ; le flux
`lemonde.fr/afrique/rss_full.xml` rend donc 20 entrées déjà connues à chaque passage. Ce n'est pas la
collecte qui casse, c'est la source qui ne publie plus (ou un flux figé). À comparer : Le Monde –
International, même type de flux, 308 articles sur 7 jours. Si ça dure, remplacer par une recherche RSS
Google News `site:lemonde.fr/afrique` (autorisé, c'est du RSS).

**Lieux stratégiques sur la carte (17/11, demande de MOH) : déployés** (Worker `658e7ccc`, accord de MOH ; JS et CSS servis contiennent les losanges). **Ajout ensuite : détroit de Taïwan et canal de Kiel** (20 lieux) : déployé (Worker `d80fd551`, accord de MOH ; JS servi contient `l-kiel`). **Puis détroit de Béring** (21 lieux ; mots « bering », « diomede ») : déployé (Worker `bc137465`, accord de MOH ; l'index servi a mis ~30 s à changer). **Puis 20 lieux de plus (41 en tout), tirés des synthèses mensuelles d'Axelle Degans (Diploweb, 27 lues, sept. 2022 – oct. 2026)** : mer Noire, Baltique, Lampedusa, Bonne-Espérance, golfe de Guinée, Gwadar ; Chypre, Kosovo, Transnistrie, Irlande du Nord, Essequibo, Kouriles, Hong Kong, Tibet, Xinjiang, Mayotte ; Katanga, Simandou, Ferghana, grands fonds ; Zanguezour élargi au Haut-Karabakh. Déployé (Worker `5286c474`, accord de MOH). À juger par MOH : la liste des 18 lieux (choix de Claude) et le bruit des mots larges (« panama », « mer rouge », « arctique »).

**Collecteur : nouvel essai sur coupure réseau (17/11, soir, `collector/src/api.ts`) : poussé.** La collecte de 18 h 17 UTC est tombée sur un ECONNRESET à l'envoi vers le Worker (sources toutes lues). Lectures et `/api/ingest` (articles en INSERT OR IGNORE) sont refaites 2 fois (2 s puis 8 s) sur erreur réseau ou 5xx ; pas les envois de jalons, sujets ni briefing (doublons possibles). Horloge du Worker vérifiée : collectes `workflow_dispatch` à 14 h, 16 h, 18 h, 20 h 17 UTC. **Demain matin** : briefing lancé à 5 h 20 UTC par le Worker, et le juger (Gemini, tour de la nuit, citations).

**CI Tests réparée (17/11, `a8630d8`)** : `remoteBindings: false` dans `worker/vitest.config.ts`. `GITHUB_DISPATCH_TOKEN` posé et en service.

**Briefing aidé par le « tour de la nuit » de Courrier international (17/11, demande de MOH) : poussé (`ff28e6a`).**
Rien à déployer : le collecteur lit `shared/` depuis le dépôt. Le seuil
de citation (≥ 2 mots communs, voir plus bas) part dans le même commit. À juger sur le briefing de 5 h 20 UTC
suivant : les sujets du tour de la nuit sont-ils couverts, sans citer Courrier international à tort ?

**Bouton Carte retiré du haut de l'accueil (17/11, nuit, demande de MOH) : déployé** (Worker `b2f84cdc`, accord de MOH ; accueil 200). La carte reste
dans « Aussi » sur l'accueil (et dans la barre des visiteurs).

**Étincelles sur la carte (17/11, nuit) : déployées** (Worker `c06cddcf`). **MOH les a trouvées
déplaisantes (trop d'effet)** : version sobre (une petite étoile fixe, ni halo ni animation)
**déployée** (Worker `d0384c14`, accord de MOH ; CSS servi sans animation). À juger par MOH : la liste `POINTS_CHAUDS` et les niveaux (`shared/src/geo.ts`,
choix de Claude, connaissances arrêtées mi-2026 : Venezuela, Groenland, Afghanistan–Pakistan à revoir),
le bruit de mots larges (« afghan », « colombi » attrapent des articles hors conflit). MOH avait
annoncé « changer quelque chose sur la carte » sans dire quoi : lui redemander.

**Défauts mobiles + sources du briefing (17/11, soir) : déployés et poussés** (Worker `dffcb30d`, accord de MOH ; en prod, briefing du 16/11 en 375 px : plus de débordement, étiquettes à 31 px).
Briefing du 17/11 **relancé** (accord de MOH, run 44090472292, 13 h 21 UTC ; le 1er essai coupé à 10 min, délai porté à 20 min
dans `briefing.yml`). Toujours écrit par **Mistral** (Gemini à court de quota, « sujets » aussi passé par Mistral) : liens
présents, mais il recopie encore des puces du 16/11, doublons, une puce « Serbie » qui décrit Prague, et des sources
sans rapport (DW Guinée pour Bab el-Mandeb et Ebola). D'où le seuil ajouté ensuite : un `[Nom]` n'est relié que si
l'article partage ≥ 2 mots avec la phrase, sinon la citation saute. **À juger demain** : le briefing de 5 h 20 UTC
(Gemini, quota neuf) avec le prompt sans liens de la veille. Si Mistral continue de recopier, envisager de ne pas
lui donner le briefing de la veille du tout.

**Chronologies vérifiées (17/11, soir) : corrigé en prod (D1), rien à déployer.** 272 des 277 jalons
« à vérifier » validés (`a_verifier` = 0), dont 95 corrigés (date ou texte). 5 laissés « à vérifier »
(Russie–OTAN 27/03/2025 et 25/06/2025, Corée du Nord 21/08/2025, Taïwan 11/12/2024 et 12/09/2025).
**8 jalons ajoutés le même soir** (origine « presse », vérifiés, avec lien source) : guerre des Douze
Jours (13/06/2025), guerre États-Unis/Israël–Iran et mort de Khamenei (28/02/2026), cessez-le-feu du
08/04/2026, Anchorage (15/08/2025), La Haye 5 % (25/06/2025), drones en Pologne (10/09/2025), accords
de Washington (04/12/2025), « Justice Mission 2025 » (29/12/2025). Reste à MOH : juger « majeur ».

**Compte « User » passé de membre à visiteur (17/11, accord de MOH)** : c'était la vraie raison pour laquelle il ne voyait pas la barre visiteur (`UPDATE comptes` en D1 distante ; la page Comptes ne sait pas changer un rôle). Comptes en prod : MOH admin, Simon membre, User visiteur.

**Avis « Nouvelle version » (17/11, fin d'après-midi) : déployé** (Worker `72c6c2f4`, accord de MOH ; `sw.js` et le JS servis contiennent le correctif). Joue seulement à partir du prochain déploiement pour une page déjà ouverte ; à confirmer par MOH après le prochain.
MOH, en visiteur sur téléphone, voyait encore l'ancienne barre après le déploiement `8ef91964`.

**Barre du bas des visiteurs à 7 onglets (17/11, après-midi) : déployée** (Worker `8ef91964`, accord de MOH ; `/grands-dossiers` 200, onglet présent dans le JS servi). À voir par MOH avec un vrai compte visiteur sur téléphone.
Accueil, Fil, Briefing, Carte, Catalogue, Semaine, Grands dossiers ; membres et admin inchangés (5).

**Bouton Carte en haut de l'accueil (17/11, après-midi) : déployé** (Worker `13cf01e2`, accord de MOH ; bouton présent dans le JS servi en prod). À confirmer par MOH sur son téléphone (recharger une fois si l'ancienne version reste en cache).

**Horloge par le Worker (17/11) : en service.** Cron du Worker (`17 */2 * * *` collecte,
`20 5 * * *` briefing) → `src/declencheur.ts` → `workflow_dispatch`. Jeton `GITHUB_DISPATCH_TOKEN`
posé par MOH (portée fine, Actions R/W, ce dépôt ; **sans expiration**, choix de MOH). 1er passage
vérifié : collecte lancée à 14:17:45 UTC pile, réussie (le cron GitHub du créneau 12:17 était parti à
13:26). Variable de dépôt `HORLOGE=worker` posée à 14:22 UTC : les cron GitHub sont ignorés (secours :
supprimer la variable). À vérifier demain : briefing lancé à 5:20 UTC par le Worker.

**Secours Workers AI pour les sujets (17/11, midi) : déployé et poussé** (Worker `240014ce`, accord de MOH ; route vivante, 401 sans jeton ; validation à 32 768 pas testée en prod, faute de jeton d'ingestion connu). Le 17/11, briefing
programmé sauté par GitHub ; rattrapé à 13 h 03 par la collecte (`--si-absent`), écrit par Mistral
(Gemini en 503). Au même passage, les apports de sujets ont échoué : `/api/ingest/ia` refusait
`maxSortie` 32 768 (limite 8 192) ; il accepte maintenant jusqu'à 65 536 et `demanderSecours` ramène à
8 192 (une réponse longue peut être tronquée). À vérifier dans les logs de la prochaine collecte où Gemini tombe. Piste
ouverte : déclencher les workflows depuis un cron du Worker (cron GitHub peu fiable ; jeton GitHub à
ajouter, décision de MOH).

**Collecte Google News adoucie + état « limitée » (17/11) : déployée et poussée** (Worker
`bf3dd06e`, accord de MOH). Collecte manuelle de vérification à 11 h 54 UTC : **0 échec sur 57**,
Reuters World revenu (100 articles), 468 nouveaux articles. Reste à voir : si des « limitée »
réapparaissent sur les collectes programmées ; rendu de `/sources` avec une source limitée jamais vu.

**Comptes (17/11, nuit) : déployés et poussés** (Worker `6a8c1fb7`, accord de MOH ; migration 0015
en prod : `comptes` = admin seul, `briefings_publics` et `hebdos` présentes ; `/api/comptes` 401 sans
session ; la session v1 de MOH dans le panneau de Claude est bien lue comme admin, page Comptes vue).
**À faire avec MOH** : créer dans Comptes un premier visiteur et un premier membre (MOH tape les
phrases, jamais Claude), s'y connecter une fois chacun ; demain matin, vérifier dans les logs du
briefing « Briefing des visiteurs enregistré » et le lire en visiteur (fuite de dossiers ? il n'en a
aucun pour l'instant, donc la version commune est réutilisée sans appel de plus).

**Page d'un grand dossier en onglets (17/11, nuit) : déployée et poussée** (Worker `f075afb7`,
accord de MOH ; vue en prod sur `/grands-dossiers/f-ukraine/fond`, grand écran sombre). À faire
juger par MOH sur l'Ukraine : onglets, risque pays compact, sources regroupées sous les puces de
« L'essentiel » (on ne sait plus quelle phrase vient de quelle source : revenir en arrière s'il le veut).

**Pour la reprise de MOH (préparé le 17/11 à 0 h) : ne plus rien ajouter, s'en servir.**
Tout ce qui était en attente est en prod. Ordre décidé avec lui :
1. **Écrire le dossier Ukraine** (feuille « Nouveau dossier, pas à pas » ou par le MCP) : état des
   lieux passé à la grille, thèse, 3 à 5 indicateurs, `front_id` = `f-ukraine`. C'est **son** texte :
   Claude pose les questions et met en forme, ne rédige pas. ~1 h.
2. Le lendemain, **juger le briefing** avec ce dossier (lui apprend-il quelque chose ?) et régler
   `shared/src/prompts.ts` sur sa réponse.
3. 4 à 7 autres dossiers dans la semaine ; pour chacun, **relire sa chronologie** (vérifiée par
   Claude le 17/11 : 5 jalons encore « à vérifier » ; reste à MOH de juger « majeur » et les manques).
Rien d'autre à construire avant ces retours.

**Secours Workers AI : déployé et poussé** (Worker `d6b00247`, accord de MOH « fais ce que tu peux
sans moi » ; liaison `env.AI` listée au déploiement, `/api/ingest/ia` 401 sans jeton). Pas encore
servi en prod : la première fois, lire `workers-ai/mistral-small-3.1` dans les logs et juger la
qualité (briefing surtout).

**Chronologies complètes : 11 grands dossiers.** Historique de mémoire 149 jalons, presse
(nov. 2024 – oct. 2026) 128, veille 6. Les deux derniers (Corée du Nord 10, Birmanie 9) faits par
flash-lite : qualité moindre (« plus de 1 000 à 3 000 morts » sur le séisme birman). Vu en prod :
grand écran sombre et mobile clair, « Lire la source » visible sans survol sur mobile.

**Rattrapage des chronologies (16/11, nuit) : en prod** (Worker `14a45575`, migration 0014, `main`
poussée, accord de MOH). Workflow « Chronologies » lancé : historiques de mémoire des 11 dossiers
(149 jalons) ; rattrapage presse de 9 dossiers (109 jalons, 9 à 14 chacun ; 330 à 740 titres par
dossier). **Corée du Nord et Birmanie faites ensuite** (voir plus haut). Vu en prod
(grand écran sombre) : « presse · à vérifier », « Lire la source » (lien news.google.com). Pas vu en
mobile ni en clair. **Quota Gemini** : la limite gratuite est de **20 requêtes/jour par modèle flash**
(429 vu sur 3.8 et 3.6-flash à 22 h 40 UTC, retour vers 8 h UTC) : le briefing de 5 h 20 UTC du 17/11
risque de partir en flash-lite ; le vérifier. 2 réponses illisibles de flash-lite (JSON cassé),
réessayées avec succès. À faire avec MOH : relire les jalons « presse » de l'Ukraine (Poutine
« la guerre touche à sa fin » le 09/05/2026 ? recul russe de mai 2026 ?).

**Chronologies remplies automatiquement (16/11, nuit) : en prod** (Worker `cc584f91`, `main`
poussée, accord de MOH). Collecte lancée à la main, vue dans les logs : passage du jour 4 jalons
(Hormuz, 3e porte-avions, puces, OIF/RDC) ; historique Ukraine 16, Gaza 13, Iran 13 (« à vérifier »).
Les 8 autres dossiers se remplissent seuls, 2 par collecte. **Trou connu** : la mémoire de Gemini
s'arrête vers fin 2024, la veille commence en novembre 2026 : rien entre les deux (à combler par MOH
ou une autre source ; pas d'API Wikipédia, décision antérieure). À juger avec MOH : dates de
l'historique de l'Ukraine, « majeur », et si 4 jalons/jour c'est trop.

**Grands dossiers élargis aux pays voisins pour le risque pays (16/11, nuit) : déployé et poussé** (Worker `d42bc9fc`, accord de MOH ; `/grands-dossiers/f-gaza` 200, API 401 sans session).
`PAYS_RISQUE` (`shared/src/geo.ts`) : voisins et acteurs par grand dossier (Gaza : Égypte, Jordanie,
Golfe, Turquie ; Iran : Golfe, Turquie, Pakistan, Azerbaïdjan ; Sahel : Algérie, Mauritanie, côtiers…),
distinct de `ZONES.pays` (la carte ne colore toujours que le théâtre). Choix de Claude, à revoir par MOH.

**Fiches Bpifrance importées : 79/79 en prod (16/11, nuit).** Par Claude in Chrome (Chrome de MOH,
autorisé par lui) : onglet lelab ouvre le site d'un clic, PDF passés par `postMessage`, déposés via
`/api/risques` (lien = URL du PDF), 3 en parallèle. 6 échecs « réponse illisible » (sortie tronquée à
2 048 tokens), corrigés (Worker `5c165e3f` : budget 8 192, JSON toléré) puis relancés avec succès.
Toutes les fiches ont notes, date et ≥ 3 points. Pas de fiche Russie ni Irak chez Bpifrance.
Les fiches datent de 2024 à 2026 : refaire l'import dans quelques mois (`fiches-bpifrance.html`,
non suivi, liens à relever de nouveau). À faire : « Refaire » L'essentiel d'un grand dossier
(Ukraine, Chine–USA) et juger la rubrique « Face au risque pays » ; lire le briefing de demain.

**Fiches de risque pays (16/11, nuit, fin) : déployées et poussées** (Worker `9cd604f4`, avec
l'accord de MOH ; table `risques_pays` en prod, `/sources` et `/grands-dossiers/f-ukraine` 200,
`/api/risques` 401 sans session, bundle servi avec « Déposer une fiche risque »). Premier usage : déposer la fiche Bpifrance de
l'Ukraine sur sa page et juger l'extraction (notes recopiées exactement ? points reformulés et non
copiés ? date juste ?), régler `promptRisque` (`shared/src/risques.ts`). **Jamais testé avec un vrai
PDF ni un vrai Gemini** (pas de `GEMINI_API_KEY` en local) : l'envoi `inlineData` n'est vérifié que par
un test simulé. Rafraîchir le connecteur `veille` pour `lire_risques_pays`.

**Raccourcis clavier retirés (16/11, nuit) : déployé et poussé** (Worker `e95a6fbe`, avec l'accord
de MOH ; `/` et `/carte` 200, API 401 sans session, bundle sans palette, « Monde entier » servi).

**Création d'un dossier pas à pas (16/11, nuit) : déployée et poussée** (Worker `5d0a3b08`, avec
l'accord de MOH ; `/dossiers` 200, API 401 sans session, bundle servi avec « Nouveau dossier, pas à
pas »). Premier usage : le point 1 ci-dessous, créer l'Ukraine avec la feuille.

**Collecteur plus résistant à Gemini (16/11, nuit) : poussé (`723f66a`).** Lire dans les logs de collecte : « 2e tour » dans les erreurs, et sur un tri illisible la ligne
« Réponse : … » pour voir ce que renvoie flash-lite (régler `promptTri` ou `lireReponseTri` dessus).

**Rythme de publication (16/11, soir, suite) : déployé et poussé** (Worker `cb698dbd`, avec
l'accord de MOH ; migration 0010 en prod : colonnes `pieces.publie_le` et `pieces.lien` présentes ;
`/atelier` 200, API 401 sans session, bundle servi avec le bandeau « Rythme »).

**Lecture de la semaine (16/11, soir) : déployée et poussée** (Worker `807d4c7b`, avec l'accord
de MOH ; table `hebdos` en prod, `/semaine` 200, `GET`/`POST /api/hebdo` 401 sans session, bundle
servi avec « Angles à écrire »). À faire en prod :
« Faire la lecture » une première fois et juger avec MOH (fils transversaux vraiment transversaux ?
angles contestables et non génériques ?), régler `promptHebdo`. Rafraîchir le connecteur `veille`
pour `lire_semaine`.

**Avis utile / inutile sur les sorties IA (16/11, soir) : déployé et poussé** (Worker `639476eb`,
avec l'accord de MOH ; table `avis` en prod, `/sources` 200, `/api/avis/bilan` et `PUT /api/avis`
401 sans session, bundle servi avec « À corriger d'abord »). Ensuite, MOH donne des avis au fil de l'eau ; **dès une dizaine d'avis négatifs**, relire le bilan
(Sources, ou `SELECT type, detail, motifs, commentaire, contenu FROM avis WHERE verdict < 0` en
`--remote`) et corriger `shared/src/prompts.ts` sur ces preuves.

**Carte vue en prod avec de vrais chiffres (16/11, nuit, MOH connecté dans le panneau de Claude).**
Toutes les zones affichent ×2,4 à ×3,3 : normal, la base n'a de journées pleines que depuis le 14/11
(avant : ce que les flux gardaient, 12 à 275 articles/j ; ensuite 620 à 936). L'accélération ne veut
rien dire avant le **21/11** ; ne pas toucher au calcul avant de l'avoir revue après cette date.
Corrigé : les pastilles de l'autre côté du globe transparaissaient (Chine – États-Unis par-dessus
l'Ukraine) ; masquées (`opacityWhenCovered: '0'` + `.maplibregl-marker-covered`). Déployé (Worker
`c083633b`, accord de MOH) et vu en prod : plus de pastille fantôme sur l'Ukraine.

**Onglet Carte (16/11, soir) : déployé** (Worker `d89647bf`, avec l'accord de MOH ; `main` pas
encore poussée). Vérifié par curl : `/carte` 200, `/pays-110m.geojson` 200, worker MapLibre servi
en `text/javascript`, API 401 sans session. **Pas vu avec de vrais chiffres** (connexion prod =
phrase de MOH) : à regarder par lui. Avis de MOH à prendre : cadrages
de `shared/src/geo.ts`, seuil d'accélération 1,5, théâtre de « Russie – OTAN » (pays baltes,
Pologne, Finlande, Biélorussie). Passe `/impeccable critique` ou `/break-ui` possible sur l'écran.

**Connexion de Claude à la prod** : MOH tape sa phrase dans le panneau navigateur de Claude
(jamais Claude) ; la session y reste 90 jours. Lecture libre, toute modification lui est demandée.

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
jalons, des propositions de Gemini (mémoire, jusqu'à fin 2024) et des titres Google News RSS datés
(fin 2024 – octobre 2026), tout « à vérifier », **pas** d'API Wikipédia.

**Secrets** : ne jamais lire le terminal de MOH juste après une génération (`node -e …`) : la
valeur y est en clair. Vérifier avec `wrangler secret list` / `gh secret list` (noms seulement).
Hors du dossier `worker`, les commandes wrangler demandent `--name veille-geopo`.
