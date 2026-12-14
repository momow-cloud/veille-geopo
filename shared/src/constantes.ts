/**
 * Constantes partagées, sans dépendance : le front les importe via
 * « @veille/shared/constantes » pour ne pas embarquer zod.
 */

export const REGIONS = [
  'europe',
  'russie-eurasie',
  'moyen-orient',
  'maghreb',
  'afrique',
  'asie-est',
  'asie-sud',
  'asie-sud-est',
  'oceanie',
  'amerique-nord',
  'amerique-latine',
  'poles',
] as const;
export type Region = (typeof REGIONS)[number];

export const THEMES = [
  'conflits-defense',
  'diplomatie',
  'economie-sanctions',
  'energie-ressources',
  'nucleaire',
  'tech-cyber-espace',
  'climat',
  'migrations',
  'politique-interieure',
  'droit-onu',
  'terrorisme',
] as const;
export type Theme = (typeof THEMES)[number];

export const TYPES_SOURCE = ['media', 'think-tank', 'institution', 'revue'] as const;

export const STATUTS_PIECE = ['idee', 'plan', 'redaction', 'publie'] as const;
export type StatutPiece = (typeof STATUTS_PIECE)[number];

/** Sorties de l'IA qu'on peut juger utiles ou inutiles (pour régler les prompts sur des preuves). */
export const TYPES_AVIS = ['briefing', 'atelier', 'essentiel', 'fond', 'precedents', 'hebdo'] as const;
export type TypeAvis = (typeof TYPES_AVIS)[number];
export const LIBELLES_TYPES_AVIS: Record<TypeAvis, string> = {
  briefing: 'Briefing',
  atelier: 'Atelier',
  essentiel: 'L’essentiel',
  fond: 'Le fond',
  precedents: 'Ça rappelle…',
  hebdo: 'La semaine',
};
export const MOTIFS_UTILE = ['angle-neuf', 'signal-faible', 'fait-reviser', 'bien-source'] as const;
export const MOTIFS_INUTILE = ['generique', 'deja-su', 'faux', 'mal-source', 'trop-long', 'hors-sujet'] as const;
export type MotifAvis = (typeof MOTIFS_UTILE)[number] | (typeof MOTIFS_INUTILE)[number];
export const LIBELLES_MOTIFS: Record<MotifAvis, string> = {
  'angle-neuf': 'Angle neuf',
  'signal-faible': 'Signal faible repéré',
  'fait-reviser': 'M’a fait réviser',
  'bien-source': 'Bien sourcé',
  generique: 'Générique',
  'deja-su': 'Déjà su',
  faux: 'Faux',
  'mal-source': 'Mal sourcé',
  'trop-long': 'Trop long',
  'hors-sujet': 'Hors sujet',
};

export const ACTIONS_ATELIER = ['plan', 'contradiction', 'angles', 'angles-morts', 'oublis', 'precedents'] as const;
export type ActionAtelier = (typeof ACTIONS_ATELIER)[number];

export const LIBELLES_REGIONS: Record<Region, string> = {
  europe: 'Europe',
  'russie-eurasie': 'Russie & Eurasie',
  'moyen-orient': 'Moyen-Orient',
  maghreb: 'Maghreb',
  afrique: 'Afrique subsaharienne',
  'asie-est': 'Asie de l’Est',
  'asie-sud': 'Asie du Sud',
  'asie-sud-est': 'Asie du Sud-Est',
  oceanie: 'Océanie & Pacifique',
  'amerique-nord': 'Amérique du Nord',
  'amerique-latine': 'Amérique latine',
  poles: 'Arctique & Antarctique',
};

export const LIBELLES_THEMES: Record<Theme, string> = {
  'conflits-defense': 'Conflits & défense',
  diplomatie: 'Diplomatie',
  'economie-sanctions': 'Économie & sanctions',
  'energie-ressources': 'Énergie & ressources',
  nucleaire: 'Nucléaire',
  'tech-cyber-espace': 'Tech, cyber & espace',
  climat: 'Climat',
  migrations: 'Migrations',
  'politique-interieure': 'Politique intérieure',
  'droit-onu': 'Droit international & ONU',
  terrorisme: 'Terrorisme',
};

export const LIBELLES_ACTIONS: Record<ActionAtelier, string> = {
  plan: 'Deux plans possibles',
  contradiction: 'Avocat du diable',
  angles: 'Angles peu traités',
  'angles-morts': 'Angles morts',
  oublis: 'Qu’est-ce que j’oublie ?',
  precedents: 'Précédents historiques',
};

/**
 * Grille d'analyse d'un dossier : les dimensions qu'une analyse complète ne doit pas oublier.
 * Sert au modèle d'état des lieux (écran Dossiers, MCP) et à l'action « Qu'est-ce que j'oublie ? ».
 */
export const GRILLE_ANALYSE = [
  { id: 'acteurs', libelle: 'Acteurs', question: 'Pour chacun (États, groupes armés, entreprises, tiers extérieurs) : ce qu’il veut, sa ligne rouge, ses leviers, ses contraintes internes.' },
  { id: 'militaire', libelle: 'Militaire et sécurité', question: 'Rapport de force sur le terrain, capacités, soutiens en armes, usure.' },
  { id: 'economie', libelle: 'Économie, énergie, sanctions', question: 'Flux, dépendances, sanctions et contournements, coût pour chacun.' },
  { id: 'droit', libelle: 'Droit et institutions', question: 'ONU, cours, traités, organisations régionales : ce qui contraint ou légitime.' },
  { id: 'interieur', libelle: 'Politique intérieure et opinions', question: 'Élections, coalitions, opinion, élites : ce qui limite les dirigeants.' },
  { id: 'alliances', libelle: 'Alliances et tiers', question: 'Parrains, médiateurs, Sud global, opportunistes : qui gagne à la durée.' },
  { id: 'echelles', libelle: 'Échelles et liens', question: 'Local, régional, mondial ; liens avec tes autres dossiers.' },
  { id: 'temps', libelle: 'Temporalités', question: 'Échéances datées, tendances lourdes, ce qui est réversible ou non.' },
] as const;

/** Modèle proposé quand l'état des lieux d'un dossier est vide. */
export const MODELE_ETAT = `## Faits acquis
-

## Acteurs (ce qu'il veut · ligne rouge · leviers)
-

## Questions ouvertes
-
`;

/**
 * Version archivée (archive.today) d'un article payant : le dernier instantané. C'est un simple
 * lien que MOH ouvre lui-même : l'outil ne va jamais chercher ni ne stocke le texte (règles
 * « RSS seulement » et « jamais le texte intégral »). Seulement pour les sites où l'on a vu
 * l'article entier sur archive.ph ; ailleurs, aucun lien (undefined).
 */
export function lienArchive(url: string): string | undefined {
  let adresse: string;
  try {
    const u = new URL(url);
    if (!ARCHIVE_LISIBLE.has(u.hostname.replace(/^www\./, ''))) return undefined;
    // Les paramètres (?syn-… du FT) ne sont pas dans l'adresse archivée.
    u.search = '';
    u.hash = '';
    // Articles collectés avant le 17/11/2026 : l'URL gardée avait perdu son www et son slash
    // final, et archive.ph ne compare que des adresses exactes. On les rétablit.
    const hote = u.hostname.replace(/^www\./, '');
    if (u.hostname.split('.').length === 2 && !SANS_WWW.has(u.hostname)) u.hostname = `www.${u.hostname}`;
    if (AVEC_SLASH.has(hote) && !u.pathname.endsWith('/')) u.pathname += '/';
    adresse = u.toString();
  } catch {
    return undefined;
  }
  return `https://archive.ph/newest/${adresse}`;
}

/**
 * Sites dont archive.ph donne l'article entier (vérifié le 16/11/2026, un article chacun).
 * Écartés : Le Monde, Libération, Courrier international, Jeune Afrique, Le Temps, SCMP
 * (aucun instantané), Le Figaro et The Economist (instantané vide).
 */
const ARCHIVE_LISIBLE = new Set([
  'nytimes.com',
  'ft.com',
  'washingtonpost.com',
  'foreignpolicy.com',
  'foreignaffairs.com',
  'asia.nikkei.com',
  'monde-diplomatique.fr',
]);

/** Sites payants servis sans www. */
const SANS_WWW = new Set(['foreignpolicy.com']);
/** Sites payants dont les articles finissent par un slash. */
const AVEC_SLASH = new Set(['foreignpolicy.com', 'washingtonpost.com', 'liberation.fr', 'jeuneafrique.com']);

// ── Risque pays (fiches déposées en PDF ; logique d'extraction dans risques.ts) ──

/** Taille maximale du PDF déposé (octets). Les fiches pays font quelques pages. */
export const TAILLE_MAX_PDF = 4 * 1024 * 1024;
/** Plafond du texte conservé, toutes puces confondues (règle « extrait ≤ 600 caractères »). */
export const MAX_CARACTERES_POINTS = 600;
/** Au-delà, la fiche est signalée comme ancienne. */
export const JOURS_FICHE_ANCIENNE = 180;

export interface NoteRisque {
  /** « Classification OCDE », « Risque politique »… tel que dans le document. */
  libelle: string;
  /** « 6/7 », « C », « élevé »… tel que dans le document, jamais converti. */
  valeur: string;
}

export interface FicheRisque {
  /** Code ISO 3166 alpha-3, en majuscules. */
  pays: string;
  nom: string;
  organisme: string;
  /** Date de la fiche : AAAA, AAAA-MM ou AAAA-MM-JJ, à la précision du document. */
  dateFiche: string;
  notes: NoteRisque[];
  /** « stable », « en dégradation »… si le document le dit, sinon vide. */
  tendance: string;
  /** Points de vigilance reformulés (600 caractères au plus en tout). */
  points: string[];
  lien: string;
  modele: string;
  creeLe: string;
  majLe: string;
}

const DATE_FICHE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;

/** Âge de la fiche en jours (null si la date est inconnue). Une date AAAA-MM vaut le 1er du mois. */
export function ageFiche(dateFiche: string, aujourdhui: string): number | null {
  if (!DATE_FICHE.test(dateFiche)) return null;
  const [a, m = '01', j = '01'] = dateFiche.split('-');
  const debut = Date.parse(`${a}-${m}-${j}T00:00:00Z`);
  const fin = Date.parse(`${aujourdhui.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(debut) || Number.isNaN(fin)) return null;
  return Math.max(0, Math.round((fin - debut) / 86_400_000));
}

/** Âge de la fiche en mois révolus, au calendrier (diviser les jours par 30 donnait 18 mois pour 17). */
export function moisFiche(dateFiche: string, aujourdhui: string): number | null {
  if (ageFiche(dateFiche, aujourdhui) == null) return null;
  const [a, m = 1, j = 1] = dateFiche.split('-').map(Number) as [number, number?, number?];
  const [a2, m2, j2] = aujourdhui.slice(0, 10).split('-').map(Number) as [number, number, number];
  return Math.max(0, (a2 - a) * 12 + (m2 - m) - (j2 < j ? 1 : 0));
}

