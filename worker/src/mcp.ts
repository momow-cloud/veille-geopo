/**
 * Serveur MCP distant (transport « Streamable HTTP », mode sans état, réponses JSON).
 *
 * Il permet à Claude (Desktop, Code), Hermes Agent ou tout client MCP de
 * chercher dans la base d'articles, lire les briefings et dossiers, et écrire
 * des notes. Authentification : en-tête « Authorization: Bearer <MCP_TOKEN> »,
 * ou, pour les clients qui ne savent pas envoyer d'en-tête, /mcp/<MCP_TOKEN>.
 *
 * Pour ajouter un outil : une entrée dans OUTILS, avec un schéma zod et une fonction.
 */
import { Hono } from 'hono';
import { z } from 'zod';
import { LIBELLES_REGIONS, LIBELLES_THEMES, REGIONS, THEMES } from '@veille/shared';
import { bearerValide } from './auth.ts';
import { listerArticles, type ArticleVue } from './db/articles.ts';
import { creerNote, listerDossiers, listerNotes, lireDossier } from './db/atelier.ts';
import { lireBriefing, listerSources } from './db/lecture.ts';
import type { Contexte, Env } from './env.ts';

const VERSIONS_PROTOCOLE = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

interface Outil<S extends z.ZodObject> {
  description: string;
  entree: S;
  lectureSeule: boolean;
  executer: (env: Env, args: z.infer<S>) => Promise<unknown>;
}

const definir = <S extends z.ZodObject>(o: Outil<S>) => o;

const articleCompact = (a: ArticleVue) => ({
  id: a.id,
  source: a.sourceNom,
  date: a.publieLe,
  titre: a.titre,
  resume: a.resume || undefined,
  url: a.url,
  regions: a.regions,
  themes: a.themes,
  favori: a.favori || undefined,
});

export const OUTILS = {
  rechercher_articles: definir({
    description:
      "Cherche dans la base d'articles géopolitiques collectés (titres et chapôs, jamais le texte intégral). " +
      'Recherche plein texte insensible aux accents ; "guillemets" pour une expression exacte, -mot pour exclure. ' +
      `Régions : ${REGIONS.join(', ')}. Thèmes : ${THEMES.join(', ')}.`,
    entree: z.object({
      requete: z.string().optional().describe('Mots à chercher'),
      regions: z.array(z.enum(REGIONS)).optional(),
      themes: z.array(z.enum(THEMES)).optional(),
      sources: z.array(z.string()).optional().describe('Identifiants de sources (voir etat_des_sources)'),
      dossier_id: z.string().optional().describe("Restreint aux articles correspondant aux mots-clés d'un dossier"),
      favoris: z.boolean().optional(),
      depuis_jours: z.number().int().min(1).max(365).optional().describe('Ancienneté maximale en jours'),
      limite: z.number().int().min(1).max(100).optional().describe('30 par défaut'),
      curseur: z.string().optional().describe('Valeur « suivant » de la page précédente'),
    }),
    lectureSeule: true,
    async executer(env, a) {
      const page = await listerArticles(env.DB, {
        q: a.requete,
        regions: a.regions,
        themes: a.themes,
        sources: a.sources,
        dossier: a.dossier_id,
        favoris: a.favoris,
        depuis: a.depuis_jours ? new Date(Date.now() - a.depuis_jours * 86_400_000).toISOString() : undefined,
        avant: a.curseur,
        limite: a.limite,
      });
      return { articles: page.articles.map(articleCompact), suivant: page.suivant };
    },
  }),

  lire_briefing: definir({
    description: 'Renvoie le briefing quotidien (Markdown) du jour indiqué, ou le plus récent.',
    entree: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('AAAA-MM-JJ') }),
    lectureSeule: true,
    async executer(env, a) {
      return (await lireBriefing(env.DB, a.date)) ?? { message: 'Aucun briefing pour cette date.' };
    },
  }),

  lister_dossiers: definir({
    description:
      "Liste les dossiers suivis par l'utilisateur, avec son état des lieux (ce qu'il sait déjà) et leurs mots-clés. " +
      "À lire avant d'analyser un sujet, pour ne pas lui répéter ce qu'il sait.",
    entree: z.object({}),
    lectureSeule: true,
    async executer(env) {
      return { dossiers: await listerDossiers(env.DB) };
    },
  }),

  lire_dossier: definir({
    description: "Un dossier, ses notes et ses articles les plus récents.",
    entree: z.object({ id: z.string(), limite_articles: z.number().int().min(1).max(50).optional() }),
    lectureSeule: true,
    async executer(env, a) {
      const dossier = await lireDossier(env.DB, a.id);
      if (!dossier) throw new Error('Dossier introuvable.');
      const [articles, notes] = await Promise.all([
        listerArticles(env.DB, { dossier: a.id, limite: a.limite_articles ?? 20 }),
        listerNotes(env.DB, { dossier: a.id, limite: 50 }),
      ]);
      return { dossier, notes, articles: articles.articles.map(articleCompact) };
    },
  }),

  lister_notes: definir({
    description: "Notes de l'utilisateur, les plus récentes d'abord, éventuellement filtrées par dossier ou par article.",
    entree: z.object({
      dossier_id: z.string().optional(),
      article_id: z.string().optional(),
      limite: z.number().int().min(1).max(200).optional(),
    }),
    lectureSeule: true,
    async executer(env, a) {
      return { notes: await listerNotes(env.DB, { dossier: a.dossier_id, article: a.article_id, limite: a.limite ?? 50 }) };
    },
  }),

  ajouter_note: definir({
    description:
      "Ajoute une note dans le carnet de l'utilisateur (visible dans l'app, marquée « MCP »). " +
      "Rattache-la si possible à des articles (ids de rechercher_articles) et/ou à un dossier.",
    entree: z.object({
      texte: z.string().min(1).max(10_000),
      article_ids: z.array(z.string().length(16)).max(50).optional(),
      dossier_id: z.string().optional(),
    }),
    lectureSeule: false,
    async executer(env, a) {
      if (a.dossier_id && !(await lireDossier(env.DB, a.dossier_id))) throw new Error('Dossier introuvable.');
      const note = await creerNote(
        env.DB,
        { texte: a.texte, articleIds: a.article_ids ?? [], dossierId: a.dossier_id ?? null, pieceId: null },
        'mcp',
      );
      return { note };
    },
  }),

  etat_des_sources: definir({
    description: 'Liste les sources suivies avec leur état de santé (dernier succès, erreurs, volume sur 7 jours).',
    entree: z.object({}),
    lectureSeule: true,
    async executer(env) {
      return { sources: await listerSources(env.DB), regions: LIBELLES_REGIONS, themes: LIBELLES_THEMES };
    },
  }),
};

type NomOutil = keyof typeof OUTILS;

interface RequeteJsonRpc {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const resultat = (id: RequeteJsonRpc['id'], result: unknown) => ({ jsonrpc: '2.0', id: id ?? null, result });
const erreur = (id: RequeteJsonRpc['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

export async function traiterMessage(env: Env, m: RequeteJsonRpc): Promise<object | null> {
  // Une notification (pas d'id) n'appelle pas de réponse.
  if (m.id === undefined) return null;
  switch (m.method) {
    case 'initialize': {
      const demandee = typeof m.params?.protocolVersion === 'string' ? m.params.protocolVersion : '';
      return resultat(m.id, {
        protocolVersion: VERSIONS_PROTOCOLE.includes(demandee) ? demandee : VERSIONS_PROTOCOLE[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'veille-geopo', title: 'Veille géopolitique', version: '1.0.0' },
        instructions:
          "Base de veille géopolitique personnelle d'un analyste confirmé. Commence par lister_dossiers pour connaître ce qu'il sait déjà ; " +
          'ne lui répète pas le contexte connu, concentre-toi sur le nouveau, les signaux faibles et les désaccords entre sources. ' +
          'Cite toujours les articles par leur source et leur URL.',
      });
    }
    case 'ping':
      return resultat(m.id, {});
    case 'tools/list':
      return resultat(m.id, {
        tools: Object.entries(OUTILS).map(([nom, o]) => ({
          name: nom,
          description: o.description,
          inputSchema: z.toJSONSchema(o.entree, { io: 'input' }),
          annotations: { readOnlyHint: o.lectureSeule, openWorldHint: false },
        })),
      });
    case 'tools/call': {
      const nom = m.params?.name as NomOutil;
      const outil = OUTILS[nom] as Outil<z.ZodObject> | undefined;
      if (!outil) return erreur(m.id, -32602, `Outil inconnu : ${String(nom)}`);
      const args = outil.entree.safeParse(m.params?.arguments ?? {});
      if (!args.success) {
        return resultat(m.id, {
          isError: true,
          content: [{ type: 'text', text: `Arguments invalides : ${args.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join(' ; ')}` }],
        });
      }
      try {
        const donnees = await outil.executer(env, args.data);
        return resultat(m.id, {
          content: [{ type: 'text', text: JSON.stringify(donnees, null, 1) }],
          structuredContent: donnees,
        });
      } catch (e) {
        return resultat(m.id, { isError: true, content: [{ type: 'text', text: (e as Error).message }] });
      }
    }
    default:
      return erreur(m.id, -32601, `Méthode non prise en charge : ${String(m.method)}`);
  }
}

export const mcp = new Hono<Contexte>();

mcp.all('/:jeton?', async (c) => {
  const autorise = await bearerValide(c, c.env.MCP_TOKEN, c.req.param('jeton') ?? undefined) || (await bearerValide(c, c.env.MCP_TOKEN));
  if (!autorise) return c.json(erreur(null, -32001, 'Non autorisé'), 401);
  if (c.req.method === 'DELETE') return c.body(null, 204);
  // Pas de flux SSE côté serveur : mode sans état.
  if (c.req.method !== 'POST') return c.body(null, 405, { allow: 'POST' });

  const corps: unknown = await c.req.json().catch(() => undefined);
  if (corps === undefined) return c.json(erreur(null, -32700, 'JSON invalide'), 400);
  const messages = (Array.isArray(corps) ? corps : [corps]) as RequeteJsonRpc[];
  const reponses = (await Promise.all(messages.map((m) => traiterMessage(c.env, m)))).filter((r) => r !== null);
  if (reponses.length === 0) return c.body(null, 202);
  return c.json(Array.isArray(corps) ? reponses : reponses[0]);
});
