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

export const ACTIONS_ATELIER = ['plan', 'contradiction', 'angles', 'angles-morts', 'precedents'] as const;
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
  precedents: 'Précédents historiques',
};
