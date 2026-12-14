/**
 * Regroupe les articles récents en sujets, puis demande à Gemini ce que chaque
 * nouvel article apporte (un seul appel, plafonné). Lancé après chaque collecte.
 *
 *   npm run sujets                (VEILLE_API_URL, VEILLE_INGEST_TOKEN ; GEMINI_API_KEY facultatif)
 *   npm run sujets -- --a-sec     → affiche le plan et la réponse de Gemini sans rien enregistrer
 */
import { appelerGemini, BUDGET_GEMINI_APPORTS_MS, BUDGET_GEMINI_TRI_MS, DELAI_GEMINI_APPORTS_MS, DELAI_GEMINI_TRI_MS, SECOND_TOUR_COLLECTEUR_MS, derniereErreurJson, lireModeles, lireReponseApports, lireReponseTri, promptApports, promptTri } from '@veille/shared';
import { configDepuisEnv, envoyerSujets, lireContexteSujets, secoursParWorker } from './api.ts';
import { appliquerReponse, planifier, planifierTri, verdictsTri } from './sujets.ts';

/** Le tri passe d'abord par les modèles « lite » : quota séparé, celui des autres reste aux apports et au briefing. */
const MODELES_TRI = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];

const config = configDepuisEnv();
if (!config) {
  console.error('VEILLE_API_URL et VEILLE_INGEST_TOKEN sont requis.');
  process.exit(1);
}
const aSec = process.argv.includes('--a-sec');
const cle = process.env.GEMINI_API_KEY;

const brut = await lireContexteSujets(config, 96);

// 1. Tri géopolitique : faits divers, sport, culture… sont écartés du fil (et des sujets).
const planTri = planifierTri(brut.articles);
let ecartes: Set<string> | null = null;
if (planTri.aJuger.length && cle) {
  const prompt = promptTri(planTri.aJuger);
  try {
    const { texte, modele } = await appelerGemini({
      secondTourApresMs: SECOND_TOUR_COLLECTEUR_MS,
      cle,
      modeles: [...MODELES_TRI, ...lireModeles(process.env.GEMINI_MODELS)],
      secours: secoursParWorker(config),
      systeme: prompt.systeme,
      message: prompt.message,
      temperature: 0,
      json: true,
      maxSortie: 8_192,
      delaiMs: DELAI_GEMINI_TRI_MS,
      budgetMs: BUDGET_GEMINI_TRI_MS,
    });
    ecartes = lireReponseTri(texte, prompt);
    if (ecartes) console.log(`Tri (${modele}) : ${planTri.aJuger.length} articles jugés, ${ecartes.size} hors champ.`);
    else
      console.warn(
        `Tri : réponse illisible (${texte.length} caractères), reporté. ${derniereErreurJson ?? ''}\n  Réponse : ${texte.slice(0, 500)}`,
      );
    if (aSec && ecartes) for (const a of planTri.aJuger) if (ecartes.has(a.id)) console.log(`  ✗ ${a.titre}`);
  } catch (e) {
    console.warn(`Tri reporté (Gemini indisponible) : ${(e as Error).message}`);
  }
}
const tri = verdictsTri(planTri, ecartes);
const horsChamp = new Set(tri.filter((t) => t.horsChamp).map((t) => t.articleId));
const contexte = { ...brut, articles: brut.articles.filter((a) => a.horsChamp !== 1 && !horsChamp.has(a.id)) };

// 2. Regroupement en sujets et « ce qu'il y a de neuf », sans les articles écartés.
const plan = planifier(contexte);
plan.entrant.tri = tri;
const multiples = plan.entrant.sujets.length;
console.log(
  `${contexte.articles.length} articles sur 96 h, ${plan.entrant.attributions.length} nouvellement rattachés, ` +
    `${multiples} nouveaux sujets à plusieurs articles, ${plan.aEvaluer.length} sujets à évaluer.`,
);

let entrant = plan.entrant;
if (plan.aEvaluer.length && cle) {
  const prompt = promptApports(plan.aEvaluer, plan.autres);
  try {
    const { texte, modele, fin, echecs } = await appelerGemini({
      secondTourApresMs: SECOND_TOUR_COLLECTEUR_MS,
      cle,
      modeles: lireModeles(process.env.GEMINI_MODELS),
      secours: secoursParWorker(config),
      systeme: prompt.systeme,
      message: prompt.message,
      temperature: 0.2,
      json: true,
      // Les modèles 3.x comptent leur réflexion dans la sortie : large marge pour ~60 apports.
      maxSortie: 32_768,
      delaiMs: DELAI_GEMINI_APPORTS_MS,
      budgetMs: BUDGET_GEMINI_APPORTS_MS,
    });
    for (const e of echecs ?? []) console.warn(`Modèle écarté : ${e}`);
    const reponse = lireReponseApports(texte, prompt);
    if (reponse.apports.size === 0) {
      // Diagnostic : la forme de la réponse (pas de contenu d'article sensible, ce sont des chapôs publics).
      console.warn(`Réponse illisible (${texte.length} caractères, fin : ${fin ?? '?'}). Début : ${texte.slice(0, 400)} … Fin : ${texte.slice(-200)}`);
      if (derniereErreurJson) console.warn(`JSON : ${derniereErreurJson}`);
    }
    entrant = appliquerReponse(plan, reponse);
    const rien = [...reponse.apports.values()].filter((a) => a === null).length;
    console.log(
      `Gemini (${modele}) : ${reponse.apports.size} articles évalués dont ${rien} sans rien de neuf, ` +
        `${reponse.titres.size} titres, ${entrant.fusions.length} fusions.`,
    );
  } catch (e) {
    // Sans Gemini, le regroupement est quand même enregistré ; les apports seront tentés au passage suivant.
    console.warn(`Gemini indisponible, apports reportés : ${(e as Error).message}`);
  }
} else if (plan.aEvaluer.length) {
  console.log('Pas de GEMINI_API_KEY : regroupement seul.');
}

if (aSec) {
  for (const s of entrant.sujets.filter((s) => s.titre)) console.log(`  · ${s.titre}`);
  for (const a of entrant.apports) console.log(`  ${a.articleId} → ${a.apport ?? '(rien de neuf)'}`);
  process.exit(0);
}

const { ecritures } = await envoyerSujets(config, entrant);
console.log(`${ecritures} écritures envoyées.`);
