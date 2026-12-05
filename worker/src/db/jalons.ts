/** Chronologie des grands dossiers (jalons) et précédents des sujets (cache). */
import type { ChronologieContexte, JalonContexte, JalonEntrant, JalonsEntrant } from '@veille/shared';
import type { Cible } from '@veille/shared/catalogue';
import { maintenantIso, nouvelId } from './outils.ts';

export type OrigineJalon = 'veille' | 'modele' | 'moh' | 'presse';

export interface Jalon {
  id: string;
  front: string;
  date: string;
  texte: string;
  portee: string;
  origine: OrigineJalon;
  aVerifier: boolean;
  /** Grand moment du dossier, montré en tête de sa page. */
  majeur: boolean;
  sujetId: string | null;
  /** Article qui établit le jalon (rattrapage par la presse). */
  lien: string | null;
  /** Le sujet existe encore (les articles sont purgés au bout d'un an). */
  sujetDisponible: boolean;
  creeLe: string;
  majLe: string;
}

interface LigneJalon {
  id: string;
  front: string;
  date: string;
  texte: string;
  portee: string;
  origine: OrigineJalon;
  a_verifier: number;
  majeur: number;
  sujet_id: string | null;
  lien: string | null;
  sujet_dispo: number | null;
  cree_le: string;
  maj_le: string;
}

const versJalon = (l: LigneJalon): Jalon => ({
  id: l.id,
  front: l.front,
  date: l.date,
  texte: l.texte,
  portee: l.portee,
  origine: l.origine,
  aVerifier: l.a_verifier === 1,
  majeur: l.majeur === 1,
  sujetId: l.sujet_id,
  lien: l.lien ?? null,
  sujetDisponible: Boolean(l.sujet_dispo),
  creeLe: l.cree_le,
  majLe: l.maj_le,
});

const SELECT = `SELECT j.*, (SELECT 1 FROM articles a WHERE a.sujet_id = j.sujet_id LIMIT 1) AS sujet_dispo FROM jalons j`;
/** Du plus récent au plus ancien ; « 2022 » se range après « 2022-12-31 » (date moins précise). */
const ORDRE = 'ORDER BY j.date DESC, j.cree_le DESC';

export async function listerJalons(db: D1Database, front: string): Promise<Jalon[]> {
  const { results } = await db.prepare(`${SELECT} WHERE j.front = ? ${ORDRE}`).bind(front).all<LigneJalon>();
  return results.map(versJalon);
}

export async function lireJalon(db: D1Database, id: string): Promise<Jalon | null> {
  const l = await db.prepare(`${SELECT} WHERE j.id = ?`).bind(id).first<LigneJalon>();
  return l ? versJalon(l) : null;
}

export async function creerJalon(db: D1Database, front: string, d: JalonEntrant, origine: OrigineJalon = 'moh'): Promise<Jalon> {
  const id = nouvelId();
  const maintenant = maintenantIso();
  await db
    .prepare('INSERT INTO jalons (id, front, date, texte, portee, origine, a_verifier, majeur, sujet_id, cree_le, maj_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)')
    .bind(id, front, d.date, d.texte, d.portee, origine, d.aVerifier ? 1 : 0, d.majeur ? 1 : 0, maintenant, maintenant)
    .run();
  return (await lireJalon(db, id)) as Jalon;
}

export async function modifierJalon(db: D1Database, id: string, d: JalonEntrant): Promise<Jalon | null> {
  const r = await db
    .prepare('UPDATE jalons SET date = ?, texte = ?, portee = ?, a_verifier = ?, majeur = ?, maj_le = ? WHERE id = ?')
    .bind(d.date, d.texte, d.portee, d.aVerifier ? 1 : 0, d.majeur ? 1 : 0, maintenantIso(), id)
    .run();
  return r.meta.changes ? lireJalon(db, id) : null;
}

export async function supprimerJalon(db: D1Database, id: string): Promise<boolean> {
  const r = await db.prepare('DELETE FROM jalons WHERE id = ?').bind(id).run();
  return r.meta.changes > 0;
}

/** Propositions de mémoire du modèle : « à vérifier » jusqu'à validation. */
export async function ajouterPropositions(db: D1Database, front: string, propositions: { date: string; texte: string; portee: string; majeur?: boolean }[]): Promise<number> {
  if (propositions.length === 0) return 0;
  const maintenant = maintenantIso();
  await db.batch(
    propositions.map((p) =>
      db
        .prepare("INSERT INTO jalons (id, front, date, texte, portee, origine, a_verifier, majeur, sujet_id, cree_le, maj_le) VALUES (?, ?, ?, ?, ?, 'modele', 1, ?, NULL, ?, ?)")
        .bind(nouvelId(), front, p.date, p.texte, p.portee, p.majeur ? 1 : 0, maintenant, maintenant),
    ),
  );
  return propositions.length;
}

/** Nombre de jalons par grand dossier (accueil). */
export async function compterJalons(db: D1Database): Promise<Record<string, number>> {
  const { results } = await db.prepare('SELECT front, COUNT(*) AS n FROM jalons GROUP BY front').all<{ front: string; n: number }>();
  return Object.fromEntries(results.map((l) => [l.front, l.n]));
}

/** Les jalons comme repères pour un prompt : les plus récents, remis dans l'ordre chronologique. */
export async function chronologies(db: D1Database, fronts: Cible[], max = 30): Promise<ChronologieContexte[]> {
  if (fronts.length === 0) return [];
  const resultats = await db.batch(
    fronts.map((f) => db.prepare('SELECT date, texte, a_verifier, majeur FROM jalons WHERE front = ? ORDER BY date DESC, cree_le DESC LIMIT ?').bind(f.id, max)),
  );
  return fronts.map((f, i) => ({
    libelle: f.libelle,
    depuis: f.depuis,
    jalons: ((resultats[i]?.results ?? []) as { date: string; texte: string; a_verifier: number; majeur: number }[])
      .reverse()
      .map((l): JalonContexte => ({ date: l.date, texte: l.texte, aVerifier: l.a_verifier === 1, majeur: l.majeur === 1 })),
  }));
}

// ── Collecteur ────────────────────────────────────────────────────────

const CLE_PASSAGE = 'jalons_passage';

const CLE_HISTOIRE = 'jalons_histoire:';
const CLE_RATTRAPAGE = 'jalons_rattrapage:';

/**
 * Contexte du passage quotidien. `sansHistoire` : grands dossiers dont l'historique (jalons
 * antérieurs proposés de mémoire) n'a encore jamais été rempli, ni par le collecteur ni à la main.
 */
export async function contexteJalons(db: D1Database, fronts: string[] = []) {
  const [passage, recents, deja, histoires, rattrapages] = await db.batch([
    db.prepare('SELECT valeur FROM meta WHERE cle = ?').bind(CLE_PASSAGE),
    // Les 8 derniers jalons de chaque grand dossier.
    db.prepare(
      `SELECT front, date, texte, a_verifier FROM (
         SELECT front, date, texte, a_verifier, ROW_NUMBER() OVER (PARTITION BY front ORDER BY date DESC, cree_le DESC) AS rang FROM jalons
       ) WHERE rang <= 8 ORDER BY front, date`,
    ),
    db.prepare('SELECT DISTINCT front, sujet_id FROM jalons WHERE sujet_id IS NOT NULL'),
    db.prepare(
      `SELECT DISTINCT front FROM jalons WHERE origine = 'modele'
       UNION SELECT substr(cle, ${CLE_HISTOIRE.length + 1}) FROM meta WHERE cle LIKE '${CLE_HISTOIRE}%'`,
    ),
    db.prepare(`SELECT substr(cle, ${CLE_RATTRAPAGE.length + 1}) AS front FROM meta WHERE cle LIKE '${CLE_RATTRAPAGE}%'`),
  ]);
  const rattrapes = new Set(((rattrapages?.results ?? []) as { front: string }[]).map((l) => l.front));
  const remplis = new Set(((histoires?.results ?? []) as { front: string }[]).map((l) => l.front));
  const parFront: Record<string, JalonContexte[]> = {};
  for (const l of (recents?.results ?? []) as { front: string; date: string; texte: string; a_verifier: number }[]) {
    (parFront[l.front] ??= []).push({ date: l.date, texte: l.texte, aVerifier: l.a_verifier === 1 });
  }
  return {
    dernierPassage: ((passage?.results ?? [])[0] as { valeur: string } | undefined)?.valeur ?? null,
    recents: parFront,
    dejaJalonnes: ((deja?.results ?? []) as { front: string; sujet_id: string }[]).map((l) => `${l.front}:${l.sujet_id}`),
    sansHistoire: fronts.filter((f) => !remplis.has(f)),
    sansRattrapage: fronts.filter((f) => !rattrapes.has(f)),
  };
}

/** Jalons d'une période passée tirés des titres de presse : « presse », à vérifier, noté pour ne pas le refaire. */
export async function enregistrerRattrapage(db: D1Database, front: string, propositions: { date: string; texte: string; portee: string; majeur: boolean; lien: string | null }[]) {
  const maintenant = maintenantIso();
  await db.batch([
    ...propositions.map((p) =>
      db
        .prepare("INSERT INTO jalons (id, front, date, texte, portee, origine, a_verifier, majeur, sujet_id, lien, cree_le, maj_le) VALUES (?, ?, ?, ?, ?, 'presse', 1, ?, NULL, ?, ?, ?)")
        .bind(nouvelId(), front, p.date, p.texte, p.portee, p.majeur ? 1 : 0, p.lien, maintenant, maintenant),
    ),
    db.prepare('INSERT INTO meta (cle, valeur) VALUES (?1, ?2) ON CONFLICT (cle) DO UPDATE SET valeur = ?2').bind(CLE_RATTRAPAGE + front, maintenant),
  ]);
  return { ajoutes: propositions.length };
}

/** Historique d'un grand dossier rempli par le collecteur : « à vérifier », et noté pour ne pas le refaire. */
export async function enregistrerHistoire(db: D1Database, front: string, propositions: { date: string; texte: string; portee: string; majeur?: boolean }[]) {
  const ajoutes = await ajouterPropositions(db, front, propositions);
  await db.prepare('INSERT INTO meta (cle, valeur) VALUES (?1, ?2) ON CONFLICT (cle) DO UPDATE SET valeur = ?2').bind(CLE_HISTOIRE + front, maintenantIso()).run();
  return { ajoutes };
}

export async function enregistrerJalons(db: D1Database, d: JalonsEntrant, frontsConnus: Set<string>): Promise<{ inseres: number }> {
  const maintenant = maintenantIso();
  const jalons = d.jalons.filter((j) => frontsConnus.has(j.front));
  await db.batch([
    ...jalons.map((j) =>
      db
        .prepare("INSERT INTO jalons (id, front, date, texte, portee, origine, a_verifier, sujet_id, cree_le, maj_le) VALUES (?, ?, ?, ?, ?, 'veille', 0, ?, ?, ?)")
        .bind(nouvelId(), j.front, j.date, j.texte, j.portee, j.sujetId, maintenant, maintenant),
    ),
    db.prepare('INSERT INTO meta (cle, valeur) VALUES (?1, ?2) ON CONFLICT (cle) DO UPDATE SET valeur = ?2').bind(CLE_PASSAGE, d.passage),
  ]);
  return { inseres: jalons.length };
}

// ── Précédents (cache) ────────────────────────────────────────────────

export interface Precedents {
  contenu: string;
  modele: string;
  creeLe: string;
}

export async function lirePrecedents(db: D1Database, sujetId: string): Promise<Precedents | null> {
  return db.prepare('SELECT contenu, modele, cree_le AS creeLe FROM precedents WHERE sujet_id = ?').bind(sujetId).first<Precedents>();
}

export async function enregistrerPrecedents(db: D1Database, sujetId: string, contenu: string, modele: string): Promise<Precedents> {
  const creeLe = maintenantIso();
  await db
    .prepare('INSERT INTO precedents (sujet_id, contenu, modele, cree_le) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (sujet_id) DO UPDATE SET contenu = ?2, modele = ?3, cree_le = ?4')
    .bind(sujetId, contenu, modele, creeLe)
    .run();
  return { contenu, modele, creeLe };
}

// ── « L'essentiel » d'un grand dossier (cache) ─────────────────────────

export interface Essentiel {
  contenu: string;
  modele: string;
  nbArticles: number;
  creeLe: string;
}

/** Fiches écrites par Gemini et mises en cache, une par grand dossier. */
type TableFiche = 'essentiels' | 'fonds';

async function lireFiche(db: D1Database, table: TableFiche, front: string): Promise<Essentiel | null> {
  const l = await db
    .prepare(`SELECT contenu, modele, nb_articles, cree_le FROM ${table} WHERE front = ?`)
    .bind(front)
    .first<{ contenu: string; modele: string; nb_articles: number; cree_le: string }>();
  return l ? { contenu: l.contenu, modele: l.modele, nbArticles: l.nb_articles, creeLe: l.cree_le } : null;
}

async function enregistrerFiche(db: D1Database, table: TableFiche, front: string, contenu: string, modele: string, nbArticles: number): Promise<Essentiel> {
  const creeLe = maintenantIso();
  await db
    .prepare(
      `INSERT INTO ${table} (front, contenu, modele, nb_articles, cree_le) VALUES (?1, ?2, ?3, ?4, ?5)
       ON CONFLICT (front) DO UPDATE SET contenu = ?2, modele = ?3, nb_articles = ?4, cree_le = ?5`,
    )
    .bind(front, contenu, modele, nbArticles, creeLe)
    .run();
  return { contenu, modele, nbArticles, creeLe };
}

export const lireEssentiel = (db: D1Database, front: string) => lireFiche(db, 'essentiels', front);
export const enregistrerEssentiel = (db: D1Database, front: string, contenu: string, modele: string, nbArticles: number) =>
  enregistrerFiche(db, 'essentiels', front, contenu, modele, nbArticles);

// « Le fond » : acteurs, enjeux, N.B. historiques (même forme, refait plus rarement).
export const lireFond = (db: D1Database, front: string) => lireFiche(db, 'fonds', front);
export const enregistrerFond = (db: D1Database, front: string, contenu: string, modele: string, nbArticles: number) =>
  enregistrerFiche(db, 'fonds', front, contenu, modele, nbArticles);

/**
 * Grands dossiers dont « Le fond » est à écrire d'office : d'abord ceux qui n'en ont pas (dans l'ordre
 * donné), puis ceux dont le fond a plus de `jours(front)` jours, du plus ancien au plus récent.
 */
export async function fondsAFaire(db: D1Database, fronts: string[], jours: (front: string) => number): Promise<string[]> {
  const { results } = await db.prepare('SELECT front, cree_le FROM fonds').all<{ front: string; cree_le: string }>();
  const dates = new Map(results.map((l) => [l.front, l.cree_le]));
  const limite = (f: string) => new Date(Date.now() - jours(f) * 86_400_000).toISOString();
  const vieux = fronts.filter((f) => dates.has(f) && dates.get(f)! < limite(f)).sort((a, b) => dates.get(a)!.localeCompare(dates.get(b)!));
  return [...fronts.filter((f) => !dates.has(f)), ...vieux];
}
