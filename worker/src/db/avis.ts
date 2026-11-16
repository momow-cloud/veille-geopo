/** Avis utile / inutile sur les sorties de l'IA. */
import type { AvisEntrant } from '@veille/shared';
import { jsonListe, maintenantIso } from './outils.ts';

export interface AvisVue {
  cle: string;
  type: string;
  detail: string;
  verdict: 1 | -1;
  motifs: string[];
  commentaire: string;
  modele: string;
  majLe: string;
}

interface Ligne {
  cle: string;
  type: string;
  detail: string;
  verdict: number;
  motifs: string;
  commentaire: string;
  modele: string;
  maj_le: string;
}

const versAvis = (l: Ligne): AvisVue => ({
  cle: l.cle,
  type: l.type,
  detail: l.detail,
  verdict: l.verdict > 0 ? 1 : -1,
  motifs: jsonListe(l.motifs),
  commentaire: l.commentaire,
  modele: l.modele,
  majLe: l.maj_le,
});

const COLONNES = 'cle, type, detail, verdict, motifs, commentaire, modele, maj_le';

export async function lireAvis(db: D1Database, cles: string[]): Promise<Record<string, AvisVue>> {
  if (cles.length === 0) return {};
  const { results } = await db
    .prepare(`SELECT ${COLONNES} FROM avis WHERE cle IN (${cles.map(() => '?').join(',')})`)
    .bind(...cles)
    .all<Ligne>();
  return Object.fromEntries(results.map((l) => [l.cle, versAvis(l)]));
}

export async function enregistrerAvis(db: D1Database, a: AvisEntrant): Promise<AvisVue> {
  const maintenant = maintenantIso();
  // Les motifs suivent le verdict : on ne garde que ceux du bon côté (le client peut basculer).
  await db
    .prepare(
      `INSERT INTO avis (cle, type, detail, verdict, motifs, commentaire, modele, contenu, cree_le, maj_le)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9)
       ON CONFLICT (cle) DO UPDATE SET verdict = ?4, motifs = ?5, commentaire = ?6,
         contenu = CASE WHEN ?8 = '' THEN contenu ELSE ?8 END, maj_le = ?9`,
    )
    .bind(a.cle, a.type, a.detail, a.verdict, JSON.stringify([...new Set(a.motifs)]), a.commentaire.trim(), a.modele, a.contenu, maintenant)
    .run();
  return (await lireAvis(db, [a.cle]))[a.cle] as AvisVue;
}

export async function supprimerAvis(db: D1Database, cle: string): Promise<boolean> {
  const r = await db.prepare('DELETE FROM avis WHERE cle = ?').bind(cle).run();
  return r.meta.changes > 0;
}

export interface BilanType {
  type: string;
  utiles: number;
  inutiles: number;
  /** Motifs les plus cités, du plus fréquent au moins fréquent. */
  motifs: { motif: string; n: number }[];
}

/** Bilan par type de sortie, et les derniers avis négatifs (ce qu'il faut corriger). */
export async function bilanAvis(db: D1Database): Promise<{ types: BilanType[]; derniersInutiles: AvisVue[] }> {
  const [tous, inutiles] = await db.batch<Ligne>([
    db.prepare(`SELECT ${COLONNES} FROM avis`),
    db.prepare(`SELECT ${COLONNES} FROM avis WHERE verdict < 0 ORDER BY maj_le DESC LIMIT 12`),
  ]);
  const parType = new Map<string, { utiles: number; inutiles: number; motifs: Map<string, number> }>();
  for (const l of tous?.results ?? []) {
    const t = parType.get(l.type) ?? { utiles: 0, inutiles: 0, motifs: new Map() };
    if (l.verdict > 0) t.utiles++;
    else t.inutiles++;
    for (const m of jsonListe(l.motifs)) t.motifs.set(m, (t.motifs.get(m) ?? 0) + 1);
    parType.set(l.type, t);
  }
  return {
    types: [...parType.entries()].map(([type, t]) => ({
      type,
      utiles: t.utiles,
      inutiles: t.inutiles,
      motifs: [...t.motifs.entries()].map(([motif, n]) => ({ motif, n })).sort((a, b) => b.n - a.n),
    })),
    derniersInutiles: (inutiles?.results ?? []).map(versAvis),
  };
}
