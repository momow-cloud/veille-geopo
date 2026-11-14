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
}

const COLONNES = `a.id, a.source_id, s.nom AS source_nom, a.url, a.titre, a.resume, a.publie_le,
  a.regions, a.themes, a.payant, a.favori`;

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
  const { results } = await db
    .prepare(
      `SELECT ${COLONNES} FROM articles a LEFT JOIN sources s ON s.id = a.source_id
       ${where} ORDER BY a.publie_le DESC, a.id DESC LIMIT ?`,
    )
    .bind(...params, limite + 1)
    .all<LigneArticle>();

  const articles = results.slice(0, limite).map(versVue);
  const dernier = articles.at(-1);
  return { articles, suivant: results.length > limite && dernier ? `${dernier.publieLe}|${dernier.id}` : null };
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
