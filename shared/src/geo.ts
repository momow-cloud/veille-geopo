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
  /** Guerre ouverte ou très forte tension : la pastille porte des étincelles. */
  niveau?: Niveau;
}

/** « guerre » : combats en cours. « tension » : crise armée ou quasi armée, risque d'escalade. */
export type Niveau = 'guerre' | 'tension';

export const ZONES: Zone[] = [
  { id: 'f-ukraine', pays: ['UKR'], centre: [33, 48.5], zoom: 3.7, niveau: 'guerre' },
  { id: 'f-gaza', pays: ['ISR', 'PSX', 'LBN'], centre: [35.4, 32.3], zoom: 4.3, niveau: 'guerre' },
  { id: 'f-iran', pays: ['IRN', 'YEM'], centre: [51, 25], zoom: 2.9, niveau: 'tension' },
  { id: 'f-chine-usa', pays: ['CHN', 'USA'], centre: [-170, 38], zoom: 1.2, point: [-98.5, 39.5] },
  { id: 'f-taiwan', pays: ['TWN'], centre: [117, 17], zoom: 3.4, niveau: 'tension' },
  { id: 'f-russie-otan', pays: ['EST', 'LVA', 'LTU', 'POL', 'FIN', 'BLR'], centre: [25, 57], zoom: 3.2, niveau: 'tension' },
  { id: 'f-soudan', pays: ['SDN'], centre: [30, 15], zoom: 3.7, niveau: 'guerre' },
  { id: 'f-rdc', pays: ['COD', 'RWA'], centre: [27, -2], zoom: 3.9, niveau: 'guerre' },
  { id: 'f-sahel', pays: ['MLI', 'BFA', 'NER'], centre: [1, 16], zoom: 3.5, niveau: 'guerre' },
  { id: 'f-coree-nord', pays: ['PRK'], centre: [127.5, 39.5], zoom: 4.3, niveau: 'tension' },
  { id: 'f-birmanie', pays: ['MMR'], centre: [96.5, 20], zoom: 4, niveau: 'guerre' },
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

/**
 * Points chauds hors grands dossiers : guerres et fortes tensions qui n'ont pas (encore) leur
 * page. Une étincelle sur le globe, les articles qui en parlent au clic. Mêmes règles de mots que
 * le catalogue (préfixe, ou exact entre guillemets / à plusieurs mots). À tenir à jour à la main :
 * un point qui n'a plus d'article sur 7 jours s'éteint de lui-même sur la carte.
 */
export interface PointChaud {
  id: string;
  libelle: string;
  niveau: Niveau;
  /** [longitude, latitude] de l'étincelle. */
  point: [number, number];
  zoom: number;
  mots: string[];
}

export const POINTS_CHAUDS: PointChaud[] = [
  { id: 'p-haiti', libelle: 'Haïti : guerre des gangs', niveau: 'guerre', point: [-72.4, 18.9], zoom: 5.5, mots: ['haiti', 'port-au-prince', 'viv ansanm'] },
  { id: 'p-venezuela', libelle: 'Venezuela – États-Unis', niveau: 'tension', point: [-66.5, 7.5], zoom: 4.2, mots: ['venezuela', 'caracas', 'maduro'] },
  { id: 'p-colombie', libelle: 'Colombie : guérillas et narcotrafic', niveau: 'tension', point: [-74, 4], zoom: 4.2, mots: ['colombi', 'catatumbo', '"eln"', '"farc"'] },
  { id: 'p-mexique', libelle: 'Mexique : cartels', niveau: 'tension', point: [-102, 23.5], zoom: 3.8, mots: ['sinaloa', 'cartel de', '"cjng"', 'narcotrafi'] },
  { id: 'p-groenland', libelle: 'Groenland – États-Unis', niveau: 'tension', point: [-42, 70], zoom: 2.8, mots: ['groenland', 'greenland', 'nuuk'] },
  { id: 'p-syrie', libelle: 'Syrie : transition armée', niveau: 'tension', point: [39.5, 35.6], zoom: 4.8, mots: ['syrie', 'syria', 'damas', 'damascus', 'soueida', 'sweida', 'alaouite', 'alawite'] },
  { id: 'p-irak', libelle: 'Irak : milices', niveau: 'tension', point: [44, 32.8], zoom: 4.5, mots: ['irak', 'iraq', 'bagdad', 'baghdad', 'erbil'] },
  { id: 'p-libye', libelle: 'Libye : pouvoirs rivaux', niveau: 'tension', point: [17, 27.5], zoom: 4, mots: ['libye', 'libya', 'tripoli', 'haftar', 'benghazi'] },
  { id: 'p-afpak', libelle: 'Afghanistan – Pakistan', niveau: 'guerre', point: [69.5, 33], zoom: 4.3, mots: ['taliban', 'afghan', 'kaboul', 'kabul', '"ttp"', 'waziristan', 'khyber', 'balouchistan', 'balochistan'] },
  { id: 'p-cachemire', libelle: 'Inde – Pakistan : Cachemire', niveau: 'tension', point: [75.5, 34.2], zoom: 5, mots: ['cachemire', 'kashmir', 'srinagar'] },
  { id: 'p-ethiopie', libelle: 'Éthiopie – Érythrée : Amhara, Tigray', niveau: 'tension', point: [39.5, 11.5], zoom: 4.5, mots: ['ethiopi', 'erythre', 'eritrea', 'amhara', 'tigray', 'fano', 'addis'] },
  { id: 'p-somalie', libelle: 'Somalie : shebab', niveau: 'guerre', point: [45.3, 3], zoom: 4.5, mots: ['somali', 'shebab', 'shabaab', 'mogadiscio', 'mogadishu', 'puntland'] },
  { id: 'p-soudan-sud', libelle: 'Soudan du Sud', niveau: 'tension', point: [31.5, 7], zoom: 4.8, mots: ['soudan du sud', 'south sudan', 'juba', 'machar'] },
  { id: 'p-nigeria', libelle: 'Nigeria, lac Tchad : djihadisme', niveau: 'guerre', point: [12.5, 11.5], zoom: 4.6, mots: ['nigeria', 'boko haram', 'iswap', 'borno', 'lac tchad', 'lake chad'] },
  { id: 'p-mozambique', libelle: 'Mozambique : Cabo Delgado', niveau: 'tension', point: [40, -12.5], zoom: 5, mots: ['cabo delgado', 'mozambi'] },
  { id: 'p-thai-cambodge', libelle: 'Thaïlande – Cambodge', niveau: 'tension', point: [103.5, 14.2], zoom: 5.3, mots: ['cambodg', 'cambodia', 'preah vihear', 'phnom penh'] },
];

export const zoneParId = (id: string): Zone | undefined => ZONES.find((z) => z.id === id);

/**
 * Accélération d'une zone : articles des dernières 24 h rapportés à la moyenne quotidienne
 * des 7 derniers jours. `null` tant que la semaine est trop maigre pour dire quoi que ce soit.
 */
export function acceleration(jour: number, semaine: number): number | null {
  if (semaine < 7) return null;
  return jour / (semaine / 7);
}
