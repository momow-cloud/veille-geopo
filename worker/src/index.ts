/**
 * Point d'entrée du Worker.
 *   /api/ingest/*  collecteur (jeton)
 *   /api/courriel/* liens des mails (jeton d'abonnement)
 *   /api/*         app (cookie de session)
 *   /mcp           clients MCP (jeton)
 *   le reste       fichiers statiques de la PWA (web/dist)
 */
import { Hono } from 'hono';
import type { Contexte } from './env.ts';
import { mcp } from './mcp.ts';
import { app as routesApp } from './routes/app.ts';
import { ingest } from './routes/ingest.ts';
import { courriel } from './routes/courriel.ts';
import { declencherWorkflow } from './declencheur.ts';
import type { Env } from './env.ts';

const app = new Hono<Contexte>();

app.use('*', async (c, suite) => {
  await suite();
  c.header('x-content-type-options', 'nosniff');
  c.header('referrer-policy', 'no-referrer');
  if (c.req.path.startsWith('/api/')) c.header('cache-control', 'no-store');
});

app.route('/api/ingest', ingest);
// Liens des mails (confirmer, se désinscrire) : sans session, donc avant les routes de l'app.
app.route('/api/courriel', courriel);
app.route('/api', routesApp);
app.route('/mcp', mcp);

// Pas d'OAuth ici : l'accès MCP passe par le jeton. Sans ces 404, la PWA répondrait 200 en HTML
// sur ces chemins, et les clients MCP (connecteurs Claude) croiraient à un serveur OAuth.
for (const chemin of ['/.well-known/*', '/register', '/authorize', '/token']) {
  app.all(chemin, (c) => c.json({ erreur: 'pas d’OAuth : utiliser le jeton MCP' }, 404));
}

app.notFound((c) => (c.req.path.startsWith('/api/') ? c.json({ erreur: 'route inconnue' }, 404) : c.env.ASSETS.fetch(c.req.raw)));

app.onError((e, c) => {
  console.error(e);
  return c.json({ erreur: 'erreur interne' }, 500);
});

export default {
  fetch: app.fetch,
  // Cron du Worker (wrangler.jsonc, `triggers.crons`) : lance la collecte ou le briefing sur GitHub.
  async scheduled(controleur: ScheduledController, env: Env) {
    const r = await declencherWorkflow(env, controleur.cron);
    if (r.lance) console.log(`Workflow ${r.workflow} lancé (cron ${controleur.cron}).`);
    else console.error(`Workflow non lancé (cron ${controleur.cron}) : ${r.raison}`);
  },
} satisfies ExportedHandler<Env>;
