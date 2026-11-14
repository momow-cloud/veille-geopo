/**
 * Regroupement des articles en sujets (même événement couvert par plusieurs sources).
 *
 * Sans IA, volontairement : gratuit, déterministe, et le quota Gemini reste à ce qui
 * demande de comprendre (dire ce qu'un article apporte de neuf).
 *
 * Méthode : chaque article devient un vecteur TF-IDF de ses mots porteurs (titre compté
 * double, accents repliés, mots vides retirés, quelques noms propres FR/EN unifiés).
 * Les articles sont pris du plus ancien au plus récent ; chacun rejoint le sujet le plus
 * proche (cosinus avec le centroïde) s'il dépasse le seuil et partage assez de mots
 * rares, sinon il fonde un nouveau sujet. Un sujet sans nouvel article depuis
 * FENETRE_HEURES se ferme.
 */
import { replierAccents } from './texte.ts';

export const SEUIL_SIMILARITE = 0.25;
export const FENETRE_HEURES = 72;
/** Mots rares (idf élevé) qu'un article doit partager avec le sujet pour le rejoindre. */
const MOTS_RARES_MIN = 2;
/**
 * Entre langues, le cosinus reste bas (les mots courants diffèrent) mais les noms propres
 * sont partagés : avec au moins ce nombre de mots rares en commun, un seuil plus bas suffit.
 */
const MOTS_RARES_FORT = 3;
const SEUIL_FORT = 0.18;
/**
 * Un sujet qui ne compte qu'une source est souvent un faux regroupement (rubrique, auteur,
 * tournure maison). Pour y entrer depuis la même source, il faut les deux conditions à la fois.
 */
const MOTS_RARES_MEME_SOURCE = 3;

/**
 * Revues de presse et récapitulatifs à plusieurs sujets : ils partagent des mots avec le plus
 * gros sujet du moment sans en parler vraiment. Ils restent seuls, et rien ne s'y rattache.
 * (« À la Une » de RFI n'en fait pas partie : c'est une revue de presse sur un seul sujet.)
 */
const REVUES = [
  /informations de la nuit/,
  /ce qu.il faut retenir/,
  /l.essentiel de l.actualite/,
  /revue de presse/,
  /\bnewsletter\b/,
  /\ben bref\b/,
  /war latest\b/,
  /^what in the world/,
  /\bmorning (briefing|digest)\b/,
  /infos? qu.il ne fallait pas manquer/,
  /\binfos? (du jour|de la semaine)\b/,
  // Passages médias des chercheurs d'un think tank (« X quoted in a Reuters on… »).
  /^[^:]{0,60}\b(interviewed|quoted|cited) (on|in)\b/,
];
export function estRevueDePresse(titre: string): boolean {
  const t = replierAccents(titre).toLowerCase();
  return REVUES.some((r) => r.test(t));
}

const MOTS_VIDES = new Set(
  (
    // français
    'les des une un le la du de et en au aux dans sur pour par avec sans sous entre apres avant contre selon ' +
    'leur leurs cette ces ce cet son sa ses qui que quoi dont ou mais plus moins comme comment pourquoi quand ' +
    'est sont ete etre fait faire font peut doit va vont ont avait avoir sera seront aussi encore deja tres ' +
    'tout tous toute toutes autre autres meme lors depuis pendant alors ainsi donc car vers chez pas ne ni ' +
    'nouveau nouvelle nouveaux nouvelles premier premiere deux trois ans annee jour jours semaine mois hier ' +
    'aujourd hui demain selon fois face veut veulent dit dire selon pays monde etat etats gouvernement ' +
    'president ministre ministres officiel officiels lundi mardi mercredi jeudi vendredi samedi dimanche ' +
    // anglais
    'the a an of to in on for with by from at as is are was were be been being has have had will would could ' +
    'should may might can its it this that these those their there they them his her he she we our you your ' +
    'not no but or and if than then into over under after before about against between amid during while ' +
    'new says said say first two three year years week day days month what which who whom how why when where ' +
    'more most less also just still now very all any some other such only own same so too up down out off ' +
    'again further once here both each few many much world country countries government state states ' +
    'president minister ministers official officials monday tuesday wednesday thursday friday saturday sunday ' +
    'analysis opinion live latest news update updates report reports'
  ).split(/\s+/),
);

/** Noms propres courants dont la graphie diffère entre français et anglais. */
const ALIAS: Record<string, string> = {
  russie: 'russia', russe: 'russia', russes: 'russia', russian: 'russia',
  ukrainien: 'ukraine', ukrainienne: 'ukraine', ukrainiens: 'ukraine', ukrainian: 'ukraine',
  chine: 'china', chinois: 'china', chinoise: 'china', chinese: 'china', pekin: 'beijing',
  etatsunis: 'usa', americain: 'usa', americaine: 'usa', americains: 'usa', american: 'usa', washington: 'usa',
  allemagne: 'germany', allemand: 'germany', german: 'germany',
  israelien: 'israel', israeliens: 'israel', israelienne: 'israel', israeli: 'israel', israelis: 'israel',
  iranien: 'iran', iranienne: 'iran', iranian: 'iran',
  syrie: 'syria', syrien: 'syria', syrian: 'syria',
  liban: 'lebanon', libanais: 'lebanon', lebanese: 'lebanon',
  irak: 'iraq', irakien: 'iraq', iraqi: 'iraq',
  turquie: 'turkey', turkiye: 'turkey', turc: 'turkey', turque: 'turkey', turkish: 'turkey',
  japon: 'japan', japonais: 'japan', japanese: 'japan',
  coree: 'korea', coreen: 'korea', korean: 'korea',
  inde: 'india', indien: 'india', indian: 'india',
  bresil: 'brazil', bresilien: 'brazil', brazilian: 'brazil',
  mexique: 'mexico', mexicain: 'mexico', mexican: 'mexico',
  egypte: 'egypt', egyptien: 'egypt', egyptian: 'egypt',
  algerie: 'algeria', algerien: 'algeria', algerian: 'algeria',
  maroc: 'morocco', marocain: 'morocco', moroccan: 'morocco',
  tunisie: 'tunisia', libye: 'libya', soudan: 'sudan', ethiopie: 'ethiopia', somalie: 'somalia',
  italie: 'italy', italien: 'italy', italienne: 'italy', italian: 'italy',
  espagne: 'spain', espagnol: 'spain', spanish: 'spain',
  pologne: 'poland', polonais: 'poland', polish: 'poland',
  hongrie: 'hungary', hongrois: 'hungary', hungarian: 'hungary',
  royaumeuni: 'britain', britannique: 'britain', british: 'britain', uk: 'britain',
  francais: 'france', francaise: 'france', french: 'france',
  europeen: 'europe', europeenne: 'europe', europeens: 'europe', european: 'europe', ue: 'europe', eu: 'europe',
  otan: 'nato', donbass: 'donbas', kiev: 'kyiv',
  poutine: 'putin', zelensky: 'zelensky', zelenskyy: 'zelensky', netanyahou: 'netanyahu',
  palestinien: 'palestine', palestiniens: 'palestine', palestinian: 'palestine', palestinians: 'palestine',
  cisjordanie: 'westbank', taiwanais: 'taiwan', taiwanese: 'taiwan',
  venezuelien: 'venezuela', venezuelan: 'venezuela', cubain: 'cuba', cuban: 'cuba',
  elections: 'election', electoral: 'election', electorale: 'election', vote: 'election', scrutin: 'election',
  sanctions: 'sanction', tarifs: 'tariff', tariffs: 'tariff',
  cessezlefeu: 'ceasefire', treve: 'ceasefire', truce: 'ceasefire',
  sommet: 'summit', accord: 'deal', agreement: 'deal', traite: 'treaty',
  frappe: 'strike', frappes: 'strike', strikes: 'strike', attaque: 'attack', attaques: 'attack', attacks: 'attack',
  missiles: 'missile', drones: 'drone', nucleaire: 'nuclear',
};

/** Expressions de plusieurs mots ramenées à un seul jeton avant découpage. */
const EXPRESSIONS: [RegExp, string][] = [
  [/\betats[- ]unis\b|\bunited states\b|\bu\.s\.?\b/g, ' usa '],
  [/\broyaume[- ]uni\b|\bunited kingdom\b/g, ' britain '],
  [/\bcessez[- ]le[- ]feu\b|\bcease[- ]fire\b/g, ' ceasefire '],
  [/\bcisjordanie\b|\bwest bank\b/g, ' westbank '],
  [/\bnations unies\b|\bunited nations\b/g, ' onu '],
  [/\bcoree du nord\b|\bnorth korea\b/g, ' northkorea '],
  [/\bcoree du sud\b|\bsouth korea\b/g, ' southkorea '],
  [/\barabie saoudite\b|\bsaudi arabia\b/g, ' saudi '],
  [/\bunion europeenne\b|\beuropean union\b/g, ' europe '],
];

/** Mots porteurs d'un texte, normalisés (minuscules, sans accents, alias FR/EN appliqués). */
export function motsPorteurs(texte: string): string[] {
  let t = replierAccents(texte);
  for (const [motif, remplacement] of EXPRESSIONS) t = t.replace(motif, remplacement);
  const mots: string[] = [];
  for (const brut of t.split(/[^a-z0-9]+/)) {
    if (brut.length < 3) continue;
    if (/^\d+$/.test(brut) && brut.length !== 4) continue; // garde les années, pas les autres nombres
    if (MOTS_VIDES.has(brut)) continue;
    let mot = ALIAS[brut] ?? brut;
    // Pluriels simples, des deux langues.
    // (pas après a, i, o, u ni s : Donbas, Paris, Belarus, crisis, chaos, press…)
    if (!ALIAS[brut] && mot.length > 4 && /[^aiosu]s$/.test(mot)) mot = mot.slice(0, -1);
    mot = ALIAS[mot] ?? mot;
    mots.push(mot);
  }
  return mots;
}

export interface ArticleARegrouper {
  id: string;
  /** Source : sert à écarter les mots qui reviennent dans tous ses articles (rubrique, nom maison). */
  sourceId?: string;
  titre: string;
  resume: string;
  publieLe: string;
  /** Sujet déjà attribué lors d'une collecte précédente. */
  sujetId?: string | null;
}

type Vecteur = Map<string, number>;

const nouveauSujet = (id: string, dernier: number): SujetEnCours => ({
  id, somme: new Map(), presence: new Map(), nbMembres: 0, dernier, sources: new Set(),
});

function norme(v: Vecteur): number {
  let s = 0;
  for (const x of v.values()) s += x * x;
  return Math.sqrt(s);
}

function cosinus(a: Vecteur, na: number, b: Vecteur, nb: number): number {
  if (na === 0 || nb === 0) return 0;
  const [petit, grand] = a.size < b.size ? [a, b] : [b, a];
  let s = 0;
  for (const [m, x] of petit) {
    const y = grand.get(m);
    if (y) s += x * y;
  }
  return s / (na * nb);
}

interface SujetEnCours {
  id: string;
  somme: Vecteur;
  /** Nombre de membres où chaque mot apparaît : le « cœur » du sujet est ce qui revient. */
  presence: Map<string, number>;
  nbMembres: number;
  dernier: number;
  sources: Set<string>;
}

/**
 * Attribue un sujet à chaque article sans sujet. Les articles qui en ont déjà un
 * servent de mémoire (ils forment les sujets existants) mais ne sont jamais déplacés.
 * Renvoie la table article → sujet pour les seuls articles nouvellement attribués.
 * L'identifiant d'un nouveau sujet est celui de l'article qui le fonde.
 */
export function regrouper(
  articles: ArticleARegrouper[],
  options: { seuil?: number; fenetreHeures?: number } = {},
): Map<string, string> {
  const seuil = options.seuil ?? SEUIL_SIMILARITE;
  const fenetre = (options.fenetreHeures ?? FENETRE_HEURES) * 3_600_000;

  const brut = articles.map((a) => {
    const tf: Vecteur = new Map();
    for (const m of motsPorteurs(a.titre)) tf.set(m, (tf.get(m) ?? 0) + 2);
    for (const m of motsPorteurs(a.resume)) tf.set(m, (tf.get(m) ?? 0) + 1);
    return tf;
  });

  // Mots « maison » : présents dans plus de 30 % des articles d'une même source (au moins 5).
  const parSource = new Map<string, { n: number; df: Map<string, number> }>();
  articles.forEach((a, i) => {
    if (!a.sourceId) return;
    let s = parSource.get(a.sourceId);
    if (!s) parSource.set(a.sourceId, (s = { n: 0, df: new Map() }));
    s.n++;
    for (const m of (brut[i] as Vecteur).keys()) s.df.set(m, (s.df.get(m) ?? 0) + 1);
  });
  const mots = brut.map((tf, i) => {
    const s = parSource.get(articles[i]?.sourceId ?? '');
    if (!s || s.n < 5) return tf;
    for (const m of [...tf.keys()]) if ((s.df.get(m) ?? 0) > s.n * 0.3) tf.delete(m);
    return tf;
  });

  // Fréquences documentaires sur tout le lot.
  const df = new Map<string, number>();
  for (const tf of mots) for (const m of tf.keys()) df.set(m, (df.get(m) ?? 0) + 1);
  const n = articles.length;
  const idf = (m: string) => Math.log((n + 1) / ((df.get(m) ?? 0) + 1)) + 1;
  // « Rare » : présent dans moins de 3 % du lot (5 articles tolérés au moins, pour les petits lots).
  const rare = (m: string) => (df.get(m) ?? 0) <= Math.max(5, n * 0.03);

  const vecteurs = mots.map((tf) => {
    const v: Vecteur = new Map();
    for (const [m, f] of tf) v.set(m, (1 + Math.log(f)) * idf(m));
    return v;
  });

  const ordre = articles
    .map((a, i) => ({ a, i, t: Date.parse(a.publieLe) || 0 }))
    .sort((x, y) => x.t - y.t || x.a.id.localeCompare(y.a.id));

  const sujets = new Map<string, SujetEnCours>();
  const ajouter = (s: SujetEnCours, v: Vecteur, t: number, source?: string) => {
    if (source) s.sources.add(source);
    for (const [m, x] of v) {
      s.somme.set(m, (s.somme.get(m) ?? 0) + x);
      s.presence.set(m, (s.presence.get(m) ?? 0) + 1);
    }
    s.nbMembres++;
    s.dernier = Math.max(s.dernier, t);
  };

  // Les sujets existants d'abord, avec tous leurs membres, quelle que soit la date.
  for (const { a, i, t } of ordre) {
    if (!a.sujetId) continue;
    let s = sujets.get(a.sujetId);
    if (!s) sujets.set(a.sujetId, (s = nouveauSujet(a.sujetId, 0)));
    ajouter(s, vecteurs[i] as Vecteur, t, a.sourceId);
  }

  const attributions = new Map<string, string>();
  const revues = new Set<string>();
  for (const { a, i, t } of ordre) {
    if (a.sujetId) continue;
    if (estRevueDePresse(a.titre)) {
      // Seul, et à part : aucun article ne viendra s'y rattacher.
      revues.add(a.id);
      attributions.set(a.id, a.id);
      continue;
    }
    const v = vecteurs[i] as Vecteur;
    const nv = norme(v);
    let meilleur: SujetEnCours | null = null;
    let meilleurScore = 0;
    for (const s of sujets.values()) {
      if (Math.abs(t - s.dernier) > fenetre) continue;
      if (revues.has(s.id)) continue;
      const score = cosinus(v, nv, s.somme, norme(s.somme));
      if (score < SEUIL_FORT || score <= meilleurScore) continue;
      // Mots rares partagés avec le cœur du sujet (présents dans au moins 40 % de ses articles),
      // pour qu'un sujet ne dérive pas en agrégeant tout ce qui touche à ses marges.
      const coeur = Math.max(1, s.nbMembres * 0.4);
      let communs = 0;
      for (const m of v.keys()) if (rare(m) && (s.presence.get(m) ?? 0) >= coeur) communs++;
      const memeSource = !!a.sourceId && s.sources.size === 1 && s.sources.has(a.sourceId);
      const accepte = memeSource
        ? score >= seuil && communs >= MOTS_RARES_MEME_SOURCE
        : (score >= seuil && communs >= MOTS_RARES_MIN) || communs >= MOTS_RARES_FORT;
      if (!accepte) continue;
      meilleur = s;
      meilleurScore = score;
    }
    if (!meilleur) {
      meilleur = nouveauSujet(a.id, t);
      sujets.set(a.id, meilleur);
    }
    ajouter(meilleur, v, t, a.sourceId);
    attributions.set(a.id, meilleur.id);
  }
  return attributions;
}

/**
 * Pour chaque sujet, les sujets qui partagent le plus de mots rares (noms propres surtout,
 * unifiés entre français et anglais par les alias) : des candidats à la fusion que Gemini
 * tranche. Le regroupement par mots rate ces cas parce que les mots courants diffèrent
 * d'une langue à l'autre et qu'une même affaire se raconte par épisodes.
 */
export function sujetsVoisins(
  groupes: { id: string; textes: string[] }[],
  options: {
    max?: number;
    communsMin?: number;
    /** Groupes qui comptent seulement pour juger qu'un mot est rare (les articles seuls, par ex.). */
    references?: { textes: string[] }[];
    /** Part du lot au-delà de laquelle un mot n'est plus rare (5 % par défaut). */
    partRare?: number;
    /** Mots qui ne relient jamais deux sujets (vocabulaire générique de dépêche). */
    exclus?: ReadonlySet<string>;
  } = {},
): Map<string, string[]> {
  const max = options.max ?? 3;
  const communsMin = options.communsMin ?? 2;
  const ensemble = (textes: string[]) => new Set(textes.flatMap((t) => motsPorteurs(t)));
  const ensembles = groupes.map((g) => ensemble(g.textes));
  const df = new Map<string, number>();
  for (const e of [...ensembles, ...(options.references ?? []).map((r) => ensemble(r.textes))]) for (const m of e) df.set(m, (df.get(m) ?? 0) + 1);
  const n = groupes.length + (options.references?.length ?? 0);
  // Rare : dans moins de 5 % des sujets (2 au moins), sinon c'est « guerre », « Trump »…
  const limite = Math.max(2, Math.floor(n * (options.partRare ?? 0.05)));
  const rares = ensembles.map((e) => [...e].filter((m) => (df.get(m) ?? 0) <= limite && !options.exclus?.has(m)));

  const voisins = new Map<string, string[]>();
  groupes.forEach((g, i) => {
    const scores: { id: string; score: number }[] = [];
    const mien = new Set(rares[i]);
    groupes.forEach((h, j) => {
      if (i === j) return;
      let communs = 0;
      let score = 0;
      for (const m of rares[j] as string[]) {
        if (!mien.has(m)) continue;
        communs++;
        score += Math.log(n / (df.get(m) ?? 1));
      }
      if (communs >= communsMin) scores.push({ id: h.id, score });
    });
    scores.sort((a, b) => b.score - a.score);
    if (scores.length) voisins.set(g.id, scores.slice(0, max).map((s) => s.id));
  });
  return voisins;
}
