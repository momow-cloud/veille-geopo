/** Traductions en français mises en cache (titre et extrait seulement). */
import type { ArticleATraduire, Traduction } from '@veille/shared';

export interface EtatTraduction {
  /** Déjà traduits (cache), ou en français d'origine (null). */
  connues: Record<string, Traduction | null>;
  /** À envoyer à Gemini. */
  aFaire: ArticleATraduire[];
}

export async function preparerTraductions(db: D1Database, ids: string[]): Promise<EtatTraduction> {
  const etat: EtatTraduction = { connues: {}, aFaire: [] };
  if (ids.length === 0) return etat;
  const { results } = await db
    .prepare(
      `SELECT a.id, a.titre, a.resume, a.langue, t.titre AS titre_fr, t.resume AS resume_fr
       FROM articles a LEFT JOIN traductions t ON t.article_id = a.id
       WHERE a.id IN (${ids.map(() => '?').join(',')})`,
    )
    .bind(...ids)
    .all<{ id: string; titre: string; resume: string; langue: string; titre_fr: string | null; resume_fr: string | null }>();
  for (const l of results) {
    if (l.titre_fr !== null) etat.connues[l.id] = { titre: l.titre_fr, resume: l.resume_fr ?? '' };
    else if (l.langue === 'fr') etat.connues[l.id] = null;
    else etat.aFaire.push({ id: l.id, titre: l.titre, resume: l.resume });
  }
  return etat;
}

export async function enregistrerTraductions(db: D1Database, traductions: Map<string, Traduction>, modele: string): Promise<void> {
  if (traductions.size === 0) return;
  const le = new Date().toISOString();
  await db.batch(
    [...traductions].map(([id, t]) =>
      db
        .prepare('INSERT OR REPLACE INTO traductions (article_id, titre, resume, modele, cree_le) VALUES (?, ?, ?, ?, ?)')
        .bind(id, t.titre, t.resume, modele, le),
    ),
  );
}
