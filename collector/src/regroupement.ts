/**
 * Regroupe les articles récents en sujets, puis demande à Gemini ce que chaque
 * nouvel article apporte (un seul appel, plafonné). Lancé après chaque collecte.
 *
 *   npm run sujets                (VEILLE_API_URL, VEILLE_INGEST_TOKEN ; GEMINI_API_KEY facultatif)
 *   npm run sujets -- --a-sec     → affiche le plan et la réponse de Gemini sans rien enregistrer
 */
import { appelerGemini, derniereErreurJson, lireModeles, lireReponseApports, promptApports } from '@veille/shared';
import { configDepuisEnv, envoyerSujets, lireContexteSujets } from './api.ts';
import { appliquerReponse, planifier } from './sujets.ts';

const config = configDepuisEnv();
if (!config) {
  console.error('VEILLE_API_URL et VEILLE_INGEST_TOKEN sont requis.');
  process.exit(1);
}
const aSec = process.argv.includes('--a-sec');
const cle = process.env.GEMINI_API_KEY;

const contexte = await lireContexteSujets(config, 96);
const plan = planifier(contexte);
const multiples = plan.entrant.sujets.length;
console.log(
  `${contexte.articles.length} articles sur 96 h, ${plan.entrant.attributions.length} nouvellement rattachés, ` +
    `${multiples} nouveaux sujets à plusieurs articles, ${plan.aEvaluer.length} sujets à évaluer.`,
);

let entrant = plan.entrant;
if (plan.aEvaluer.length && cle) {
  const prompt = promptApports(plan.aEvaluer, plan.autres);
  try {
    const { texte, modele, fin } = await appelerGemini({
      cle,
      modeles: lireModeles(process.env.GEMINI_MODELS),
      systeme: prompt.systeme,
      message: prompt.message,
      temperature: 0.2,
      json: true,
      // Les modèles 3.x comptent leur réflexion dans la sortie : large marge pour ~60 apports.
      maxSortie: 32_768,
    });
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
