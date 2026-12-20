/** Routes du collecteur GitHub Actions (jeton INGEST_TOKEN). */
import { Hono } from 'hono';
import { briefingEntrantSchema, dateParis, histoireEntranteSchema, ingestionSchema, jalonsEntrantSchema, rattrapageEntrantSchema, sujetsEntrantSchema } from '@veille/shared';
import { FRONTS, joursFraicheurFond } from '@veille/shared/catalogue';
import { exigerJetonIngestion } from '../auth.ts';
import { contexteBriefing, contexteSujets, enregistrerBriefing, enregistrerSujets, ingerer } from '../db/ingestion.ts';
import { contexteJalons, enregistrerHistoire, enregistrerJalons, enregistrerRattrapage, fondsAFaire } from '../db/jalons.ts';
import { construireFond } from './app.ts';
import type { Contexte } from '../env.ts';
import { demanderSecours } from '../secours.ts';
import { envoyerBriefingDuJour } from '../courriel.ts';
import { z } from 'zod';

export const ingest = new Hono<Contexte>();

ingest.use('*', exigerJetonIngestion);

ingest.post('/', async (c) => {
  const r = ingestionSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!r.success) return c.json({ erreur: 'données invalides', details: r.error.issues.slice(0, 10) }, 400);
  const retention = Number(c.env.RETENTION_JOURS ?? 365) || 365;
  return c.json(await ingerer(c.env.DB, r.data, retention));
});

// Liens Google News à remplacer par l'adresse réelle de l'article (décodée par le collecteur, voir liensGoogle.ts).
ingest.get('/liens-google', async (c) => {
  const limite = Math.min(Math.max(Number(c.req.query('limite') ?? 40) || 40, 1), 200);
  const depuis = new Date(Date.now() - 3 * 86_400_000).toISOString();
  const { results } = await c.env.DB.prepare(
    'SELECT id, url FROM articles WHERE url LIKE \'https://news.google.com/%\' AND publie_le > ? ORDER BY publie_le DESC LIMIT ?',
  )
    .bind(depuis, limite)
    .all<{ id: string; url: string }>();
  return c.json({ liens: results });
});

ingest.post('/liens-google', async (c) => {
  const r = z
    .object({ liens: z.array(z.object({ id: z.string().max(64), url: z.string().url().max(2000).regex(/^https?:\/\//) })).max(200) })
    .safeParse(await c.req.json().catch(() => undefined));
  if (!r.success) return c.json({ erreur: 'données invalides' }, 400);
  if (r.data.liens.length === 0) return c.json({ remplaces: 0 });
  const resultats = await c.env.DB.batch(
    r.data.liens.map((l) =>
      c.env.DB.prepare('UPDATE articles SET url = ? WHERE id = ? AND url LIKE \'https://news.google.com/%\'').bind(l.url, l.id),
    ),
  );
  return c.json({ remplaces: resultats.reduce((n, x) => n + (x.meta.changes ?? 0), 0) });
});

ingest.get('/contexte', async (c) => {
  const heures = Math.min(Math.max(Number(c.req.query('heures') ?? 24) || 24, 1), 168);
  return c.json(await contexteBriefing(c.env.DB, heures));
});

ingest.post('/briefing', async (c) => {
  const r = briefingEntrantSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!r.success) return c.json({ erreur: 'données invalides', details: r.error.issues.slice(0, 10) }, 400);
  await enregistrerBriefing(c.env.DB, r.data);
  // Par mail, le briefing du jour seulement (pas un ancien qu'on rattrape ou qu'on corrige).
  if (r.data.date !== dateParis()) return c.json({ ok: true });
  try {
    const courriels = await envoyerBriefingDuJour(c.env, new URL(c.req.url).origin, r.data.date, r.data.public === true);
    return c.json({ ok: true, courriels });
  } catch (e) {
    console.error(`Briefing par mail : ${(e as Error).message}`);
    return c.json({ ok: true, courriels: { erreur: (e as Error).message.slice(0, 200) } });
  }
});

ingest.get('/sujets', async (c) => {
  const heures = Math.min(Math.max(Number(c.req.query('heures') ?? 96) || 96, 1), 336);
  return c.json(await contexteSujets(c.env.DB, heures));
});

ingest.post('/sujets', async (c) => {
  const r = sujetsEntrantSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!r.success) return c.json({ erreur: 'données invalides', details: r.error.issues.slice(0, 10) }, 400);
  return c.json(await enregistrerSujets(c.env.DB, r.data));
});

// Chronologie des grands dossiers : derniers jalons et date du dernier passage, puis enregistrement.
ingest.get('/jalons', async (c) => c.json(await contexteJalons(c.env.DB, FRONTS.map((f) => f.id))));

ingest.post('/jalons', async (c) => {
  const r = jalonsEntrantSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!r.success) return c.json({ erreur: 'données invalides', details: r.error.issues.slice(0, 10) }, 400);
  return c.json(await enregistrerJalons(c.env.DB, r.data, new Set(FRONTS.map((f) => f.id))));
});

// Historique d'un grand dossier, proposé de mémoire par Gemini depuis le collecteur : « à vérifier ».
ingest.post('/jalons/histoire', async (c) => {
  const r = histoireEntranteSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!r.success) return c.json({ erreur: 'données invalides', details: r.error.issues.slice(0, 10) }, 400);
  if (!FRONTS.some((f) => f.id === r.data.front)) return c.json({ erreur: 'grand dossier inconnu' }, 404);
  return c.json(await enregistrerHistoire(c.env.DB, r.data.front, r.data.jalons));
});

// Rattrapage d'un grand dossier entre la mémoire de Gemini et le début de la veille (titres de presse).
ingest.post('/jalons/rattrapage', async (c) => {
  const r = rattrapageEntrantSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!r.success) return c.json({ erreur: 'données invalides', details: r.error.issues.slice(0, 10) }, 400);
  if (!FRONTS.some((f) => f.id === r.data.front)) return c.json({ erreur: 'grand dossier inconnu' }, 404);
  return c.json(await enregistrerRattrapage(c.env.DB, r.data.front, r.data.jalons));
});

// « Le fond » des grands dossiers, fait d'office : un dossier par appel (le collecteur appelle à
// chaque passage), d'abord ceux qui n'en ont pas, puis ceux dont le fond a dépassé son délai
// (`joursFraicheurFond` : 13 à 18 jours selon le dossier, étalés). Un dossier
// sans aucun article est sauté (le suivant est tenté) ; Gemini indisponible arrête le passage.
ingest.post('/fond', async (c) => {
  const aFaire = await fondsAFaire(c.env.DB, FRONTS.filter((f) => f.mots).map((f) => f.id), joursFraicheurFond);
  const sautes: string[] = [];
  for (const front of aFaire) {
    const r = await construireFond(c.env, front);
    if ('fond' in r) return c.json({ front, fait: true, reste: aFaire.length - 1 - sautes.length, sautes });
    if (r.statut !== 409) return c.json({ front, fait: false, erreur: r.erreur, reste: aFaire.length, sautes }, r.statut);
    sautes.push(front);
  }
  return c.json({ front: null, fait: false, reste: aFaire.length, sautes });
});

// Secours de Gemini pour le collecteur : Workers AI, par la liaison du Worker (aucun secret en plus).
const demandeSecoursSchema = z.object({
  systeme: z.string().min(1).max(20_000),
  message: z.string().min(1).max(400_000),
  temperature: z.number().min(0).max(2).optional(),
  // Le collecteur demande ce qu'il demanderait à Gemini (jusqu'à 32 768) : `demanderSecours` le ramène
  // au plafond de Workers AI au lieu de refuser la demande.
  maxSortie: z.number().int().min(1).max(65_536).optional(),
  json: z.boolean().optional(),
});

ingest.post('/ia', async (c) => {
  const r = demandeSecoursSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!r.success) return c.json({ erreur: 'données invalides', details: r.error.issues.slice(0, 10) }, 400);
  if (!c.env.AI) return c.json({ erreur: 'Workers AI n’est pas lié au Worker.' }, 503);
  try {
    return c.json(await demanderSecours(c.env.AI, r.data));
  } catch (e) {
    return c.json({ erreur: (e as Error).message.slice(0, 300) }, 502);
  }
});
