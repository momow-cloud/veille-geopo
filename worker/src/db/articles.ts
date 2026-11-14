/** Lecture du fil d'articles : filtres, recherche plein texte, pagination par curseur. */
import { requeteFts } from '@veille/shared';
import { jsonListe, versListe } from './outils.ts';

export interface ArticleVue {
  id: string;
  sourceId: string;
  sourceNom: string;
  url: string;
  titre: string;
  resume: string;
  publieLe: string;
  regions: string[];
  themes: string[];
  payant: boolean;
  favori: boolean;
  sujetId: string | null;
  /** Ce que l'article apporte de neuf dans son sujet (null : pas évalué, ou rien de neuf si `redondant`). */
  apport: string | null;
  redondant: boolean;
  /** Présent dans le fil groupé : l'article est la tête de son sujet. */
  sujet?: ResumeSujet;
}

export interface ResumeSujet {
  id: string;
  titre: string | null;
  nbArticles: number;
  nbSources: number;
  debut: string;
  /** Apport le plus récent du sujet (pas forcément celui de l'article de tête). */
  dernierApport: string | null;
}

interface LigneArticle {
  id: string;
  source_id: string;
  source_nom: string | null;
  url: string;
  titre: string;
  resume: string;
  publie_le: string;
  regions: string;
  themes: string;
  payant: number;
  favori: number;
  sujet_id: string | null;
  apport: string | null;
  apport_le: string | null;
}

const COLONNES = `a.id, a.source_id, s.nom AS source_nom, a.url, a.titre, a.resume, a.publie_le,
  a.regions, a.themes, a.payant, a.favori, a.sujet_id, a.apport, a.apport_le`;

export function versVue(l: LigneArticle): ArticleVue {
  return {
    id: l.id,
    sourceId: l.source_id,
    sourceNom: l.source_nom ?? l.source_id,
    url: l.url,
    titre: l.titre,
    resume: l.resume,
    publieLe: l.publie_le,
    regions: versListe(l.regions),
    themes: versListe(l.themes),
    payant: l.payant === 1,
    favori: l.favori === 1,
    sujetId: l.sujet_id,
    apport: l.apport,
    redondant: l.apport_le !== null && l.apport === null,
  };
}

export interface FiltresArticles {
  q?: string | undefined;
  regions?: string[] | undefined;
  themes?: string[] | undefined;
  sources?: string[] | undefined;
  favoris?: boolean | undefined;
  /** Identifiant de dossier : restreint aux articles qui correspondent à ses mots-clés. */
  dossier?: string | undefined;
  /** Ne garde que les articles publiés depuis cette date ISO. */
  depuis?: string | undefined;
  /** Curseur renvoyé par la page précédente. */
  avant?: string | undefined;
  limite?: number | undefined;
  /** Une ligne par sujet : seul l'article le plus récent de chaque sujet est renvoyé, avec le résumé du sujet. */
  grouper?: boolean | undefined;
}

export interface PageArticles {
  articles: ArticleVue[];
  suivant: string | null;
}

/** Requête FTS « au moins un des mots-clés » pour un dossier. */
export function requeteMotsCles(motsCles: string[]): string | null {
  const termes = motsCles
    .map((m) => requeteFts(m.includes(' ') ? `"${m}"` : m))
    .filter((t): t is string => t !== null)
    .map((t) => `(${t})`);
  return termes.length ? termes.join(' OR ') : null;
}

export async function listerArticles(db: D1Database, f: FiltresArticles): Promise<PageArticles> {
  const conditions: string[] = [];
  const params: unknown[] = [];
  const limite = Math.min(Math.max(f.limite ?? 30, 1), 100);

  const fts: string[] = [];
  const recherche = f.q ? requeteFts(f.q) : null;
  if (f.q && !recherche) return { articles: [], suivant: null };
  if (recherche) fts.push(`(${recherche})`);
  if (f.dossier) {
    const ligne = await db.prepare('SELECT mots_cles FROM dossiers WHERE id = ?').bind(f.dossier).first<{ mots_cles: string }>();
    const requete = requeteMotsCles(jsonListe(ligne?.mots_cles));
    if (!requete) return { articles: [], suivant: null };
    fts.push(`(${requete})`);
  }
  if (fts.length) {
    conditions.push('a.rowid IN (SELECT rowid FROM articles_fts WHERE articles_fts MATCH ?)');
    params.push(fts.join(' AND '));
  }

  const ou = (colonne: string, valeurs: string[] | undefined) => {
    if (!valeurs?.length) return;
    conditions.push(`(${valeurs.map(() => `${colonne} LIKE ?`).join(' OR ')})`);
    params.push(...valeurs.map((v) => `%,${v},%`));
  };
  ou('a.regions', f.regions);
  ou('a.themes', f.themes);
  if (f.sources?.length) {
    conditions.push(`a.source_id IN (${f.sources.map(() => '?').join(',')})`);
    params.push(...f.sources);
  }
  if (f.favoris) conditions.push('a.favori = 1');
  if (f.depuis) {
    conditions.push('a.publie_le >= ?');
    params.push(f.depuis);
  }
  if (f.avant) {
    const [date, id] = f.avant.split('|');
    if (date && id) {
      conditions.push('(a.publie_le < ? OR (a.publie_le = ? AND a.id < ?))');
      params.push(date, date, id);
    }
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  // Groupé, on lit plus de lignes que la limite : plusieurs articles d'un même sujet se suivent.
  const aLire = f.grouper ? limite * 3 : limite;
  const { results } = await db
    .prepare(
      `SELECT ${COLONNES} FROM articles a LEFT JOIN sources s ON s.id = a.source_id
       ${where} ORDER BY a.publie_le DESC, a.id DESC LIMIT ?`,
    )
    .bind(...params, aLire + 1)
    .all<LigneArticle>();

  if (!f.grouper) {
    const articles = results.slice(0, limite).map(versVue);
    const dernier = articles.at(-1);
    return { articles, suivant: results.length > limite && dernier ? `${dernier.publieLe}|${dernier.id}` : null };
  }

  // Une tête par sujet. Le client écarte un sujet déjà vu sur une page précédente.
  const tetes: ArticleVue[] = [];
  const vus = new Set<string>();
  let consommees = 0;
  for (const l of results.slice(0, aLire)) {
    if (tetes.length >= limite) break;
    consommees++;
    const cle = l.sujet_id ?? l.id;
    if (vus.has(cle)) continue;
    vus.add(cle);
    tetes.push(versVue(l));
  }
  const derniere = results[consommees - 1];
  const reste = consommees < results.length;
  await joindreResumes(db, tetes);
  return { articles: tetes, suivant: reste && derniere ? `${derniere.publie_le}|${derniere.id}` : null };
}

/** Ajoute à chaque tête de sujet le nombre d'articles et de sources, le titre et le dernier apport. */
async function joindreResumes(db: D1Database, tetes: ArticleVue[]): Promise<void> {
  const ids = [...new Set(tetes.map((a) => a.sujetId).filter((id): id is string => id !== null))];
  if (ids.length === 0) return;
  const marques = ids.map(() => '?').join(',');
  const [stats, apports] = await db.batch([
    db
      .prepare(
        `SELECT a.sujet_id AS id, su.titre, COUNT(*) AS nb, COUNT(DISTINCT a.source_id) AS nb_sources, MIN(a.publie_le) AS debut
         FROM articles a LEFT JOIN sujets su ON su.id = a.sujet_id
         WHERE a.sujet_id IN (${marques}) GROUP BY a.sujet_id`,
      )
      .bind(...ids),
    db
      .prepare(
        `SELECT sujet_id AS id, apport FROM articles
         WHERE sujet_id IN (${marques}) AND apport IS NOT NULL ORDER BY publie_le DESC`,
      )
      .bind(...ids),
  ]);
  const dernierApport = new Map<string, string>();
  for (const l of (apports?.results ?? []) as { id: string; apport: string }[]) if (!dernierApport.has(l.id)) dernierApport.set(l.id, l.apport);
  const parId = new Map(
    ((stats?.results ?? []) as { id: string; titre: string | null; nb: number; nb_sources: number; debut: string }[]).map((l) => [l.id, l]),
  );
  for (const a of tetes) {
    const l = a.sujetId ? parId.get(a.sujetId) : undefined;
    if (!l || !a.sujetId || l.nb < 2) continue; // un article seul n’est pas un sujet à afficher
    a.sujet = { id: a.sujetId, titre: l.titre, nbArticles: l.nb, nbSources: l.nb_sources, debut: l.debut, dernierApport: dernierApport.get(a.sujetId) ?? null };
  }
}

/** Un sujet et tous ses articles, du plus récent au plus ancien. */
export async function lireSujet(db: D1Database, id: string): Promise<{ sujet: ResumeSujet; articles: ArticleVue[] } | null> {
  const { results } = await db
    .prepare(
      `SELECT ${COLONNES} FROM articles a LEFT JOIN sources s ON s.id = a.source_id
       WHERE a.sujet_id = ? ORDER BY a.publie_le DESC, a.id DESC LIMIT 200`,
    )
    .bind(id)
    .all<LigneArticle>();
  if (results.length === 0) return null;
  const articles = results.map(versVue);
  const titre = await db.prepare('SELECT titre FROM sujets WHERE id = ?').bind(id).first<string>('titre');
  return {
    sujet: {
      id,
      titre: titre ?? null,
      nbArticles: articles.length,
      nbSources: new Set(articles.map((a) => a.sourceId)).size,
      debut: articles.at(-1)?.publieLe ?? '',
      dernierApport: articles.find((a) => a.apport)?.apport ?? null,
    },
    articles,
  };
}

export async function articlesParIds(db: D1Database, ids: string[]): Promise<ArticleVue[]> {
  if (ids.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT ${COLONNES} FROM articles a LEFT JOIN sources s ON s.id = a.source_id
       WHERE a.id IN (${ids.map(() => '?').join(',')})`,
    )
    .bind(...ids)
    .all<LigneArticle>();
  const parId = new Map(results.map((l) => [l.id, versVue(l)]));
  return ids.map((id) => parId.get(id)).filter((a): a is ArticleVue => Boolean(a));
}

export async function marquerFavori(db: D1Database, id: string, favori: boolean): Promise<boolean> {
  const r = await db.prepare('UPDATE articles SET favori = ? WHERE id = ?').bind(favori ? 1 : 0, id).run();
  return r.meta.changes > 0;
}
