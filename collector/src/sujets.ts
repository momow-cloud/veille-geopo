/**
 * Regroupement en sujets et « ce qu'il y a de neuf ». Fonctions pures, testables sans réseau.
 * Le script `regroupement.ts` les enchaîne avec l'API du Worker et Gemini.
 */
import { regrouper, sujetsVoisins, type ArticleATrier, type ArticleSujet, type ReponseApports, type SujetAEvaluer, type SujetsEntrant } from '@veille/shared';

/** Plafonds par passage : le quota Gemini doit rester au briefing et à l'atelier. */
export const MAX_SUJETS_PAR_APPEL = 30;
export const MAX_NOUVEAUX_PAR_APPEL = 100;
const MAX_CONNUS_PAR_SUJET = 6;
const MAX_NOUVEAUX_PAR_SUJET = 6;
const MAX_AUTRES = 80;
/** Sujets liés : un mot partagé n'est rare que s'il figure dans moins de 1 % des titres du lot. */
const PART_RARE_LIENS = 0.01;
const COMMUNS_MIN_LIENS = 2;
/** Vocabulaire de dépêche qui relierait des affaires sans rapport (forme après `motsPorteurs`). */
const MOTS_GENERIQUES_LIENS = new Set(
  ('kill killed injure injured dead death dozen wounded tue tues blesse blesses mort morts attack attaque strike frappe ' +
    'arrest arrested arrestation urge urges appelle visit visite talk talks pourparler election elections vote ' +
    'say says said plan plans meeting reunion chief chef first premier premiere record people personne home ' +
    'official officials responsable minister ministre president government gouvernement week semaine year annee')
    .split(' '),
);

export interface ArticleContexteSujet extends ArticleSujet {
  sourceId: string;
  /** media, revue, think-tank, institution. */
  sourceType?: string;
  /** Tri géopolitique : null pas encore trié, 0 gardé, 1 hors champ. */
  horsChamp?: number | null;
  sujetId: string | null;
  apport: string | null;
  apportLe: string | null;
}

export interface ContexteSujets {
  articles: ArticleContexteSujet[];
  sujets: { id: string; titre: string | null }[];
}

export interface PlanSujets {
  entrant: SujetsEntrant;
  aEvaluer: SujetAEvaluer[];
  autres: { id: string; titre: string }[];
}

const parDate = (a: { publieLe: string; id: string }, b: { publieLe: string; id: string }) =>
  a.publieLe.localeCompare(b.publieLe) || a.id.localeCompare(b.id);

/** Articles triés par passage : le reste attend le suivant (les plus récents d'abord). */
export const MAX_TRI_PAR_APPEL = 200;

export interface PlanTri {
  /** Revues, think tanks, institutions : gardés sans demander à Gemini. */
  gardesDOffice: SujetsEntrant['tri'];
  aJuger: ArticleATrier[];
}

/** Ce qui reste à trier. Seuls les articles des médias passent par Gemini. */
export function planifierTri(articles: ArticleContexteSujet[], max = MAX_TRI_PAR_APPEL): PlanTri {
  const nonTries = articles.filter((a) => a.horsChamp === null || a.horsChamp === undefined);
  const gardesDOffice = nonTries.filter((a) => a.sourceType && a.sourceType !== 'media').map((a) => ({ articleId: a.id, horsChamp: false }));
  const aJuger = nonTries
    .filter((a) => !a.sourceType || a.sourceType === 'media')
    .sort((a, b) => b.publieLe.localeCompare(a.publieLe))
    .slice(0, max)
    .map((a) => ({ id: a.id, source: a.source, titre: a.titre, resume: a.resume }));
  return { gardesDOffice, aJuger };
}

/** Verdicts à enregistrer : tout article jugé est gardé, sauf ceux que Gemini écarte. */
export function verdictsTri(plan: PlanTri, ecartes: Set<string> | null): SujetsEntrant['tri'] {
  const juges = ecartes ? plan.aJuger.map((a) => ({ articleId: a.id, horsChamp: ecartes.has(a.id) })) : [];
  return [...plan.gardesDOffice, ...juges];
}

export function planifier(ctx: ContexteSujets): PlanSujets {
  const attributions = regrouper(ctx.articles);
  const titres = new Map(ctx.sujets.map((s) => [s.id, s.titre]));

  const membres = new Map<string, ArticleContexteSujet[]>();
  for (const a of ctx.articles) {
    const sujetId = a.sujetId ?? attributions.get(a.id);
    if (!sujetId) continue;
    let liste = membres.get(sujetId);
    if (!liste) membres.set(sujetId, (liste = []));
    liste.push(a);
  }

  const entrant: SujetsEntrant = {
    sujets: [],
    attributions: [...attributions].map(([articleId, sujetId]) => ({ articleId, sujetId })),
    fusions: [],
    apports: [],
    liens: [],
    tri: [],
  };

  const candidats: (SujetAEvaluer & { nbSources: number; dernier: string })[] = [];
  const multiples: { id: string; titre: string; dernier: string; titres: string[] }[] = [];
  for (const [id, liste] of membres) {
    if (liste.length < 2) continue;
    liste.sort(parDate);
    // Une ligne dans `sujets` seulement pour les sujets à plusieurs articles.
    if (!titres.has(id)) entrant.sujets.push({ id, titre: null });
    const dernier = liste.at(-1) as ArticleContexteSujet;
    multiples.push({ id, titre: titres.get(id) ?? dernier.titre, dernier: dernier.publieLe, titres: liste.map((a) => a.titre) });
    const [fondateur, ...suite] = liste as [ArticleContexteSujet, ...ArticleContexteSujet[]];
    const connus = [fondateur, ...suite.filter((a) => a.apportLe !== null)];
    const nouveaux = suite.filter((a) => a.apportLe === null);
    if (nouveaux.length === 0) continue;
    candidats.push({
      id,
      connus: connus.slice(-MAX_CONNUS_PAR_SUJET).map(versArticleSujet),
      nouveaux: nouveaux.slice(0, MAX_NOUVEAUX_PAR_SUJET).map(versArticleSujet),
      nbSources: new Set(liste.map((a) => a.sourceId)).size,
      dernier: dernier.publieLe,
    });
  }

  // Les sujets les plus repris d'abord, puis les plus récents.
  candidats.sort((a, b) => b.nbSources - a.nbSources || b.dernier.localeCompare(a.dernier));
  const aEvaluer: SujetAEvaluer[] = [];
  let total = 0;
  for (const c of candidats) {
    if (aEvaluer.length >= MAX_SUJETS_PAR_APPEL) break;
    if (total + c.nouveaux.length > MAX_NOUVEAUX_PAR_APPEL) continue;
    aEvaluer.push({ id: c.id, connus: c.connus, nouveaux: c.nouveaux });
    total += c.nouveaux.length;
  }
  // Candidats à la fusion (même affaire, autre langue ou autre épisode), sur les titres seuls :
  // les chapôs ajoutent trop de mots communs sans rapport.
  const voisins = sujetsVoisins(multiples.map((s) => ({ id: s.id, textes: s.titres })));
  entrant.liens = sujetsLies(ctx.articles, attributions, multiples);
  for (const s of aEvaluer) {
    const v = voisins.get(s.id);
    if (v?.length) s.voisins = v;
  }
  const evalues = new Set(aEvaluer.map((s) => s.id));
  const aCiter = new Set(aEvaluer.flatMap((s) => s.voisins ?? []));
  const autres = multiples
    .filter((s) => !evalues.has(s.id))
    .sort((a, b) => Number(aCiter.has(b.id)) - Number(aCiter.has(a.id)) || b.dernier.localeCompare(a.dernier))
    .slice(0, Math.max(MAX_AUTRES, aCiter.size))
    .map(({ id, titre }) => ({ id, titre }));

  return { entrant, aEvaluer, autres };
}

/**
 * « Sujets liés » affichés dans l'app (remplacés à chaque passage) : plus exigeant que les
 * candidats à la fusion, qu'un humain ne relit pas. Un mot n'est rare que s'il l'est dans tout le
 * lot, articles seuls compris : « killed » ou « arrest » relieraient sinon des affaires sans rapport.
 */
export function sujetsLies(
  articles: ArticleContexteSujet[],
  attributions: Map<string, string>,
  multiples: { id: string; titres: string[] }[],
): SujetsEntrant['liens'] {
  const ids = new Set(multiples.map((s) => s.id));
  const seuls = articles.filter((a) => !ids.has(a.sujetId ?? attributions.get(a.id) ?? a.id)).map((a) => ({ textes: [a.titre] }));
  const voisins = sujetsVoisins(
    multiples.map((s) => ({ id: s.id, textes: s.titres })),
    { references: seuls, partRare: PART_RARE_LIENS, communsMin: COMMUNS_MIN_LIENS, exclus: MOTS_GENERIQUES_LIENS },
  );
  return multiples.map((s) => ({ id: s.id, lies: voisins.get(s.id) ?? [] }));
}

function versArticleSujet(a: ArticleContexteSujet): ArticleSujet {
  return { id: a.id, source: a.source, titre: a.titre, resume: a.resume, publieLe: a.publieLe };
}

/** Ajoute au plan ce que Gemini a répondu : titres, apports, fusions (sans chaîne ni cycle). */
export function appliquerReponse(plan: PlanSujets, r: ReponseApports): SujetsEntrant {
  const entrant: SujetsEntrant = { ...plan.entrant, sujets: [...plan.entrant.sujets], fusions: [], apports: [] };
  const parId = new Map(entrant.sujets.map((s) => [s.id, s]));
  for (const [id, titre] of r.titres) {
    const s = parId.get(id);
    if (s) s.titre = titre;
    else entrant.sujets.push({ id, titre });
  }
  for (const [articleId, apport] of r.apports) entrant.apports.push({ articleId, apport });
  // Un article rangé à tort redevient un sujet à lui seul (son identifiant), sans apport.
  const horsSujet = r.horsSujet ?? new Set<string>();
  if (horsSujet.size) {
    entrant.attributions = [
      ...entrant.attributions.filter((a) => !horsSujet.has(a.articleId)),
      ...[...horsSujet].map((articleId) => ({ articleId, sujetId: articleId })),
    ];
  }

  const absorbes = new Set<string>();
  for (const [de, vers] of r.fusions) {
    // Pas de chaîne (A→B puis B→C) ni de cycle : un sujet absorbé n'absorbe rien et n'est jamais une cible.
    if (absorbes.has(vers) || r.fusions.has(vers) || absorbes.has(de)) continue;
    entrant.fusions.push({ de, vers });
    absorbes.add(de);
  }
  if (absorbes.size) {
    entrant.sujets = entrant.sujets.filter((s) => !absorbes.has(s.id));
    // Un lien vers un sujet absorbé pointe vers celui qui l'absorbe ; jamais vers soi-même.
    const cible = new Map(entrant.fusions.map((f) => [f.de, f.vers]));
    entrant.liens = entrant.liens
      .filter((l) => !absorbes.has(l.id))
      .map((l) => ({ id: l.id, lies: [...new Set(l.lies.map((id) => cible.get(id) ?? id))].filter((id) => id !== l.id) }));
  }
  return entrant;
}
