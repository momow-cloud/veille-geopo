/** Lectures simples : sources avec leur santé, briefings, état général, export. */
import { REGIONS, THEMES } from '@veille/shared';
import { requeteMotsCles } from './articles.ts';
import { jsonListe } from './outils.ts';

export interface SourceVue {
  id: string;
  nom: string;
  url: string;
  site: string | null;
  langue: string;
  type: string;
  payant: boolean;
  actif: boolean;
  derniereTentative: string | null;
  dernierSucces: string | null;
  derniereErreur: string | null;
  derniereErreurLe: string | null;
  echecsConsecutifs: number;
  dernierNb: number;
  articles7j: number;
  /**
   * ok : dernier essai réussi avec des articles ; vide : réussi mais rien de récent ;
   * limite : 1 ou 2 refus « HTTP 429 » d'affilée (Google News freine, ça passe d'habitude au tour suivant) ;
   * panne : dernier essai en échec pour une autre raison, ou 429 depuis 3 collectes ; inconnu : jamais collectée.
   */
  etat: 'ok' | 'vide' | 'limite' | 'panne' | 'inconnu';
}

interface LigneSource {
  id: string;
  nom: string;
  url: string;
  site: string | null;
  langue: string;
  type: string;
  payant: number;
  actif: number;
  derniere_tentative: string | null;
  dernier_succes: string | null;
  derniere_erreur: string | null;
  derniere_erreur_le: string | null;
  echecs_consecutifs: number | null;
  dernier_nb: number | null;
  articles_7j: number;
}

/** Échecs d'affilée au-delà desquels un 429 compte comme une vraie panne. */
const SEUIL_LIMITE = 3;
const estLimite = (echecs: number, erreur: string | null) => echecs > 0 && echecs < SEUIL_LIMITE && (erreur ?? '').startsWith('HTTP 429');
const SQL_LIMITE = `(h.echecs_consecutifs > 0 AND h.echecs_consecutifs < ${SEUIL_LIMITE} AND COALESCE(h.derniere_erreur, '') LIKE 'HTTP 429%')`;

export async function listerSources(db: D1Database): Promise<SourceVue[]> {
  const depuis = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const { results } = await db
    .prepare(
      `SELECT s.*, h.derniere_tentative, h.dernier_succes, h.derniere_erreur, h.derniere_erreur_le,
         h.echecs_consecutifs, h.dernier_nb,
         (SELECT COUNT(*) FROM articles a WHERE a.source_id = s.id AND a.publie_le >= ?) AS articles_7j
       FROM sources s LEFT JOIN sante_sources h ON h.source_id = s.id
       ORDER BY s.actif DESC, COALESCE(h.echecs_consecutifs, 0) DESC, s.nom`,
    )
    .bind(depuis)
    .all<LigneSource>();
  return results.map((l) => {
    const echecs = l.echecs_consecutifs ?? 0;
    const etat: SourceVue['etat'] = !l.derniere_tentative
      ? 'inconnu'
      : estLimite(echecs, l.derniere_erreur)
        ? 'limite'
        : echecs > 0
          ? 'panne'
          : l.articles_7j === 0
            ? 'vide'
            : 'ok';
    return {
      id: l.id,
      nom: l.nom,
      url: l.url,
      site: l.site,
      langue: l.langue,
      type: l.type,
      payant: l.payant === 1,
      actif: l.actif === 1,
      derniereTentative: l.derniere_tentative,
      dernierSucces: l.dernier_succes,
      derniereErreur: l.derniere_erreur,
      derniereErreurLe: l.derniere_erreur_le,
      echecsConsecutifs: echecs,
      dernierNb: l.dernier_nb ?? 0,
      articles7j: l.articles_7j,
      etat,
    };
  });
}

export interface BriefingVue {
  date: string;
  modele: string;
  contenu: string;
  nbArticles: number;
  creeLe: string;
}

/** `publique` : la version des visiteurs, sans la section des dossiers de MOH. */
export async function lireBriefing(db: D1Database, date?: string, publique = false): Promise<BriefingVue | null> {
  const table = publique ? 'briefings_publics' : 'briefings';
  const colonnes = 'date, modele, contenu, nb_articles AS nbArticles, cree_le AS creeLe';
  const requete = date
    ? db.prepare(`SELECT ${colonnes} FROM ${table} WHERE date = ?`).bind(date)
    : db.prepare(`SELECT ${colonnes} FROM ${table} ORDER BY date DESC LIMIT 1`);
  return requete.first<BriefingVue>();
}

export async function datesBriefings(db: D1Database, publique = false): Promise<string[]> {
  const { results } = await db.prepare(`SELECT date FROM ${publique ? 'briefings_publics' : 'briefings'} ORDER BY date DESC LIMIT 60`).all<{ date: string }>();
  return results.map((r) => r.date);
}

export interface EtatGeneral {
  maintenant: string;
  derniereCollecte: string | null;
  sources: { ok: number; vide: number; limite: number; panne: number };
  articles24h: number;
  /** Articles écartés par le tri géopolitique ces dernières 24 h. */
  ecartes24h: number;
  briefingDuJour: string | null;
  regions24h: Record<string, number>;
  themes24h: Record<string, number>;
  dossiers: { id: string; titre: string; nouveaux24h: number }[];
}

/** Vue d'ensemble pour la barre d'état et le panneau latéral du mode terminal. */
export async function etatGeneral(db: D1Database, aujourdhui: string, compte: string): Promise<EtatGeneral> {
  const depuis = new Date(Date.now() - 86_400_000).toISOString();
  // Les noms de colonnes viennent des constantes du code, jamais de l'utilisateur.
  const somme = (colonne: string, valeurs: readonly string[]) =>
    valeurs.map((v) => `SUM(${colonne} LIKE '%,${v},%' AND COALESCE(hors_champ, 0) = 0) AS "${v}"`).join(', ');
  const [sante, compteurs, briefing, dossiers] = await db.batch([
    db.prepare(
      `SELECT MAX(h.derniere_tentative) AS derniere,
         SUM(CASE WHEN h.echecs_consecutifs > 0 AND NOT ${SQL_LIMITE} THEN 1 ELSE 0 END) AS panne,
         SUM(CASE WHEN ${SQL_LIMITE} THEN 1 ELSE 0 END) AS limite,
         COUNT(h.source_id) AS total
       FROM sources s JOIN sante_sources h ON h.source_id = s.id WHERE s.actif = 1`,
    ),
    db
      .prepare(
        `SELECT SUM(COALESCE(hors_champ, 0) = 0) AS total, SUM(hors_champ = 1) AS ecartes, ${somme('regions', REGIONS)}, ${somme('themes', THEMES)}
         FROM articles WHERE publie_le >= ?`,
      )
      .bind(depuis),
    db.prepare('SELECT date FROM briefings WHERE date = ?').bind(aujourdhui),
    db.prepare('SELECT id, titre, mots_cles FROM dossiers WHERE actif = 1 AND compte_id = ? ORDER BY titre').bind(compte),
  ]);

  const s = (sante?.results[0] ?? {}) as {
    derniere?: string | null;
    panne?: number | null;
    limite?: number | null;
    total?: number;
  };
  const c = (compteurs?.results[0] ?? {}) as Record<string, number | null>;
  const listeDossiers = (dossiers?.results ?? []) as {
    id: string;
    titre: string;
    mots_cles: string;
  }[];

  // Sources actives sans article récent : « silencieuses ».
  const vides = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM sources s JOIN sante_sources h ON h.source_id = s.id
       WHERE s.actif = 1 AND h.echecs_consecutifs = 0
         AND NOT EXISTS (SELECT 1 FROM articles a WHERE a.source_id = s.id AND a.publie_le >= ?)`,
    )
    .bind(new Date(Date.now() - 7 * 86_400_000).toISOString())
    .first<number>('n');

  const requetes = listeDossiers.map((d) => ({
    d,
    q: requeteMotsCles(jsonListe(d.mots_cles)),
  }));
  const comptes = requetes.some((r) => r.q)
    ? await db.batch(
        requetes
          .filter((r) => r.q)
          .map((r) =>
            db
              .prepare(
                `SELECT COUNT(*) AS n FROM articles a WHERE a.publie_le >= ? AND COALESCE(a.hors_champ, 0) = 0
                 AND a.rowid IN (SELECT rowid FROM articles_fts WHERE articles_fts MATCH ?)`,
              )
              .bind(depuis, r.q),
          ),
      )
    : [];
  const parDossier = new Map(requetes.filter((r) => r.q).map((r, i) => [r.d.id, Number((comptes[i]?.results[0] as { n?: number })?.n ?? 0)]));

  const panne = Number(s.panne ?? 0);
  const limite = Number(s.limite ?? 0);
  return {
    maintenant: new Date().toISOString(),
    derniereCollecte: s.derniere ?? null,
    sources: {
      ok: Number(s.total ?? 0) - panne - limite - Number(vides ?? 0),
      vide: Number(vides ?? 0),
      limite,
      panne,
    },
    articles24h: Number(c.total ?? 0),
    ecartes24h: Number(c.ecartes ?? 0),
    briefingDuJour: ((briefing?.results[0] as { date?: string }) ?? {}).date ?? null,
    regions24h: Object.fromEntries(REGIONS.map((r) => [r, Number(c[r] ?? 0)])),
    themes24h: Object.fromEntries(THEMES.map((t) => [t, Number(c[t] ?? 0)])),
    dossiers: listeDossiers.map((d) => ({
      id: d.id,
      titre: d.titre,
      nouveaux24h: parDossier.get(d.id) ?? 0,
    })),
  };
}

/** Sauvegarde complète de ce que l'utilisateur a écrit (pas des articles). */
export async function exporter(db: D1Database, compte: string, avecAvis: boolean) {
  const [dossiers, notes, pieces, ia, favoris, avis] = await db.batch([
    db.prepare('SELECT * FROM dossiers WHERE compte_id = ?').bind(compte),
    db.prepare('SELECT * FROM notes WHERE compte_id = ?').bind(compte),
    db.prepare('SELECT * FROM pieces WHERE compte_id = ?').bind(compte),
    db.prepare('SELECT * FROM pieces_ia WHERE piece_id IN (SELECT id FROM pieces WHERE compte_id = ?)').bind(compte),
    db
      .prepare('SELECT a.id, a.url, a.titre, a.source_id, a.publie_le FROM articles a JOIN favoris f ON f.article_id = a.id WHERE f.compte_id = ?')
      .bind(compte),
    db.prepare(avecAvis ? 'SELECT * FROM avis ORDER BY maj_le DESC' : 'SELECT * FROM avis WHERE 0'),
  ]);
  return {
    exporteLe: new Date().toISOString(),
    dossiers: dossiers?.results ?? [],
    notes: notes?.results ?? [],
    pieces: pieces?.results ?? [],
    piecesIa: ia?.results ?? [],
    favoris: favoris?.results ?? [],
    avisIa: avis?.results ?? [],
  };
}
