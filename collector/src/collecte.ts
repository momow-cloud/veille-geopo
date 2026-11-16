/**
 * Collecte d'un flux : téléchargement, analyse, extraction, classement.
 * Fonctions sans effet de bord hormis le réseau, injectable pour les tests.
 */
import { parseFeed } from '@rowanmanning/feed-parser';
import { classer, extrait, idArticle, nettoyerUrl, texteBrut, type Article, type Sante, type Source } from '@veille/shared';

export const AGENT_UTILISATEUR =
  'Mozilla/5.0 (compatible; VeilleGeopo/1.0; lecteur RSS personnel; +https://github.com/)';

/** Au-delà, un article est considéré comme de l'archive et ignoré. */
export const AGE_MAX_JOURS = 7;

export interface ResultatSource {
  articles: Article[];
  sante: Sante;
}

export const attendre = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/** Attente avant de réessayer après un 429 : `Retry-After` en secondes s'il est raisonnable, sinon 10 s. */
export function delaiRelance(retryAfter: string | null): number {
  const secondes = Number(retryAfter);
  return Number.isFinite(secondes) && secondes > 0 ? Math.min(secondes, 30) * 1000 : 10_000;
}

export async function telecharger(
  url: string,
  faireFetch: typeof fetch = fetch,
  delaiMs = 20_000,
  pause: (ms: number) => Promise<void> = attendre,
): Promise<string> {
  let derniereErreur: unknown;
  for (let essai = 0; essai < 2; essai++) {
    try {
      const reponse = await faireFetch(url, {
        headers: {
          'user-agent': AGENT_UTILISATEUR,
          accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(delaiMs),
      });
      // Trop de requêtes (Google News surtout) : on patiente, puis une seule relance.
      if (reponse.status === 429 && essai === 0) {
        derniereErreur = new Error('HTTP 429');
        await pause(delaiRelance(reponse.headers.get('retry-after')));
        continue;
      }
      if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
      return await reponse.text();
    } catch (e) {
      derniereErreur = e;
      // Une erreur HTTP explicite (403, 404…) ne se corrige pas en réessayant.
      if (e instanceof Error && e.message.startsWith('HTTP ')) break;
    }
  }
  throw derniereErreur instanceof Error ? derniereErreur : new Error(String(derniereErreur));
}

/**
 * Flux de recherche Google News (`news.google.com/rss/search?q=site:…`) : le seul moyen, en RSS,
 * de suivre les sites qui n'ont pas (ou plus) de flux (Reuters, AP, Chatham House…).
 * Le titre se termine par « - Éditeur » et la description ne contient que ce titre : pas d'extrait.
 */
export function estGoogleNews(url: string): boolean {
  try {
    return new URL(url).hostname === 'news.google.com';
  } catch {
    return false;
  }
}

/** Retire le « - Éditeur » final ajouté par Google News. */
export function nettoyerTitreGoogleNews(titre: string): string {
  const coupe = titre.replace(/\s+[-–—]\s+[^-–—]{2,80}$/, '').trim();
  return coupe || titre;
}

export async function analyserFlux(xml: string, source: Source, maintenant = new Date()): Promise<Article[]> {
  const flux = parseFeed(xml);
  const googleNews = estGoogleNews(source.url);
  const limite = maintenant.getTime() - AGE_MAX_JOURS * 86_400_000;
  const vus = new Set<string>();
  const articles: Article[] = [];

  for (const item of flux.items) {
    const brut = texteBrut(item.title ?? '');
    const titre = (googleNews ? nettoyerTitreGoogleNews(brut) : brut).slice(0, 500);
    if (!item.url || !titre) continue;
    let url: string;
    try {
      // L'adresse publiée (avec www) est gardée ; l'identifiant, lui, vient de l'URL canonique.
      url = nettoyerUrl(new URL(item.url, source.site ?? source.url).toString());
    } catch {
      continue;
    }
    const date = item.published ?? item.updated ?? maintenant;
    if (date.getTime() < limite) continue;
    // Une date dans le futur (fuseau mal déclaré) est ramenée à maintenant.
    const publieLe = (date.getTime() > maintenant.getTime() + 3_600_000 ? maintenant : date).toISOString();

    const id = await idArticle(url);
    if (vus.has(id)) continue;
    vus.add(id);

    // On préfère le chapô (description) au contenu, qui est parfois le texte intégral.
    const resume = googleNews ? '' : extrait(item.description ?? item.content ?? '', source.payant);
    const { regions, themes } = classer(`${titre} ${resume}`, source.regions);
    articles.push({
      id,
      sourceId: source.id,
      url,
      titre,
      resume: resume === titre ? '' : resume,
      publieLe,
      langue: source.langue,
      regions,
      themes,
      payant: source.payant,
    });
  }
  return articles;
}

export async function collecterSource(
  source: Source,
  faireFetch: typeof fetch = fetch,
  maintenant = new Date(),
  pause: (ms: number) => Promise<void> = attendre,
): Promise<ResultatSource> {
  const debut = Date.now();
  try {
    const xml = await telecharger(source.url, faireFetch, undefined, pause);
    const articles = await analyserFlux(xml, source, maintenant);
    return {
      articles,
      sante: { sourceId: source.id, ok: true, nbArticles: articles.length, dureeMs: Date.now() - debut, le: maintenant.toISOString() },
    };
  } catch (e) {
    const message = e instanceof Error ? (e.name === 'TimeoutError' ? 'délai dépassé (20 s)' : e.message) : String(e);
    return {
      articles: [],
      sante: {
        sourceId: source.id,
        ok: false,
        erreur: message.slice(0, 500),
        nbArticles: 0,
        dureeMs: Date.now() - debut,
        le: maintenant.toISOString(),
      },
    };
  }
}

/** Exécute les tâches avec au plus `parallele` en vol. */
export async function enParallele<T, R>(elements: T[], parallele: number, tache: (e: T) => Promise<R>): Promise<R[]> {
  const resultats: R[] = new Array(elements.length);
  let suivant = 0;
  const ouvriers = Array.from({ length: Math.min(parallele, elements.length) }, async () => {
    while (suivant < elements.length) {
      const i = suivant++;
      resultats[i] = await tache(elements[i] as T);
    }
  });
  await Promise.all(ouvriers);
  return resultats;
}

/**
 * Collecte toutes les sources. Les flux directs partent 8 par 8 ; les recherches Google News,
 * un par un avec une pause, en même temps : en rafale, Google répond 429 aux IP de GitHub Actions.
 */
export async function collecterTout(
  sources: Source[],
  faireFetch: typeof fetch = fetch,
  { pauseGoogleMs = 2_000, pause = attendre, maintenant = new Date() } = {},
): Promise<ResultatSource[]> {
  const google = sources.filter((s) => estGoogleNews(s.url));
  const autres = sources.filter((s) => !estGoogleNews(s.url));
  const [resAutres, resGoogle] = await Promise.all([
    enParallele(autres, 8, (s) => collecterSource(s, faireFetch, maintenant, pause)),
    (async () => {
      const res: ResultatSource[] = [];
      for (const [i, s] of google.entries()) {
        if (i > 0) await pause(pauseGoogleMs);
        res.push(await collecterSource(s, faireFetch, maintenant, pause));
      }
      return res;
    })(),
  ]);
  const parId = new Map([...resAutres, ...resGoogle].map((r) => [r.sante.sourceId, r]));
  return sources.map((s) => parId.get(s.id) as ResultatSource);
}
