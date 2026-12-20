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
  /** Date du dernier article du sujet. */
  fin?: string;
  /** Articles parus dans les dernières 72 h (vue « du moment »). */
  recents?: number;
}

/** Un sujet voisin : mêmes acteurs, autre épisode ou autre angle. */
export interface SujetLie {
  id: string;
  titre: string;
  nbArticles: number;
  fin: string;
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
  /** Compte dont on lit les favoris (filtre `favoris`). Par défaut : MOH. */
  compte?: string | undefined;
  /** Groupes de mots-clés (catalogue) : au moins un mot de chaque groupe. */
  mots?: string[][] | undefined;
  /** Identifiant de dossier : restreint aux articles qui correspondent à ses mots-clés. */
  dossier?: string | undefined;
  /** Seulement les articles écartés par le tri géopolitique (faits divers, sport…), pour vérifier le tri. */
  ecartes?: boolean | undefined;
  /** Types de sources (revue, think-tank, institution…). */
  typesSources?: string[] | undefined;
  /** Ne garde que les articles publiés depuis cette date ISO. */
  depuis?: string | undefined;
  /** Curseur renvoyé par la page précédente. */
  avant?: string | undefined;
  limite?: number | undefined;
  /** Une ligne par sujet : seul l'article le plus récent de chaque sujet est renvoyé, avec le résumé du sujet. */
  grouper?: boolean | undefined;
}

/** Fenêtres des deux vues du fil. */
export const HEURES_JOUR = 24;
export const JOURS_MOMENT = 7;
const HEURES_RECENTS = 72;
/** Un article écarté par le tri (faits divers, sport, culture…) n'apparaît ni dans le fil ni dans les sujets. */
export const VISIBLE = 'COALESCE(a.hors_champ, 0) = 0';
const VISIBLE_B = 'COALESCE(b.hors_champ, 0) = 0';
const ilYa = (heures: number) => new Date(Date.now() - heures * 3_600_000).toISOString();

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

/** Conditions SQL des filtres (sur l'alias `a`). null : aucun article ne peut correspondre. */
async function conditionsFiltres(db: D1Database, f: FiltresArticles): Promise<{ conditions: string[]; params: unknown[] } | null> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  const fts: string[] = [];
  const recherche = f.q ? requeteFts(f.q) : null;
  if (f.q && !recherche) return null;
  if (recherche) fts.push(`(${recherche})`);
  for (const groupe of f.mots ?? []) {
    const requete = requeteMotsCles(groupe);
    if (!requete) return null;
    fts.push(`(${requete})`);
  }
  if (f.dossier) {
    const ligne = await db
      .prepare('SELECT mots_cles FROM dossiers WHERE id = ? AND compte_id = ?')
      .bind(f.dossier, f.compte ?? 'admin')
      .first<{ mots_cles: string }>();
    const requete = requeteMotsCles(jsonListe(ligne?.mots_cles));
    if (!requete) return null;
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
  if (f.typesSources?.length) {
    conditions.push(`a.source_id IN (SELECT id FROM sources WHERE type IN (${f.typesSources.map(() => '?').join(',')}))`);
    params.push(...f.typesSources);
  }
  if (f.favoris) {
    conditions.push('a.id IN (SELECT article_id FROM favoris WHERE compte_id = ?)');
    params.push(f.compte ?? 'admin');
  }
  // Les favoris restent visibles même écartés : c'est un choix explicite.
  if (f.ecartes) conditions.push('a.hors_champ = 1');
  else if (!f.favoris) conditions.push(VISIBLE);
  if (f.depuis) {
    conditions.push('a.publie_le >= ?');
    params.push(f.depuis);
  }
  return { conditions, params };
}

/** Nombre d'articles visibles de chaque cible (catalogue), en une seule aller-retour D1. */
export async function compterCibles(db: D1Database, cibles: { id: string; f: FiltresArticles }[]): Promise<Record<string, number>> {
  const requetes: { id: string; stmt: D1PreparedStatement }[] = [];
  for (const { id, f } of cibles) {
    const filtres = await conditionsFiltres(db, f);
    if (!filtres) continue;
    const where = filtres.conditions.length ? `WHERE ${filtres.conditions.join(' AND ')}` : '';
    requetes.push({
      id,
      stmt: db.prepare(`SELECT COUNT(*) AS n FROM articles a ${where}`).bind(...filtres.params),
    });
  }
  const comptes: Record<string, number> = Object.fromEntries(cibles.map((c) => [c.id, 0]));
  if (requetes.length === 0) return comptes;
  const resultats = await db.batch<{ n: number }>(requetes.map((r) => r.stmt));
  resultats.forEach((r, i) => (comptes[requetes[i]!.id] = r.results[0]?.n ?? 0));
  return comptes;
}

export async function listerArticles(db: D1Database, f: FiltresArticles): Promise<PageArticles> {
  const filtres = await conditionsFiltres(db, f);
  if (!filtres) return { articles: [], suivant: null };
  const { conditions, params } = filtres;
  const limite = Math.min(Math.max(f.limite ?? 30, 1), 100);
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
    return {
      articles,
      suivant: results.length > limite && dernier ? `${dernier.publieLe}|${dernier.id}` : null,
    };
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
  return {
    articles: tetes,
    suivant: reste && derniere ? `${derniere.publie_le}|${derniere.id}` : null,
  };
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
         WHERE a.sujet_id IN (${marques}) AND ${VISIBLE} GROUP BY a.sujet_id`,
      )
      .bind(...ids),
    db
      .prepare(
        `SELECT a.sujet_id AS id, a.apport FROM articles a
         WHERE a.sujet_id IN (${marques}) AND a.apport IS NOT NULL AND ${VISIBLE} ORDER BY a.publie_le DESC`,
      )
      .bind(...ids),
  ]);
  const dernierApport = new Map<string, string>();
  for (const l of (apports?.results ?? []) as { id: string; apport: string }[]) if (!dernierApport.has(l.id)) dernierApport.set(l.id, l.apport);
  const parId = new Map(
    (
      (stats?.results ?? []) as {
        id: string;
        titre: string | null;
        nb: number;
        nb_sources: number;
        debut: string;
      }[]
    ).map((l) => [l.id, l]),
  );
  for (const a of tetes) {
    const l = a.sujetId ? parId.get(a.sujetId) : undefined;
    if (!l || !a.sujetId || l.nb < 2) continue; // un article seul n’est pas un sujet à afficher
    a.sujet = {
      id: a.sujetId,
      titre: l.titre,
      nbArticles: l.nb,
      nbSources: l.nb_sources,
      debut: l.debut,
      dernierApport: dernierApport.get(a.sujetId) ?? null,
    };
  }
}

/** Un sujet et tous ses articles, du plus récent au plus ancien. */
export async function lireSujet(
  db: D1Database,
  id: string,
): Promise<{
  sujet: ResumeSujet;
  articles: ArticleVue[];
  lies: SujetLie[];
} | null> {
  const { results } = await db
    .prepare(
      `SELECT ${COLONNES} FROM articles a LEFT JOIN sources s ON s.id = a.source_id
       WHERE a.sujet_id = ? AND ${VISIBLE} ORDER BY a.publie_le DESC, a.id DESC LIMIT 200`,
    )
    .bind(id)
    .all<LigneArticle>();
  if (results.length === 0) return null;
  const articles = results.map(versVue);
  const ligne = await db.prepare('SELECT titre, lies FROM sujets WHERE id = ?').bind(id).first<{ titre: string | null; lies: string | null }>();
  const titre = ligne?.titre;
  return {
    lies: await sujetsLies(db, jsonListe(ligne?.lies)),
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

/** Titre, taille et date des sujets liés encore existants (un sujet absorbé a disparu). */
async function sujetsLies(db: D1Database, ids: string[]): Promise<SujetLie[]> {
  if (ids.length === 0) return [];
  const marques = ids.map(() => '?').join(',');
  const { results } = await db
    .prepare(
      `SELECT su.id, su.titre, COUNT(a.id) AS nb, MAX(a.publie_le) AS fin,
         (SELECT b.titre FROM articles b WHERE b.sujet_id = su.id AND ${VISIBLE_B} ORDER BY b.publie_le DESC LIMIT 1) AS titre_article
       FROM sujets su JOIN articles a ON a.sujet_id = su.id
       WHERE su.id IN (${marques}) AND ${VISIBLE} GROUP BY su.id`,
    )
    .bind(...ids)
    .all<{
      id: string;
      titre: string | null;
      nb: number;
      fin: string;
      titre_article: string;
    }>();
  const parId = new Map(results.map((l) => [l.id, l]));
  return ids
    .map((id) => parId.get(id))
    .filter((l): l is NonNullable<typeof l> => Boolean(l))
    .map((l) => ({
      id: l.id,
      titre: l.titre ?? l.titre_article,
      nbArticles: l.nb,
      fin: l.fin,
    }));
}

/**
 * Vue « du moment » : les affaires en cours, une ligne par sujet, sans pagination.
 * Un sujet en fait partie s'il a bougé ces 7 derniers jours, compte au moins 3 articles de
 * 2 sources, et qu'au moins un de ses articles récents passe les filtres. Classement : les plus
 * actives sur 72 h d'abord.
 */
export async function listerMoment(db: D1Database, f: FiltresArticles, limite = 60): Promise<PageArticles> {
  // Le calcul lit ~35 000 lignes : on le garde en cache (table meta) quelques minutes. La collecte
  // et le regroupement en sujets vident ce cache. Le compte ne compte que pour un dossier.
  const { compte, ...reste } = f;
  const empreinte = JSON.stringify({ ...reste, compte: f.dossier ? compte : undefined, limite });
  const hache = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(empreinte));
  const cle = CLE_MOMENT + [...new Uint8Array(hache)].map((o) => o.toString(16).padStart(2, '0')).join('');
  const enCache = await db.prepare('SELECT valeur FROM meta WHERE cle = ?').bind(cle).first<string>('valeur');
  if (enCache) {
    const { le, page } = JSON.parse(enCache) as { le: number; page: PageArticles };
    if (Date.now() - le < DUREE_CACHE_MOMENT) return page;
  }
  const page = await calculerMoment(db, f, limite);
  await db
    .prepare('INSERT INTO meta (cle, valeur) VALUES (?1, ?2) ON CONFLICT (cle) DO UPDATE SET valeur = ?2')
    .bind(cle, JSON.stringify({ le: Date.now(), page }))
    .run();
  return page;
}

export const CLE_MOMENT = 'moment:';
/** Borne haute des clés du cache (« ; » suit « : ») : la plage reste sur l'index de la clé primaire. */
export const CLE_MOMENT_FIN = 'moment;';
const DUREE_CACHE_MOMENT = 10 * 60_000;

async function calculerMoment(db: D1Database, f: FiltresArticles, limite: number): Promise<PageArticles> {
  const filtres = await conditionsFiltres(db, {
    ...f,
    depuis: ilYa(JOURS_MOMENT * 24),
  });
  if (!filtres) return { articles: [], suivant: null };
  // « + » : l'index par sujet ferait parcourir tous les articles groupés ; la date suffit.
  const where = ['+a.sujet_id IS NOT NULL', ...filtres.conditions].join(' AND ');
  const { results } = await db
    .prepare(
      `WITH candidats AS (SELECT DISTINCT a.sujet_id AS id FROM articles a WHERE ${where}),
       stats AS (
         SELECT a.sujet_id AS id, COUNT(*) AS nb, COUNT(DISTINCT a.source_id) AS nb_sources,
           MIN(a.publie_le) AS debut, MAX(a.publie_le) AS fin, SUM(a.publie_le >= ?) AS recents
         FROM articles a WHERE a.sujet_id IN (SELECT id FROM candidats) AND ${VISIBLE}
         GROUP BY a.sujet_id HAVING nb >= 3 AND nb_sources >= 2
         ORDER BY recents DESC, fin DESC LIMIT ?
       ),
       tetes AS (
         SELECT ${COLONNES}, ROW_NUMBER() OVER (PARTITION BY a.sujet_id ORDER BY a.publie_le DESC, a.id DESC) AS rang
         FROM articles a LEFT JOIN sources s ON s.id = a.source_id
         WHERE a.sujet_id IN (SELECT id FROM stats) AND ${VISIBLE}
       )
       SELECT t.*, st.nb, st.nb_sources, st.debut, st.fin, st.recents, su.titre AS titre_sujet,
         (SELECT b.apport FROM articles b WHERE b.sujet_id = st.id AND b.apport IS NOT NULL AND ${VISIBLE_B} ORDER BY b.publie_le DESC LIMIT 1) AS dernier_apport
       FROM tetes t JOIN stats st ON st.id = t.sujet_id LEFT JOIN sujets su ON su.id = t.sujet_id
       WHERE t.rang = 1 ORDER BY st.recents DESC, st.fin DESC`,
    )
    .bind(...filtres.params, ilYa(HEURES_RECENTS), limite)
    .all<
      LigneArticle & {
        nb: number;
        nb_sources: number;
        debut: string;
        fin: string;
        recents: number;
        titre_sujet: string | null;
        dernier_apport: string | null;
      }
    >();

  const articles = results.map((l) => {
    const a = versVue(l);
    a.sujet = {
      id: l.sujet_id as string,
      titre: l.titre_sujet,
      nbArticles: l.nb,
      nbSources: l.nb_sources,
      debut: l.debut,
      fin: l.fin,
      recents: l.recents,
      dernierApport: l.dernier_apport,
    };
    return a;
  });
  return { articles, suivant: null };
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

/** Favori propre à chaque compte ; `articles.favori` = favori d'au moins un compte (protège de la purge). */
export async function marquerFavori(db: D1Database, compte: string, id: string, favori: boolean): Promise<boolean> {
  if (!(await db.prepare('SELECT 1 AS x FROM articles WHERE id = ?').bind(id).first('x'))) return false;
  await db.batch([
    favori
      ? db.prepare('INSERT OR IGNORE INTO favoris (compte_id, article_id, cree_le) VALUES (?, ?, ?)').bind(compte, id, new Date().toISOString())
      : db.prepare('DELETE FROM favoris WHERE compte_id = ? AND article_id = ?').bind(compte, id),
    db.prepare('UPDATE articles SET favori = EXISTS (SELECT 1 FROM favoris WHERE article_id = ?) WHERE id = ?').bind(id, id),
  ]);
  return true;
}

/** Remplace le drapeau `favori` (« favori de quelqu'un ») par celui du compte connecté. */
export async function avecFavoris<T extends { id: string; favori: boolean }>(db: D1Database, compte: string, articles: T[]): Promise<T[]> {
  if (articles.length === 0) return articles;
  const ids = [...new Set(articles.map((a) => a.id))];
  // D1 refuse plus de 100 variables par requête : une affaire de 270 articles faisait tomber /sujets/:id en 500.
  const paquets: string[][] = [];
  for (let i = 0; i < ids.length; i += 90) paquets.push(ids.slice(i, i + 90));
  const reponses = await db.batch<{ article_id: string }>(
    paquets.map((p) =>
      db.prepare(`SELECT article_id FROM favoris WHERE compte_id = ? AND article_id IN (${p.map(() => '?').join(',')})`).bind(compte, ...p),
    ),
  );
  const siens = new Set(reponses.flatMap((r) => r.results.map((x) => x.article_id)));
  return articles.map((a) => ({ ...a, favori: siens.has(a.id) }));
}
