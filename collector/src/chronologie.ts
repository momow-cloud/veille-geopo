/**
 * Chronologie des grands dossiers : une fois par jour, Gemini repère parmi les sujets récents
 * ceux qui marquent un tournant, et le Worker les enregistre comme jalons.
 *
 *   npm run jalons                (VEILLE_API_URL, VEILLE_INGEST_TOKEN, GEMINI_API_KEY)
 *   npm run jalons -- --a-sec     → affiche les jalons proposés sans rien enregistrer
 *   npm run jalons -- --forcer    → passe même si le dernier passage date de moins de 20 h
 */
import { appelerGemini, SECOND_TOUR_COLLECTEUR_MS, derniereErreurJson, lireModeles, lireReponseJalons, promptJalons } from '@veille/shared';
import { configDepuisEnv, envoyerJalons, lireContexteJalons, lireContexteSujets } from './api.ts';
import { debutFenetre, HEURES_MAX, planifierJalons, raisonDeSauterJalons } from './jalons.ts';

const config = configDepuisEnv();
const cle = process.env.GEMINI_API_KEY;
if (!config || !cle) {
  console.error('VEILLE_API_URL, VEILLE_INGEST_TOKEN et GEMINI_API_KEY sont requis.');
  process.exit(1);
}
const aSec = process.argv.includes('--a-sec');

const jalons = await lireContexteJalons(config);
const raison = process.argv.includes('--forcer') ? null : raisonDeSauterJalons(jalons.dernierPassage);
if (raison) {
  console.log(`Pas de passage des jalons : ${raison}.`);
  process.exit(0);
}

const passage = new Date().toISOString();
const depuis = debutFenetre(jalons.dernierPassage);
const fronts = planifierJalons(await lireContexteSujets(config, HEURES_MAX), jalons, depuis);
const nbSujets = new Set(fronts.flatMap((f) => f.sujets.map((s) => s.id))).size;
console.log(`Jalons depuis ${depuis} : ${fronts.length} grands dossiers actifs, ${nbSujets} sujets à juger.`);

let retenus: ReturnType<typeof lireReponseJalons> = [];
if (fronts.length) {
  const prompt = promptJalons(fronts);
  let reponse: Awaited<ReturnType<typeof appelerGemini>>;
  try {
    reponse = await appelerGemini({
      secondTourApresMs: SECOND_TOUR_COLLECTEUR_MS,
      cle,
      modeles: lireModeles(process.env.GEMINI_MODELS),
      systeme: prompt.systeme,
      message: prompt.message,
      temperature: 0.1,
      json: true,
      maxSortie: 8_192,
    });
  } catch (e) {
    // Quota épuisé : le passage n'est pas enregistré, la collecte suivante réessaiera.
    console.warn(`Jalons reportés (Gemini indisponible) : ${(e as Error).message}`);
    process.exit(0);
  }
  const { texte, modele } = reponse;
  retenus = lireReponseJalons(texte, prompt);
  if (!retenus) {
    // Réponse illisible : on n'enregistre pas le passage, le suivant réessaiera.
    console.warn(`Réponse illisible (${texte.length} caractères), reporté. ${derniereErreurJson ?? ''}`);
    process.exit(0);
  }
  console.log(`Gemini (${modele}) : ${retenus.length} jalon(s).`);
  for (const j of retenus) console.log(`  ${j.front} · ${j.date} · ${j.texte}${j.portee ? ` — ${j.portee}` : ''}`);
}

if (aSec) process.exit(0);
await envoyerJalons(config, { passage, jalons: retenus ?? [] });
console.log('Passage enregistré.');
