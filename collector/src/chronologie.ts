/**
 * Chronologie des grands dossiers, en deux temps :
 *  1. deux fois par jour, Gemini repère parmi les sujets récents ceux qui font date ;
 *  2. l'historique : pour les grands dossiers qui n'en ont pas encore, Gemini propose de mémoire
 *     les jalons antérieurs (marqués « à vérifier »), HISTOIRES_PAR_PASSAGE dossiers à chaque fois ;
 *  3. le rattrapage : entre la fin de la mémoire de Gemini et le début de la veille, les jalons
 *     tirés des titres de presse de chaque mois (`rattrapage.ts`), un dossier par passage ;
 *  4. « Le fond » (acteurs, enjeux, N.B. historiques) : le Worker l'écrit pour un dossier qui n'en a
 *     pas, ou dont le fond a dépassé son délai, 13 à 18 jours en boucle (`joursFraicheurFond`), un par passage.
 * Les étapes 2 à 4 ne démarrent pas après BUDGET_MS ; le script s'arrête net à ARRET_MS
 * (le job Actions est coupé à 10 min, collecte comprise).
 *
 *   npm run jalons                (VEILLE_API_URL, VEILLE_INGEST_TOKEN, GEMINI_API_KEY)
 *   npm run jalons -- --a-sec     → affiche les jalons proposés sans rien enregistrer
 *   npm run jalons -- --forcer    → passe même si le dernier passage date de moins de 11 h
 *   npm run jalons -- --seulement=rattrapage   (ou jour, histoire, fond) → une seule étape
 */
import {
  appelerGemini,
  SECOND_TOUR_COLLECTEUR_MS,
  derniereErreurJson,
  lireModeles,
  lireReponseJalons,
  lireReponsePropositions,
  promptJalons,
  lireReponseRattrapage,
  promptPropositionsJalons,
  promptRattrapage,
  type OptionsGemini,
} from '@veille/shared';
import { FRONTS } from '@veille/shared/catalogue';
import { configDepuisEnv, construireFondSuivant, secoursParWorker, envoyerHistoire, envoyerJalons, envoyerRattrapage, lireContexteJalons, lireContexteSujets } from './api.ts';
import { releverTitres } from './rattrapage.ts';
import { debutFenetre, HEURES_MAX, HISTOIRES_PAR_PASSAGE, planifierJalons, raisonDeSauterJalons } from './jalons.ts';

/** Une requête Gemini qui ne répond pas est abandonnée (sinon elle bloque jusqu'à la coupure du job). */
const DELAI_REQUETE_MS = 90_000;
/** Au-delà, l'historique et le rattrapage attendent le passage suivant. */
const BUDGET_MS = 4 * 60_000;
/** Arrêt net : ce qui est déjà envoyé est gardé, le reste sera refait. */
const ARRET_MS = 7 * 60_000;

const debut = Date.now();
setTimeout(() => {
  console.warn(`Arrêt au bout de ${ARRET_MS / 60_000} min : la suite au passage suivant.`);
  process.exit(0);
}, ARRET_MS).unref();
const tempsEcoule = () => Date.now() - debut > BUDGET_MS;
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
  secours: secoursParWorker(config),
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
    if (tempsEcoule()) {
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

// 3. Rattrapage de la période que ni la mémoire de Gemini ni la veille ne couvrent.
async function rattrapage(): Promise<void> {
  const front = FRONTS.find((f) => jalons.sansRattrapage?.includes(f.id));
  if (!front) return;
  if (tempsEcoule()) {
    console.log(`Rattrapage (${jalons.sansRattrapage?.length} dossier(s)) : temps écoulé, au passage suivant.`);
    return;
  }
  const mois = await releverTitres(front.id);
  const nbTitres = mois.reduce((n, m) => n + m.titres.length, 0);
  console.log(`Rattrapage ${front.id} : ${nbTitres} titres sur ${mois.length} mois (${jalons.sansRattrapage?.length} dossier(s) à faire).`);
  if (nbTitres < 20) {
    console.warn('  Trop peu de titres (Google News injoignable ?), reporté.');
    return;
  }
  const prompt = promptRattrapage(front, jalons.recents[front.id] ?? [], mois);
  try {
    const { texte, modele } = await appelerGemini({ ...gemini, systeme: prompt.systeme, message: prompt.message, temperature: 0.1 });
    const retenus = lireReponseRattrapage(texte, prompt);
    if (!retenus) {
      console.warn(`  Réponse illisible (${texte.length} caractères), reporté. ${derniereErreurJson ?? ''}`);
      return;
    }
    console.log(`  ${front.id} (${modele}) : ${retenus.length} jalon(s).`);
    for (const j of retenus) console.log(`    ${j.date} · ${j.texte}`);
    if (!aSec) await envoyerRattrapage(config!, { front: front.id, jalons: retenus });
  } catch (e) {
    console.warn(`  Rattrapage reporté (Gemini indisponible) : ${(e as Error).message}`);
  }
}

// 4. « Le fond » d'un grand dossier (l'appel à Gemini se fait dans le Worker).
async function fond(): Promise<void> {
  if (aSec) return;
  if (tempsEcoule()) {
    console.log('Fond : temps écoulé, au passage suivant.');
    return;
  }
  try {
    const r = await construireFondSuivant(config!);
    if (r.sautes.length) console.log(`Fond : sans article, sautés : ${r.sautes.join(', ')}.`);
    if (r.fait) console.log(`Fond de ${r.front} écrit (${r.reste} dossier(s) encore à faire).`);
    else if (r.front === null && !r.reste) console.log('Fond : tous les grands dossiers sont à jour.');
  } catch (e) {
    console.warn(`Fond reporté : ${(e as Error).message}`);
  }
}

const etape = process.argv.find((a) => a.startsWith('--seulement='))?.slice('--seulement='.length);
if (!etape || etape === 'jour') await passageDuJour();
if (!etape || etape === 'histoire') await historiques();
if (!etape || etape === 'rattrapage') await rattrapage();
if (!etape || etape === 'fond') await fond();
