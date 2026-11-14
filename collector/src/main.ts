/**
 * Collecte de toutes les sources actives, puis envoi au Worker.
 *
 *   npm run collecter                 → collecte et envoie (VEILLE_API_URL + VEILLE_INGEST_TOKEN)
 *   npm run collecter -- --a-sec      → collecte et affiche, sans rien envoyer
 */
import { configDepuisEnv, envoyerIngestion } from './api.ts';
import { collecterSource, enParallele } from './collecte.ts';
import { lireSources } from './sources.ts';

const aSec = process.argv.includes('--a-sec');
const config = configDepuisEnv();
if (!aSec && !config) {
  console.error('VEILLE_API_URL et VEILLE_INGEST_TOKEN sont requis (ou lance avec --a-sec pour un essai).');
  process.exit(1);
}

const sources = (await lireSources()).filter((s) => s.actif);
console.log(`Collecte de ${sources.length} sources…`);
const resultats = await enParallele(sources, 8, (s) => collecterSource(s));

for (const { sante } of resultats) {
  const nom = sante.sourceId.padEnd(26);
  console.log(sante.ok ? `  ✓ ${nom} ${String(sante.nbArticles).padStart(3)} articles  ${sante.dureeMs} ms` : `  ✗ ${nom} ${sante.erreur}`);
}
const articles = resultats.flatMap((r) => r.articles);
const echecs = resultats.filter((r) => !r.sante.ok).length;
console.log(`${articles.length} articles récents, ${echecs} source(s) en échec.`);

if (aSec || !config) process.exit(0);

const { inseres } = await envoyerIngestion(config, {
  sources,
  sante: resultats.map((r) => r.sante),
  articles,
});
console.log(`${inseres} nouveaux articles enregistrés.`);
// Ne fait pas échouer le workflow pour quelques sources en panne : c'est visible dans l'app.
if (echecs === sources.length) {
  console.error('Toutes les sources ont échoué : problème réseau probable.');
  process.exit(1);
}
