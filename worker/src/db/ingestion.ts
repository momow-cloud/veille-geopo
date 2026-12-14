/** Écritures du collecteur : sources, santé, articles, briefing. Et lecture du contexte du briefing. */
import { dateParis, type BriefingEntrant, type Ingestion, type SujetsEntrant } from '@veille/shared';
import { depuisListe, jsonListe, maintenantIso } from './outils.ts';
import { lireNotesRisque } from './risques.ts';
import { CLE_MOMENT, CLE_MOMENT_FIN } from './articles.ts';

export async function ingerer(db: D1Database, donnees: Ingestion, retentionJours: number): Promise<{ inseres: number }> {
  const maintenant = maintenantIso();
  const instructions: D1PreparedStatement[] = [];

  for (const s of donnees.sources) {
    instructions.push(
      db
        .prepare(
          `INSERT INTO sources (id, nom, url, site, langue, type, payant, actif, maj_le)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (id) DO UPDATE SET nom = excluded.nom, url = excluded.url, site = excluded.site,
             langue = excluded.langue, type = excluded.type, payant = excluded.payant,
             actif = excluded.actif, maj_le = excluded.maj_le`,
        )
        .bind(s.id, s.nom, s.url, s.site ?? null, s.langue, s.type, s.payant ? 1 : 0, s.actif ? 1 : 0, maintenant),
    );
  }
  if (donnees.sources.length) {
    // Une source retirée de sources.yaml est désactivée (ses articles restent).
    const ids = donnees.sources.map((s) => s.id);
    instructions.push(db.prepare(`UPDATE sources SET actif = 0, maj_le = ? WHERE id NOT IN (${ids.map(() => '?').join(',')})`).bind(maintenant, ...ids));
  }

  for (const s of donnees.sante) {
    instructions.push(
      s.ok
        ? db
            .prepare(
              `INSERT INTO sante_sources (source_id, derniere_tentative, dernier_succes, echecs_consecutifs, dernier_nb, derniere_duree_ms)
               VALUES (?1, ?2, ?2, 0, ?3, ?4)
               ON CONFLICT (source_id) DO UPDATE SET derniere_tentative = ?2, dernier_succes = ?2,
                 echecs_consecutifs = 0, dernier_nb = ?3, derniere_duree_ms = ?4`,
            )
            .bind(s.sourceId, s.le, s.nbArticles, s.dureeMs)
        : db
            .prepare(
              `INSERT INTO sante_sources (source_id, derniere_tentative, derniere_erreur, derniere_erreur_le, echecs_consecutifs, dernier_nb, derniere_duree_ms)
               VALUES (?1, ?2, ?3, ?2, 1, 0, ?4)
               ON CONFLICT (source_id) DO UPDATE SET derniere_tentative = ?2, derniere_erreur = ?3,
                 derniere_erreur_le = ?2, echecs_consecutifs = echecs_consecutifs + 1, derniere_duree_ms = ?4`,
            )
            .bind(s.sourceId, s.le, s.erreur ?? 'erreur inconnue', s.dureeMs),
    );
  }

  const debutArticles = instructions.length;
  for (const a of donnees.articles) {
    instructions.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO articles (id, source_id, url, titre, resume, publie_le, collecte_le, langue, regions, themes, payant)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
        )
        .bind(a.id, a.sourceId, a.url, a.titre, a.resume, a.publieLe, maintenant, a.langue, depuisListe(a.regions), depuisListe(a.themes), a.payant ? 1 : 0),
    );
  }

  let indicePurge = -1;
  if (donnees.sources.length) {
    // Purge des vieux articles, sauf favoris et articles cités dans une note ou une pièce.
    const limite = new Date(Date.now() - retentionJours * 86_400_000).toISOString();
    indicePurge = instructions.length;
    instructions.push(
      db
        .prepare(
          `DELETE FROM articles WHERE publie_le < ? AND favori = 0
             AND id NOT IN (SELECT value FROM notes, json_each(notes.article_ids))
             AND id NOT IN (SELECT value FROM pieces, json_each(pieces.article_ids))`,
        )
        .bind(limite),
    );
    // Vues « du moment » en cache périmées : la collecte vient de changer le fil.
    instructions.push(db.prepare(`DELETE FROM meta WHERE cle >= '${CLE_MOMENT}' AND cle < '${CLE_MOMENT_FIN}'`));
  }

  if (instructions.length === 0) return { inseres: 0 };
  const resultats = await db.batch(instructions);
  // Sujets orphelins : quand la purge a retiré des articles, sinon une fois par jour (parcourir
  // tous les sujets à chaque collecte coûtait ~15 000 lignes lues).
  if (indicePurge >= 0 && ((resultats[indicePurge]?.meta.changes ?? 0) > 0 || new Date().getUTCHours() === 3)) {
    await db.prepare('DELETE FROM sujets WHERE NOT EXISTS (SELECT 1 FROM articles a WHERE a.sujet_id = sujets.id)').run();
  }
  const inseres = resultats
    .slice(debutArticles, debutArticles + donnees.articles.length)
    // meta.changes compte aussi les lignes écrites par les déclencheurs FTS : on compte les RETURNING.
    .reduce((total, r) => total + (r.results?.length ?? 0), 0);
  return { inseres };
}

export async function enregistrerBriefing(db: D1Database, b: BriefingEntrant): Promise<void> {
  await db
    .prepare(
      `INSERT INTO ${b.public ? 'briefings_publics' : 'briefings'} (date, modele, contenu, nb_articles, cree_le) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (date) DO UPDATE SET modele = excluded.modele, contenu = excluded.contenu,
         nb_articles = excluded.nb_articles, cree_le = excluded.cree_le`,
    )
    .bind(b.date, b.modele, b.contenu, b.nbArticles, maintenantIso())
    .run();
}

/** Ce dont le script de briefing a besoin : articles récents, dossiers actifs, briefing précédent, date du dernier. */
export async function contexteBriefing(db: D1Database, heures: number) {
  const depuis = new Date(Date.now() - heures * 3_600_000).toISOString();
  // Un article collecté récemment mais publié il y a longtemps (flux réordonné) est écarté.
  const publieDepuis = new Date(Date.now() - (heures + 24) * 3_600_000).toISOString();
  const [articles, dossiers, precedent, dernier, risques, precedentPublic, dernierPublic] = await db.batch([
    db
      .prepare(
        `SELECT a.id, s.nom AS source, a.url, a.titre, a.resume, a.publie_le AS publieLe, a.sujet_id AS sujetId
         FROM articles a LEFT JOIN sources s ON s.id = a.source_id
         WHERE a.collecte_le >= ? AND a.publie_le >= ? AND COALESCE(a.hors_champ, 0) = 0
         ORDER BY a.publie_le DESC LIMIT 1500`,
      )
      .bind(depuis, publieDepuis),
    // Le briefing commun part des dossiers de MOH ; les visiteurs ont leur version, sans dossiers.
    db.prepare("SELECT id, titre, etat, mots_cles, these, indicateurs FROM dossiers WHERE actif = 1 AND compte_id = 'admin' ORDER BY titre"),
    db.prepare('SELECT contenu FROM briefings WHERE date < ? ORDER BY date DESC LIMIT 1').bind(dateParis()),
    db.prepare('SELECT date FROM briefings ORDER BY date DESC LIMIT 1'),
    db.prepare('SELECT nom, organisme, date_fiche, notes, tendance, points FROM risques_pays ORDER BY nom COLLATE NOCASE'),
    db.prepare('SELECT contenu FROM briefings_publics WHERE date < ? ORDER BY date DESC LIMIT 1').bind(dateParis()),
    db.prepare('SELECT date FROM briefings_publics ORDER BY date DESC LIMIT 1'),
  ]);
  return {
    articles: (articles?.results ?? []) as {
      id: string;
      source: string;
      url: string;
      titre: string;
      resume: string;
      publieLe: string;
      sujetId: string | null;
    }[],
    dossiers: (
      (dossiers?.results ?? []) as {
        id: string;
        titre: string;
        etat: string;
        mots_cles: string;
        these: string;
        indicateurs: string;
      }[]
    ).map((d) => ({
      id: d.id,
      titre: d.titre,
      etat: d.etat,
      motsCles: jsonListe(d.mots_cles),
      these: d.these,
      indicateurs: jsonListe(d.indicateurs),
    })),
    briefingPrecedent: ((precedent?.results ?? [])[0] as { contenu?: string } | undefined)?.contenu ?? null,
    /** Pour que le collecteur ne refasse pas le briefing du jour (rattrapage d'un cron sauté). */
    dernierBriefing: ((dernier?.results ?? [])[0] as { date?: string } | undefined)?.date ?? null,
    /** Même chose pour la version des visiteurs. */
    briefingPrecedentPublic: ((precedentPublic?.results ?? [])[0] as { contenu?: string } | undefined)?.contenu ?? null,
    dernierBriefingPublic: ((dernierPublic?.results ?? [])[0] as { date?: string } | undefined)?.date ?? null,
    /** Fiches de risque pays déposées par MOH (sans les points longs : le briefing n'en a pas besoin). */
    risques: (
      (risques?.results ?? []) as {
        nom: string;
        organisme: string;
        date_fiche: string;
        notes: string;
        tendance: string;
        points: string;
      }[]
    ).map((r) => ({
      nom: r.nom,
      organisme: r.organisme,
      dateFiche: r.date_fiche,
      notes: lireNotesRisque(r.notes),
      tendance: r.tendance,
      points: jsonListe(r.points),
    })),
  };
}

/** Articles récents avec leur sujet, pour le regroupement fait par le collecteur. */
export async function contexteSujets(db: D1Database, heures: number) {
  const depuis = new Date(Date.now() - heures * 3_600_000).toISOString();
  const [articles] = await db.batch([
    db
      .prepare(
        `SELECT a.id, a.source_id AS sourceId, COALESCE(s.nom, a.source_id) AS source, COALESCE(s.type, 'media') AS sourceType,
           a.titre, a.resume, a.publie_le AS publieLe, a.sujet_id AS sujetId, a.apport, a.apport_le AS apportLe,
           a.hors_champ AS horsChamp
         FROM articles a LEFT JOIN sources s ON s.id = a.source_id
         WHERE a.publie_le >= ? ORDER BY a.publie_le`,
      )
      .bind(depuis),
  ]);
  // Les titres des sujets se cherchent par leurs identifiants : la sous-requête sur articles
  // parcourait tout l'index des sujets (~15 000 lignes lues par appel).
  const ids = [...new Set((articles?.results ?? []).map((a) => (a as { sujetId: string | null }).sujetId).filter(Boolean))];
  const sujets = ids.length
    ? await db.prepare('SELECT id, titre FROM sujets WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(ids)).all()
    : { results: [] };
  return {
    articles: (articles?.results ?? []) as {
      id: string;
      sourceId: string;
      source: string;
      sourceType: string;
      titre: string;
      resume: string;
      publieLe: string;
      sujetId: string | null;
      apport: string | null;
      apportLe: string | null;
      /** null : pas encore trié ; 0 gardé ; 1 hors champ. */
      horsChamp: number | null;
    }[],
    sujets: (sujets?.results ?? []) as { id: string; titre: string | null }[],
  };
}

export async function enregistrerSujets(db: D1Database, d: SujetsEntrant): Promise<{ ecritures: number }> {
  const maintenant = maintenantIso();
  const instructions: D1PreparedStatement[] = [];
  for (const s of d.sujets) {
    instructions.push(
      db
        .prepare(
          `INSERT INTO sujets (id, titre, maj_le) VALUES (?1, ?2, ?3)
           ON CONFLICT (id) DO UPDATE SET titre = COALESCE(?2, sujets.titre), maj_le = ?3`,
        )
        .bind(s.id, s.titre, maintenant),
    );
  }
  for (const a of d.attributions) {
    instructions.push(db.prepare('UPDATE articles SET sujet_id = ? WHERE id = ?').bind(a.sujetId, a.articleId));
  }
  for (const t of d.tri) {
    instructions.push(db.prepare('UPDATE articles SET hors_champ = ? WHERE id = ?').bind(t.horsChamp ? 1 : 0, t.articleId));
  }
  for (const l of d.liens) {
    instructions.push(db.prepare('UPDATE sujets SET lies = ? WHERE id = ?').bind(JSON.stringify(l.lies.filter((id) => id !== l.id)), l.id));
  }
  for (const f of d.fusions) {
    if (f.de === f.vers) continue;
    instructions.push(
      db.prepare('UPDATE articles SET sujet_id = ? WHERE sujet_id = ?').bind(f.vers, f.de),
      db.prepare('DELETE FROM sujets WHERE id = ?').bind(f.de),
    );
  }
  for (const a of d.apports) {
    instructions.push(db.prepare('UPDATE articles SET apport = ?, apport_le = ? WHERE id = ?').bind(a.apport, maintenant, a.articleId));
  }
  if (instructions.length) {
    instructions.push(db.prepare(`DELETE FROM meta WHERE cle >= '${CLE_MOMENT}' AND cle < '${CLE_MOMENT_FIN}'`));
    await db.batch(instructions);
  }
  return { ecritures: instructions.length - (instructions.length ? 1 : 0) };
}
