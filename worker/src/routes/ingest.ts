/** Routes du collecteur GitHub Actions (jeton INGEST_TOKEN). */
import { Hono } from 'hono';
import { briefingEntrantSchema, ingestionSchema } from '@veille/shared';
import { exigerJetonIngestion } from '../auth.ts';
import { contexteBriefing, enregistrerBriefing, ingerer } from '../db/ingestion.ts';
import type { Contexte } from '../env.ts';

export const ingest = new Hono<Contexte>();

ingest.use('*', exigerJetonIngestion);

ingest.post('/', async (c) => {
  const r = ingestionSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!r.success) return c.json({ erreur: 'données invalides', details: r.error.issues.slice(0, 10) }, 400);
  const retention = Number(c.env.RETENTION_JOURS ?? 365) || 365;
  return c.json(await ingerer(c.env.DB, r.data, retention));
});

ingest.get('/contexte', async (c) => {
  const heures = Math.min(Math.max(Number(c.req.query('heures') ?? 24) || 24, 1), 168);
  return c.json(await contexteBriefing(c.env.DB, heures));
});

ingest.post('/briefing', async (c) => {
  const r = briefingEntrantSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!r.success) return c.json({ erreur: 'données invalides', details: r.error.issues.slice(0, 10) }, 400);
  await enregistrerBriefing(c.env.DB, r.data);
  return c.json({ ok: true });
});
