/** Échanges avec le Worker (l'API privée de l'app). */
import type { Article, BriefingEntrant, Ingestion } from '@veille/shared';

export interface ConfigApi {
  url: string;
  jeton: string;
  fetch?: typeof fetch;
}

export function configDepuisEnv(env = process.env): ConfigApi | null {
  const url = env.VEILLE_API_URL?.replace(/\/+$/, '');
  const jeton = env.VEILLE_INGEST_TOKEN;
  if (!url || !jeton) return null;
  return { url, jeton };
}

async function appeler<T>(config: ConfigApi, chemin: string, init: RequestInit = {}): Promise<T> {
  const reponse = await (config.fetch ?? fetch)(`${config.url}${chemin}`, {
    ...init,
    headers: { authorization: `Bearer ${config.jeton}`, 'content-type': 'application/json' },
  });
  const texte = await reponse.text();
  if (!reponse.ok) throw new Error(`${init.method ?? 'GET'} ${chemin} → HTTP ${reponse.status} ${texte.slice(0, 300)}`);
  return (texte ? JSON.parse(texte) : {}) as T;
}

export const TAILLE_LOT = 100;

/** Envoie sources et santé dans le premier lot, puis les articles par lots de 100. */
export async function envoyerIngestion(config: ConfigApi, donnees: Ingestion): Promise<{ inseres: number }> {
  let inseres = 0;
  const lots: Article[][] = [];
  for (let i = 0; i < donnees.articles.length; i += TAILLE_LOT) lots.push(donnees.articles.slice(i, i + TAILLE_LOT));
  if (lots.length === 0) lots.push([]);
  for (const [i, articles] of lots.entries()) {
    const corps: Ingestion = i === 0 ? { sources: donnees.sources, sante: donnees.sante, articles } : { sources: [], sante: [], articles };
    const r = await appeler<{ inseres: number }>(config, '/api/ingest', { method: 'POST', body: JSON.stringify(corps) });
    inseres += r.inseres;
  }
  return { inseres };
}

export interface ContexteBriefing {
  date: string;
  articles: { id: string; source: string; url: string; titre: string; resume: string; publieLe: string }[];
  dossiers: { id: string; titre: string; etat: string; motsCles: string[] }[];
  briefingPrecedent: string | null;
}

export function lireContexte(config: ConfigApi, heures: number): Promise<ContexteBriefing> {
  return appeler(config, `/api/ingest/contexte?heures=${heures}`);
}

export function envoyerBriefing(config: ConfigApi, briefing: BriefingEntrant): Promise<unknown> {
  return appeler(config, '/api/ingest/briefing', { method: 'POST', body: JSON.stringify(briefing) });
}
