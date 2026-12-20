/** Échanges avec le Worker (l'API privée de l'app). */
import type { Article, BriefingEntrant, Secours, HistoireEntrante, Ingestion, JalonsEntrant, RattrapageEntrant, SujetsEntrant } from '@veille/shared';
import type { ContexteJalons } from './jalons.ts';
import type { ContexteSujets } from './sujets.ts';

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

/** Pause avant chaque nouvelle tentative (une coupure réseau passagère, ECONNRESET vu le 17/11/2026). */
export const PAUSES_MS = [2_000, 8_000];

/**
 * Appel au Worker. `reessayer` : seulement pour un appel qu'on peut rejouer sans doublon (lecture,
 * articles en INSERT OR IGNORE) ; refait l'appel sur une erreur réseau ou un HTTP 5xx.
 */
export async function appeler<T>(config: ConfigApi, chemin: string, init: RequestInit = {}, reessayer = false, pauses = PAUSES_MS): Promise<T> {
  const methode = init.method ?? 'GET';
  for (let essai = 0; ; essai++) {
    let reponse: Response;
    try {
      reponse = await (config.fetch ?? fetch)(`${config.url}${chemin}`, {
        ...init,
        headers: {
          authorization: `Bearer ${config.jeton}`,
          'content-type': 'application/json',
        },
      });
    } catch (e) {
      if (!reessayer || essai >= pauses.length || !(e instanceof TypeError)) throw e;
      console.warn(`${methode} ${chemin} : ${e.message}${e.cause ? ` (${String((e.cause as Error).message ?? e.cause)})` : ''}, nouvel essai`);
      await new Promise((r) => setTimeout(r, pauses[essai]));
      continue;
    }
    const texte = await reponse.text();
    if (reponse.status >= 500 && reessayer && essai < pauses.length) {
      console.warn(`${methode} ${chemin} → HTTP ${reponse.status}, nouvel essai`);
      await new Promise((r) => setTimeout(r, pauses[essai]));
      continue;
    }
    if (!reponse.ok) throw new Error(`${methode} ${chemin} → HTTP ${reponse.status} ${texte.slice(0, 300)}`);
    return (texte ? JSON.parse(texte) : {}) as T;
  }
}

export const TAILLE_LOT = 100;

/** Envoie sources et santé dans le premier lot, puis les articles par lots de 100. */
export async function envoyerIngestion(config: ConfigApi, donnees: Ingestion, pauses = PAUSES_MS): Promise<{ inseres: number }> {
  let inseres = 0;
  const lots: Article[][] = [];
  for (let i = 0; i < donnees.articles.length; i += TAILLE_LOT) lots.push(donnees.articles.slice(i, i + TAILLE_LOT));
  if (lots.length === 0) lots.push([]);
  for (const [i, articles] of lots.entries()) {
    const corps: Ingestion = i === 0 ? { sources: donnees.sources, sante: donnees.sante, articles } : { sources: [], sante: [], articles };
    const r = await appeler<{ inseres: number }>(config, '/api/ingest', { method: 'POST', body: JSON.stringify(corps) }, true, pauses);
    inseres += r.inseres;
  }
  return { inseres };
}

export interface ContexteBriefing {
  date: string;
  articles: {
    id: string;
    source: string;
    url: string;
    titre: string;
    resume: string;
    publieLe: string;
    /** Sujet de regroupement ; absent d'un Worker antérieur au 15/12/2026. */
    sujetId?: string | null;
  }[];
  dossiers: {
    id: string;
    titre: string;
    etat: string;
    motsCles: string[];
    these?: string;
    indicateurs?: string[];
  }[];
  briefingPrecedent: string | null;
  /** Date (AAAA-MM-JJ) du briefing le plus récent ; absente d'un Worker antérieur au 15/11/2026. */
  dernierBriefing?: string | null;
  /** Version des visiteurs (sans dossiers) ; absentes d'un Worker antérieur au 17/11/2026. */
  briefingPrecedentPublic?: string | null;
  dernierBriefingPublic?: string | null;
  /** Fiches de risque pays ; absentes d'un Worker antérieur au 16/11/2026. */
  risques?: {
    nom: string;
    organisme: string;
    dateFiche: string;
    notes: { libelle: string; valeur: string }[];
    tendance: string;
    points: string[];
  }[];
}

export function lireContexte(config: ConfigApi, heures: number): Promise<ContexteBriefing> {
  return appeler(config, `/api/ingest/contexte?heures=${heures}`, {}, true);
}

export function envoyerBriefing(config: ConfigApi, briefing: BriefingEntrant): Promise<unknown> {
  return appeler(config, '/api/ingest/briefing', {
    method: 'POST',
    body: JSON.stringify(briefing),
  });
}

export function lireContexteSujets(config: ConfigApi, heures: number): Promise<ContexteSujets> {
  return appeler(config, `/api/ingest/sujets?heures=${heures}`, {}, true);
}

/** Envoie le regroupement par morceaux (le premier passage en production rattache des centaines d'articles). */
export async function envoyerSujets(config: ConfigApi, d: SujetsEntrant): Promise<{ ecritures: number }> {
  const MORCEAU = 400;
  let ecritures = 0;
  // Sujets et attributions d'abord, fusions et apports à la fin : une fusion doit voir les attributions.
  for (let i = 0; i < Math.max(d.sujets.length, d.attributions.length); i += MORCEAU) {
    const r = await appeler<{ ecritures: number }>(config, '/api/ingest/sujets', {
      method: 'POST',
      body: JSON.stringify({
        sujets: d.sujets.slice(i, i + MORCEAU),
        attributions: d.attributions.slice(i, i + MORCEAU),
      }),
    });
    ecritures += r.ecritures;
  }
  // Liens avant les fusions dans le même envoi : le Worker les écrit dans cet ordre.
  const liens = d.liens.slice(0, 1000);
  const tri = d.tri.slice(0, 1000);
  if (d.fusions.length || d.apports.length || liens.length || tri.length) {
    const r = await appeler<{ ecritures: number }>(config, '/api/ingest/sujets', {
      method: 'POST',
      body: JSON.stringify({
        fusions: d.fusions,
        apports: d.apports,
        liens,
        tri,
      }),
    });
    ecritures += r.ecritures;
  }
  return { ecritures };
}

export function lireContexteJalons(config: ConfigApi): Promise<ContexteJalons> {
  return appeler(config, '/api/ingest/jalons', {}, true);
}

export function envoyerJalons(config: ConfigApi, d: JalonsEntrant): Promise<unknown> {
  return appeler(config, '/api/ingest/jalons', {
    method: 'POST',
    body: JSON.stringify(d),
  });
}

export function envoyerHistoire(config: ConfigApi, d: HistoireEntrante): Promise<{ ajoutes: number }> {
  return appeler(config, '/api/ingest/jalons/histoire', {
    method: 'POST',
    body: JSON.stringify(d),
  });
}

export function envoyerRattrapage(config: ConfigApi, d: RattrapageEntrant): Promise<{ ajoutes: number }> {
  return appeler(config, '/api/ingest/jalons/rattrapage', {
    method: 'POST',
    body: JSON.stringify(d),
  });
}

/** « Le fond » d'un grand dossier, écrit par le Worker (Gemini) : celui qui en a le plus besoin. */
export interface ResultatFond {
  front: string | null;
  fait: boolean;
  reste: number;
  sautes: string[];
  erreur?: string;
}

export function construireFondSuivant(config: ConfigApi): Promise<ResultatFond> {
  return appeler(config, '/api/ingest/fond', { method: 'POST' });
}

/** Secours de Gemini (Workers AI) par le Worker : le collecteur n'a pas besoin d'autre secret. */
export function secoursParWorker(config: ConfigApi): Secours {
  return (d) =>
    appeler(config, '/api/ingest/ia', {
      method: 'POST',
      body: JSON.stringify(d),
      signal: AbortSignal.timeout(120_000),
    });
}
