/**
 * Génère le briefing quotidien : lit les articles des dernières 24 h et les
 * dossiers suivis depuis le Worker, interroge Gemini, renvoie le résultat.
 *
 *   npm run briefing                 (VEILLE_API_URL, VEILLE_INGEST_TOKEN, GEMINI_API_KEY)
 *   npm run briefing -- --a-sec      → affiche le briefing sans l'enregistrer
 *   npm run briefing -- --si-absent  → ne fait rien si le briefing du jour existe ou avant 6 h
 *                                      (rattrapage lancé après chaque collecte, voir creneau.ts)
 */
import { appelerGemini, blocRisques, SECOND_TOUR_COLLECTEUR_MS, dateParis, lireModeles, promptBriefing, resoudreReferences, retirerSection } from '@veille/shared';
import { configDepuisEnv, envoyerBriefing, lireContexte, secoursParWorker } from './api.ts';
import { raisonDeSauter } from './creneau.ts';

/** Au-delà, on garde les plus récents : le palier gratuit n'aime pas les très longs prompts. */
const MAX_ARTICLES = 350;

const config = configDepuisEnv();
const cle = process.env.GEMINI_API_KEY;
if (!config || !cle) {
  console.error('VEILLE_API_URL, VEILLE_INGEST_TOKEN et GEMINI_API_KEY sont requis.');
  process.exit(1);
}
const aSec = process.argv.includes('--a-sec');

const contexte = await lireContexte(config, 24);
if (process.argv.includes('--si-absent')) {
  const raison = raisonDeSauter(contexte.dernierBriefing);
  if (raison) {
    console.log(`Pas de briefing : ${raison}.`);
    process.exit(0);
  }
  console.log('Briefing du jour absent : rattrapage.');
}
const articles = contexte.articles.slice(0, MAX_ARTICLES);
if (articles.length === 0) {
  console.log('Aucun article sur 24 h : pas de briefing.');
  process.exit(0);
}

const date = dateParis();
// Fiches de risque pays : notes et dates seulement (les points pèseraient sur un prompt déjà long).
const risques = (contexte.risques ?? []).map((r) => ({ ...r, points: [] }));
const prompt = promptBriefing({
  date,
  articles,
  dossiers: contexte.dossiers,
  briefingPrecedent: contexte.briefingPrecedent,
  risques: risques.length ? blocRisques(risques, date) : undefined,
});
console.log(`Briefing du ${date} : ${articles.length} articles, ${contexte.dossiers.length} dossiers, ${risques.length} fiches risque pays.`);
// Mesure : combien d'articles le plafond écarte, et la taille du prompt (le Worker en renvoie 600 au plus).
const ecartes = contexte.articles.length - articles.length;
if (ecartes > 0) {
  const total = contexte.articles.length >= 600 ? '600 ou plus' : String(contexte.articles.length);
  const coupure = articles.at(-1)?.publieLe ?? '?';
  console.log(`Fenêtre de 24 h : ${total} articles, ${ecartes} écartés (gardés : publiés après ${coupure}).`);
}
console.log(`Prompt : ${(prompt.systeme.length + prompt.message.length).toLocaleString('fr-FR')} caractères.`);

const { texte, modele, jetons } = await appelerGemini({
  secondTourApresMs: SECOND_TOUR_COLLECTEUR_MS,
  cle,
  modeles: lireModeles(process.env.GEMINI_MODELS),
  secours: secoursParWorker(config),
  systeme: prompt.systeme,
  message: prompt.message,
  temperature: 0.3,
});
if (jetons) console.log(`Tokens Gemini : ${jetons.entree} en entrée, ${jetons.sortie} en sortie.`);
const brut = resoudreReferences(texte, prompt.refs);
// Garde-fou : sans dossier, le modèle a déjà inventé une section « Dossiers suivis ».
const contenu = contexte.dossiers.length > 0 ? brut : retirerSection(brut, 'Dossiers suivis');

if (aSec) {
  console.log(`\n(modèle : ${modele})\n\n${contenu}`);
} else {
  await envoyerBriefing(config, { date, modele, contenu, nbArticles: articles.length });
  console.log(`Briefing enregistré (modèle : ${modele}).`);
}
