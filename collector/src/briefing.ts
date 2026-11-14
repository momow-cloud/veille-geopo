/**
 * Génère le briefing quotidien : lit les articles des dernières 24 h et les
 * dossiers suivis depuis le Worker, interroge Gemini, renvoie le résultat.
 *
 *   npm run briefing                 (VEILLE_API_URL, VEILLE_INGEST_TOKEN, GEMINI_API_KEY)
 *   npm run briefing -- --a-sec      → affiche le briefing sans l'enregistrer
 */
import { appelerGemini, dateParis, lireModeles, promptBriefing, resoudreReferences, retirerSection } from '@veille/shared';
import { configDepuisEnv, envoyerBriefing, lireContexte } from './api.ts';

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
const articles = contexte.articles.slice(0, MAX_ARTICLES);
if (articles.length === 0) {
  console.log('Aucun article sur 24 h : pas de briefing.');
  process.exit(0);
}

const date = dateParis();
const prompt = promptBriefing({ date, articles, dossiers: contexte.dossiers, briefingPrecedent: contexte.briefingPrecedent });
console.log(`Briefing du ${date} : ${articles.length} articles, ${contexte.dossiers.length} dossiers.`);

const { texte, modele } = await appelerGemini({
  cle,
  modeles: lireModeles(process.env.GEMINI_MODELS),
  systeme: prompt.systeme,
  message: prompt.message,
  temperature: 0.3,
});
const brut = resoudreReferences(texte, prompt.refs);
// Garde-fou : sans dossier, le modèle a déjà inventé une section « Dossiers suivis ».
const contenu = contexte.dossiers.length > 0 ? brut : retirerSection(brut, 'Dossiers suivis');

if (aSec) {
  console.log(`\n(modèle : ${modele})\n\n${contenu}`);
} else {
  await envoyerBriefing(config, { date, modele, contenu, nbArticles: articles.length });
  console.log(`Briefing enregistré (modèle : ${modele}).`);
}
