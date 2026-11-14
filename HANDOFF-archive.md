# HANDOFF — archive du journal

> Notes sorties de HANDOFF.md, la plus récente en haut. Ne pas lire en entier : grep, puis sed.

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

