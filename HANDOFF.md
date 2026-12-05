# HANDOFF — Veille géopolitique

> **Ce fichier est court exprès** : il est relu au début de chaque session (« reprends »).
> Ordre : Prochaine étape, État, Journal (3 dernières notes, la plus récente en haut),
> Décisions, Faits vérifiés. Règles de mise à jour : `CLAUDE.md`, « Reprise de session ».

## Prochaine étape

**Briefing par mail (05/12, nuit) : déployé (Worker `20e2e45b`, accord de MOH « fais tout seul »), secrets GMAIL_ADRESSE et GMAIL_MOT_DE_PASSE posés par MOH (vérifié par wrangler secret list) ; envoi par le Gmail de MOH** (Brevo abandonné :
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
