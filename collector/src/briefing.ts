/**
 * Génère le briefing quotidien : lit les articles des dernières 24 h et les
 * dossiers suivis depuis le Worker, interroge Gemini, renvoie le résultat.
 *
 *   npm run briefing                 (VEILLE_API_URL, VEILLE_INGEST_TOKEN, GEMINI_API_KEY)
 *   npm run briefing -- --a-sec      → affiche le briefing sans l'enregistrer
 *   npm run briefing -- --si-absent  → ne fait rien si le briefing du jour existe ou avant 6 h
 *                                      (rattrapage lancé après chaque collecte, voir creneau.ts)
 */
import { appelerGeminiExigeant, blocRisques, choisirArticlesBriefing, SECOND_TOUR_COLLECTEUR_MS, DELAI_GEMINI_BRIEFING_MS, dateParis, estTourDeLaNuit, filtrerDesaccords, lireModeles, promptBriefing, resoudreReferences, retirerSection } from '@veille/shared';
import { configDepuisEnv, envoyerBriefing, lireContexte, secoursParWorker, type ContexteBriefing } from './api.ts';
import { raisonDeSauter } from './creneau.ts';
import { decoderLiensDuTexte } from './liensGoogle.ts';

/**
 * Au-delà, on écarte d'abord la redondance des gros sujets (`choisirArticlesBriefing`). 350 jusqu'au
 * 01/12, 800 jusqu'au 14/12 : 76 à 142 articles tombaient encore en semaine. Mesuré du 12 au 14/12 :
 * ~300 caractères par article, fiches risque comprises (239 802 pour 800), donc ~300 000 pour 1 000, sous les
 * 400 000 qu'accepte le secours (/api/ingest/ia). Le Worker en renvoie 1 500 au plus.
 */
const MAX_ARTICLES = 1_000;

const config = configDepuisEnv();
const cle = process.env.GEMINI_API_KEY;
if (!config || !cle) {
  console.error('VEILLE_API_URL, VEILLE_INGEST_TOKEN et GEMINI_API_KEY sont requis.');
  process.exit(1);
}
const aSec = process.argv.includes('--a-sec');

const contexte = await lireContexte(config, 24);
// Deux versions : la commune (membres, avec les dossiers de MOH) et celle des visiteurs (sans).
let faireCommun = true;
let fairePublic = true;
if (process.argv.includes('--si-absent')) {
  const raison = raisonDeSauter(contexte.dernierBriefing);
  const raisonPublic = raisonDeSauter(contexte.dernierBriefingPublic);
  faireCommun = !raison;
  fairePublic = !raisonPublic;
  if (raison && raisonPublic) {
    console.log(`Pas de briefing : ${raison} ; version visiteurs : ${raisonPublic}.`);
    process.exit(0);
  }
  console.log(`Briefing du jour absent : rattrapage (${[faireCommun && 'commun', fairePublic && 'visiteurs'].filter(Boolean).join(', ')}).`);
}
// Le tour de la nuit de Courrier international et les articles sur ses sujets sont gardés,
// même plus anciens que la coupure du plafond.
const articles = choisirArticlesBriefing(contexte.articles, MAX_ARTICLES);
const nuit = articles.filter(estTourDeLaNuit);
console.log(nuit.length ? `Tour de la nuit : « ${nuit.map((n) => n.titre).join(' » ; « ')} ».` : 'Tour de la nuit : absent de la fenêtre.');
if (articles.length === 0) {
  console.log('Aucun article sur 24 h : pas de briefing.');
  process.exit(0);
}

const date = dateParis();
// Fiches de risque pays : notes et dates seulement (les points pèseraient sur un prompt déjà long).
const risques = (contexte.risques ?? []).map((r) => ({ ...r, points: [] }));
console.log(`Briefing du ${date} : ${articles.length} articles, ${contexte.dossiers.length} dossiers, ${risques.length} fiches risque pays.`);
// Mesure : combien d'articles le plafond écarte, et la taille du prompt (le Worker en renvoie 1 500 au plus).
const ecartes = contexte.articles.length - articles.length;
if (ecartes > 0) {
  const total = contexte.articles.length >= 1500 ? '1 500 ou plus' : String(contexte.articles.length);
  const sujets = (liste: typeof articles) => new Set(liste.map((a) => a.sujetId ?? a.id)).size;
  console.log(`Fenêtre de 24 h : ${total} articles, ${ecartes} écartés ; ${sujets(articles)} sujets gardés sur ${sujets(contexte.articles)}.`);
}

async function generer(dossiers: ContexteBriefing['dossiers'], briefingPrecedent: string | null): Promise<{ contenu: string; modele: string }> {
  const prompt = promptBriefing({
    date,
    articles,
    dossiers,
    briefingPrecedent,
    risques: risques.length ? blocRisques(risques, date) : undefined,
  });
  console.log(`Prompt : ${(prompt.systeme.length + prompt.message.length).toLocaleString('fr-FR')} caractères.`);
  const { texte, modele, jetons, echecs } = await appelerGeminiExigeant({
    secondTourApresMs: SECOND_TOUR_COLLECTEUR_MS,
    cle: cle as string,
    modeles: lireModeles(process.env.GEMINI_MODELS),
    secours: secoursParWorker(config!),
    systeme: prompt.systeme,
    message: prompt.message,
    temperature: 0.3,
    delaiMs: DELAI_GEMINI_BRIEFING_MS,
  });
  for (const e of echecs ?? []) console.warn(`Modèle écarté : ${e}`);
  if (jetons) console.log(`Tokens Gemini : ${jetons.entree} en entrée, ${jetons.sortie} en sortie.`);
  const brut = await decoderLiensDuTexte(filtrerDesaccords(resoudreReferences(texte, prompt.refs)));
  // Garde-fou : sans dossier, le modèle a déjà inventé une section « Dossiers suivis ».
  return {
    contenu: dossiers.length > 0 ? brut : retirerSection(brut, 'Dossiers suivis'),
    modele,
  };
}

async function publier(contenu: string, modele: string, publique: boolean) {
  const libelle = publique ? 'Briefing des visiteurs' : 'Briefing';
  if (aSec) console.log(`\n── ${libelle} (modèle : ${modele})\n\n${contenu}`);
  else {
    await envoyerBriefing(config!, {
      date,
      modele,
      contenu,
      nbArticles: articles.length,
      ...(publique ? { public: true } : {}),
    });
    console.log(`${libelle} enregistré (modèle : ${modele}).`);
  }
}

let commun: { contenu: string; modele: string } | null = null;
if (faireCommun) {
  commun = await generer(contexte.dossiers, contexte.briefingPrecedent);
  await publier(commun.contenu, commun.modele, false);
}
if (fairePublic) {
  // Sans dossier chez MOH, la version commune est déjà neutre : pas d'appel de plus.
  const neutre = commun && contexte.dossiers.length === 0 ? commun : await generer([], contexte.briefingPrecedentPublic ?? null);
  await publier(neutre.contenu, neutre.modele, true);
}
