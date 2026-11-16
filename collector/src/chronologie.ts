/**
 * Chronologie des grands dossiers, en deux temps :
 *  1. deux fois par jour, Gemini repère parmi les sujets récents ceux qui font date ;
 *  2. l'historique : pour les grands dossiers qui n'en ont pas encore, Gemini propose de mémoire
 *     les jalons antérieurs (marqués « à vérifier »), HISTOIRES_PAR_PASSAGE dossiers à chaque fois,
 *     tant que le script n'a pas dépassé BUDGET_HISTOIRE_MS (le job Actions est coupé à 10 min).
 *
 *   npm run jalons                (VEILLE_API_URL, VEILLE_INGEST_TOKEN, GEMINI_API_KEY)
 *   npm run jalons -- --a-sec     → affiche les jalons proposés sans rien enregistrer
 *   npm run jalons -- --forcer    → passe même si le dernier passage date de moins de 11 h
 */
import {
  appelerGemini,
  SECOND_TOUR_COLLECTEUR_MS,
  derniereErreurJson,
  lireModeles,
  lireReponseJalons,
  lireReponsePropositions,
  promptJalons,
  promptPropositionsJalons,
  type OptionsGemini,
} from '@veille/shared';
import { FRONTS } from '@veille/shared/catalogue';
import { configDepuisEnv, envoyerHistoire, envoyerJalons, lireContexteJalons, lireContexteSujets } from './api.ts';
import { debutFenetre, HEURES_MAX, HISTOIRES_PAR_PASSAGE, planifierJalons, raisonDeSauterJalons } from './jalons.ts';

/** Une requête Gemini qui ne répond pas est abandonnée (sinon elle bloque jusqu'à la coupure du job). */
const DELAI_REQUETE_MS = 90_000;
/** Au-delà, l'historique attend le passage suivant. */
const BUDGET_HISTOIRE_MS = 4 * 60_000;

const debut = Date.now();
const config = configDepuisEnv();
const cle = process.env.GEMINI_API_KEY;
if (!config || !cle) {
  console.error('VEILLE_API_URL, VEILLE_INGEST_TOKEN et GEMINI_API_KEY sont requis.');
  process.exit(1);
}
const aSec = process.argv.includes('--a-sec');

const jalons = await lireContexteJalons(config);
const gemini = {
  secondTourApresMs: SECOND_TOUR_COLLECTEUR_MS,
  cle,
  modeles: lireModeles(process.env.GEMINI_MODELS),
  json: true,
  maxSortie: 8_192,
  fetch: (url: string | URL | Request, init?: RequestInit) => fetch(url, { ...init, signal: AbortSignal.timeout(DELAI_REQUETE_MS) }),
} satisfies Partial<OptionsGemini>;

// 1. Jalons de l'actualité récente.
async function passageDuJour(): Promise<void> {
  const raison = process.argv.includes('--forcer') ? null : raisonDeSauterJalons(jalons.dernierPassage);
  if (raison) {
    console.log(`Pas de passage des jalons : ${raison}.`);
    return;
  }
  const passage = new Date().toISOString();
  const depuis = debutFenetre(jalons.dernierPassage);
  const fronts = planifierJalons(await lireContexteSujets(config!, HEURES_MAX), jalons, depuis);
  const nbSujets = new Set(fronts.flatMap((f) => f.sujets.map((s) => s.id))).size;
  console.log(`Jalons depuis ${depuis} : ${fronts.length} grands dossiers actifs, ${nbSujets} sujets à juger.`);

  let retenus: ReturnType<typeof lireReponseJalons> = [];
  if (fronts.length) {
    const prompt = promptJalons(fronts);
    let reponse: Awaited<ReturnType<typeof appelerGemini>>;
    try {
      reponse = await appelerGemini({ ...gemini, systeme: prompt.systeme, message: prompt.message, temperature: 0.1 });
    } catch (e) {
      // Quota épuisé : le passage n'est pas enregistré, la collecte suivante réessaiera.
      console.warn(`Jalons reportés (Gemini indisponible) : ${(e as Error).message}`);
      return;
    }
    const { texte, modele } = reponse;
    retenus = lireReponseJalons(texte, prompt);
    if (!retenus) {
      // Réponse illisible : on n'enregistre pas le passage, le suivant réessaiera.
      console.warn(`Réponse illisible (${texte.length} caractères), reporté. ${derniereErreurJson ?? ''}`);
      return;
    }
    console.log(`Gemini (${modele}) : ${retenus.length} jalon(s).`);
    for (const j of retenus) console.log(`  ${j.front} · ${j.date} · ${j.texte}${j.portee ? ` — ${j.portee}` : ''}`);
  }
  if (aSec) return;
  await envoyerJalons(config!, { passage, jalons: retenus ?? [] });
  console.log('Passage enregistré.');
}

// 2. Historique des grands dossiers qui n'en ont pas (sans attendre qu'on le demande à la main).
async function historiques(): Promise<void> {
  const aRemplir = FRONTS.filter((f) => jalons.sansHistoire?.includes(f.id)).slice(0, HISTOIRES_PAR_PASSAGE);
  if (!aRemplir.length) return;
  console.log(`Historique à remplir : ${jalons.sansHistoire?.length} grand(s) dossier(s), ${aRemplir.length} au plus ce passage-ci.`);
  for (const front of aRemplir) {
    if (Date.now() - debut > BUDGET_HISTOIRE_MS) {
      console.log('  Temps écoulé : la suite au passage suivant.');
      return;
    }
    const prompt = promptPropositionsJalons(front, jalons.recents[front.id] ?? []);
    try {
      const { texte, modele } = await appelerGemini({ ...gemini, systeme: prompt.systeme, message: prompt.message, temperature: 0.2 });
      const propositions = lireReponsePropositions(texte);
      if (!propositions) {
        console.warn(`  ${front.id} : réponse illisible (${texte.length} caractères), reporté. ${derniereErreurJson ?? ''}`);
        continue;
      }
      console.log(`  ${front.id} (${modele}) : ${propositions.length} jalon(s) antérieur(s) proposé(s).`);
      if (!aSec) await envoyerHistoire(config!, { front: front.id, jalons: propositions });
    } catch (e) {
      console.warn(`  ${front.id} : historique reporté (Gemini indisponible) : ${(e as Error).message}`);
      return;
    }
  }
}

await passageDuJour();
await historiques();
