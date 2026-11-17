/**
 * Géographie des grands dossiers, pour le globe de l'onglet Carte.
 *
 * Sans dépendance : le front l'importe via « @veille/shared/geo ».
 *
 * `pays` : le théâtre, en codes ADM0_A3 de Natural Earth (ISO alpha-3 sauf exceptions :
 * Palestine = PSX, Soudan du Sud = SDS, Kosovo = KOS). Seul le théâtre est coloré, pas
 * tous les acteurs : colorer la Russie entière pour l'Ukraine noierait la carte.
 * `centre` : [longitude, latitude] du cadrage ; `zoom` : celui qui montre le théâtre en entier.
 * `point` : où poser le marqueur s'il ne doit pas être au centre du cadrage (Chine–États-Unis :
 * le cadrage est au milieu du Pacifique, le marqueur sur les États-Unis).
 */
export interface Zone {
  id: string;
  pays: string[];
  centre: [number, number];
  zoom: number;
  point?: [number, number];
}

export const ZONES: Zone[] = [
  { id: 'f-ukraine', pays: ['UKR'], centre: [33, 48.5], zoom: 3.7 },
  { id: 'f-gaza', pays: ['ISR', 'PSX', 'LBN'], centre: [35.4, 32.3], zoom: 4.3 },
  { id: 'f-iran', pays: ['IRN', 'YEM'], centre: [51, 25], zoom: 2.9 },
  { id: 'f-chine-usa', pays: ['CHN', 'USA'], centre: [-170, 38], zoom: 1.2, point: [-98.5, 39.5] },
  { id: 'f-taiwan', pays: ['TWN'], centre: [117, 17], zoom: 3.4 },
  { id: 'f-russie-otan', pays: ['EST', 'LVA', 'LTU', 'POL', 'FIN', 'BLR'], centre: [25, 57], zoom: 3.2 },
  { id: 'f-soudan', pays: ['SDN'], centre: [30, 15], zoom: 3.7 },
  { id: 'f-rdc', pays: ['COD', 'RWA'], centre: [27, -2], zoom: 3.9 },
  { id: 'f-sahel', pays: ['MLI', 'BFA', 'NER'], centre: [1, 16], zoom: 3.5 },
  { id: 'f-coree-nord', pays: ['PRK'], centre: [127.5, 39.5], zoom: 4.3 },
  { id: 'f-birmanie', pays: ['MMR'], centre: [96.5, 20], zoom: 4 },
];

/**
 * Pays dont la fiche risque (Bpifrance…) est confrontée à chaque grand dossier, en plus du théâtre :
 * voisins, acteurs régionaux, pays exposés. Codes ISO alpha-3. Distinct de `pays` pour ne pas
 * colorer toute la région sur la carte. Seuls les pays qui ont une fiche servent.
 */
export const PAYS_RISQUE: Record<string, string[]> = {
  'f-ukraine': ['POL', 'ROU', 'HUN', 'TUR'],
  'f-gaza': ['EGY', 'JOR', 'SAU', 'ARE', 'QAT', 'TUR'],
  'f-iran': ['SAU', 'ARE', 'QAT', 'OMN', 'KWT', 'TUR', 'PAK', 'AZE'],
  'f-chine-usa': ['JPN', 'KOR', 'VNM', 'MYS', 'SGP', 'IND'],
  'f-taiwan': ['CHN', 'USA', 'JPN', 'PHL', 'KOR'],
  'f-russie-otan': ['DEU', 'ROU', 'HUN', 'BGR', 'TUR', 'GEO'],
  'f-soudan': ['EGY', 'ETH', 'ARE', 'SAU', 'KEN'],
  'f-rdc': ['UGA', 'TZA', 'AGO', 'KEN'],
  'f-sahel': ['DZA', 'MRT', 'SEN', 'CIV', 'GHA', 'BEN', 'NGA'],
  'f-coree-nord': ['KOR', 'JPN', 'CHN'],
  'f-birmanie': ['THA', 'CHN', 'IND', 'BGD'],
};

export const zoneParId = (id: string): Zone | undefined => ZONES.find((z) => z.id === id);

/**
 * Accélération d'une zone : articles des dernières 24 h rapportés à la moyenne quotidienne
 * des 7 derniers jours. `null` tant que la semaine est trop maigre pour dire quoi que ce soit.
 */
export function acceleration(jour: number, semaine: number): number | null {
  if (semaine < 7) return null;
  return jour / (semaine / 7);
}
