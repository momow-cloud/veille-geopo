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

/**
 * Lieux stratégiques : ce qui compte en géopolitique sans être (forcément) un conflit. Passages
 * maritimes, territoires convoités ou disputés, ressources. Un losange neutre sur le globe, jamais
 * éteint (un détroit reste stratégique même quand la presse se tait), les articles au clic.
 * Mêmes règles de mots que les points chauds (« kiel » seul est exclu : il attrape l’institut de Kiel). Liste choisie par Claude, puis complétée (17/11/2026) d’après les lieux
 * récurrents des synthèses mensuelles d’Axelle Degans sur Diploweb (sept. 2022 – oct. 2026). À revoir par MOH.
 */
export type GenreLieu = 'passage' | 'territoire' | 'ressource';

export interface LieuStrategique {
  id: string;
  libelle: string;
  genre: GenreLieu;
  /** Pourquoi il compte, en une ligne (affiché dans la fiche). */
  enjeu: string;
  point: [number, number];
  zoom: number;
  mots: string[];
}

export const LIEUX_STRATEGIQUES: LieuStrategique[] = [
  // Passages
  { id: 'l-ormuz', libelle: 'Détroit d’Ormuz', genre: 'passage', enjeu: 'un cinquième du pétrole mondial, levier iranien', point: [56.4, 26.5], zoom: 5.5, mots: ['ormuz', 'hormuz'] },
  { id: 'l-bab-el-mandeb', libelle: 'Bab el-Mandeb, Djibouti', genre: 'passage', enjeu: 'accès sud de la mer Rouge, bases étrangères à Djibouti', point: [43.3, 12.6], zoom: 5.5, mots: ['bab el-mandeb', 'bab al-mandab', 'djibouti', 'mer rouge', 'red sea'] },
  { id: 'l-suez', libelle: 'Canal de Suez', genre: 'passage', enjeu: 'Europe–Asie, recettes vitales pour l’Égypte', point: [32.4, 30.6], zoom: 5.5, mots: ['suez'] },
  { id: 'l-bosphore', libelle: 'Détroits turcs', genre: 'passage', enjeu: 'clé de la mer Noire, convention de Montreux', point: [29.1, 41.1], zoom: 5.5, mots: ['bosphore', 'bosporus', 'dardanelles', '"convention de montreux"', '"montreux convention"'] },
  { id: 'l-gibraltar', libelle: 'Détroit de Gibraltar', genre: 'passage', enjeu: 'Atlantique–Méditerranée, migrations, Ceuta et Melilla', point: [-5.6, 35.95], zoom: 5.5, mots: ['gibraltar', 'ceuta', 'melilla'] },
  { id: 'l-malacca', libelle: 'Détroit de Malacca', genre: 'passage', enjeu: 'le « dilemme de Malacca » chinois', point: [100.8, 2.8], zoom: 5, mots: ['malacca'] },
  { id: 'l-panama', libelle: 'Canal de Panama', genre: 'passage', enjeu: 'pressions américaines, ports contrôlés par des groupes chinois', point: [-79.7, 9.1], zoom: 5.5, mots: ['canal de panama', 'panama canal', '"panama"'] },
  { id: 'l-taiwan', libelle: 'Détroit de Taïwan', genre: 'passage', enjeu: 'route maritime majeure, semi-conducteurs (TSMC), verrou de la première chaîne d’îles', point: [119.6, 24.2], zoom: 5, mots: ['detroit de taiwan', 'taiwan strait', 'tsmc', 'premiere chaine', 'first island chain'] },
  { id: 'l-kiel', libelle: 'Canal de Kiel', genre: 'passage', enjeu: 'raccourci mer du Nord–Baltique, voie de renfort de l’OTAN vers la Baltique', point: [9.7, 54.2], zoom: 5.5, mots: ['canal de kiel', 'kiel canal', 'nord-ostsee'] },
  { id: 'l-arctique', libelle: 'Arctique, route du Nord', genre: 'passage', enjeu: 'nouvelles routes, Russie, Chine « quasi arctique »', point: [100, 77], zoom: 2.6, mots: ['arctique', 'arctic', 'route maritime du nord', 'northern sea route', 'svalbard'] },
  { id: 'l-bering', libelle: 'Détroit de Béring', genre: 'passage', enjeu: 'Russie et États-Unis à 4 km (îles Diomède), porte pacifique de l’Arctique', point: [-169, 65.8], zoom: 5, mots: ['bering', 'diomede'] },
  { id: 'l-mer-noire', libelle: 'Mer Noire', genre: 'passage', enjeu: 'céréales ukrainiennes, flotte russe, régime de Montreux', point: [34, 43.3], zoom: 4.5, mots: ['mer noire', 'black sea', 'corridor cerealier', 'grain corridor'] },
  { id: 'l-baltique', libelle: 'Mer Baltique', genre: 'passage', enjeu: 'câbles et gazoducs sabotés, flotte fantôme russe', point: [18.5, 58.5], zoom: 4.5, mots: ['mer baltique', 'baltic sea', 'nord stream', 'gotland', 'flotte fantome', 'shadow fleet'] },
  { id: 'l-lampedusa', libelle: 'Lampedusa, Méditerranée centrale', genre: 'passage', enjeu: 'première route migratoire vers l’Europe', point: [12.6, 35.5], zoom: 5.5, mots: ['lampedusa', 'mediterranee centrale', 'central mediterranean'] },
  { id: 'l-bonne-esperance', libelle: 'Cap de Bonne-Espérance', genre: 'passage', enjeu: 'le détour des navires qui évitent la mer Rouge', point: [18.5, -34.6], zoom: 5, mots: ['bonne-esperance', 'bonne esperance', 'good hope'] },
  { id: 'l-golfe-guinee', libelle: 'Golfe de Guinée', genre: 'passage', enjeu: 'piraterie, pétrole, djihadisme qui descend vers les côtes', point: [3, 3], zoom: 4.3, mots: ['golfe de guinee', 'gulf of guinea'] },
  { id: 'l-gwadar', libelle: 'Gwadar, corridor Chine–Pakistan', genre: 'passage', enjeu: 'port chinois sur la mer d’Oman, routes de la soie', point: [62.3, 25.1], zoom: 5, mots: ['gwadar', '"cpec"', 'corridor economique chine-pakistan', 'china-pakistan economic corridor'] },
  // Territoires convoités ou disputés
  { id: 'l-mer-chine', libelle: 'Mer de Chine méridionale', genre: 'territoire', enjeu: 'Spratleys, Paracels, Scarborough : Chine contre Philippines et Vietnam', point: [114, 11], zoom: 4, mots: ['mer de chine meridionale', 'south china sea', 'spratley', 'spratly', 'paracel', 'scarborough', '"second thomas"'] },
  { id: 'l-senkaku', libelle: 'Senkaku / Diaoyu', genre: 'territoire', enjeu: 'Chine–Japon, à 170 km de Taïwan', point: [123.5, 25.75], zoom: 5.5, mots: ['senkaku', 'diaoyu'] },
  { id: 'l-kaliningrad', libelle: 'Kaliningrad, Suwałki', genre: 'territoire', enjeu: 'enclave russe, corridor de l’OTAN vers les pays baltes', point: [21.5, 54.7], zoom: 5.5, mots: ['kaliningrad', 'suwalki'] },
  { id: 'l-zanguezour', libelle: 'Haut-Karabakh, Zanguezour', genre: 'territoire', enjeu: 'Karabakh repris par Bakou, corridor vers le Nakhitchevan (« route Trump »)', point: [46.2, 39.2], zoom: 5.5, mots: ['karabakh', 'karabagh', 'zanguezour', 'zangezur', '"tripp"', 'route trump', 'trump route', 'nakhitchevan', 'nakhchivan'] },
  { id: 'l-sahara-occidental', libelle: 'Sahara occidental', genre: 'territoire', enjeu: 'Maroc–Algérie, Polisario', point: [-13, 24.5], zoom: 4.5, mots: ['sahara occidental', 'western sahara', 'polisario'] },
  { id: 'l-chagos', libelle: 'Chagos, Diego Garcia', genre: 'territoire', enjeu: 'base américaine, souveraineté mauricienne', point: [72.4, -7.3], zoom: 5, mots: ['chagos', 'diego garcia'] },
  { id: 'l-nouvelle-caledonie', libelle: 'Nouvelle-Calédonie', genre: 'territoire', enjeu: 'statut, nickel, présence française dans le Pacifique', point: [165.5, -21.3], zoom: 5, mots: ['nouvelle-caledonie', 'new caledonia', 'kanak', 'noumea', 'bougival'] },
  { id: 'l-med-orientale', libelle: 'Chypre, Méditerranée orientale', genre: 'territoire', enjeu: 'île divisée, gaz du Levant, ZEE disputées entre Grèce et Turquie', point: [33.2, 35.1], zoom: 5, mots: ['chypre', 'cyprus', 'nicosie', 'nicosia', 'mediterranee orientale', 'eastern mediterranean'] },
  { id: 'l-kosovo', libelle: 'Kosovo', genre: 'territoire', enjeu: 'nord serbe, Mitrovica, reconnaissance, élargissement de l’UE', point: [20.9, 42.6], zoom: 5.5, mots: ['kosovo', 'mitrovica', 'pristina'] },
  { id: 'l-transnistrie', libelle: 'Transnistrie', genre: 'territoire', enjeu: 'sécession prorusse, garnison russe, gaz', point: [29.5, 47.2], zoom: 5.5, mots: ['transnistri', 'tiraspol'] },
  { id: 'l-irlande-nord', libelle: 'Irlande du Nord', genre: 'territoire', enjeu: 'frontière post-Brexit, tensions communautaires', point: [-6.7, 54.6], zoom: 5.5, mots: ['irlande du nord', 'northern ireland', 'ulster', 'belfast', 'cadre de windsor', 'windsor framework'] },
  { id: 'l-essequibo', libelle: 'Essequibo', genre: 'territoire', enjeu: 'le Venezuela revendique les deux tiers du Guyana, pétrole offshore', point: [-59.5, 6], zoom: 5, mots: ['essequibo', '"guyana"'] },
  { id: 'l-kouriles', libelle: 'Kouriles, Sakhaline', genre: 'territoire', enjeu: 'Russie–Japon, sans traité de paix depuis 1945', point: [147, 45], zoom: 4.5, mots: ['kouriles', 'kuril', 'sakhaline', 'sakhalin', 'territoires du nord'] },
  { id: 'l-hong-kong', libelle: 'Hong Kong', genre: 'territoire', enjeu: 'reprise en main par Pékin, place financière', point: [114.2, 22.3], zoom: 5.5, mots: ['hong kong', 'hongkong'] },
  { id: 'l-tibet', libelle: 'Tibet', genre: 'territoire', enjeu: 'château d’eau de l’Asie, frontière indienne, succession du dalaï-lama', point: [88, 31.5], zoom: 4.3, mots: ['tibet', 'dalai', 'lhassa', 'lhasa', 'yarlung'] },
  { id: 'l-xinjiang', libelle: 'Xinjiang', genre: 'territoire', enjeu: 'Ouïghours, porte chinoise des routes de la soie', point: [85, 41.5], zoom: 4.3, mots: ['xinjiang', 'ouighour', 'uyghur', 'uighur', 'urumqi', 'ouroumtsi'] },
  { id: 'l-mayotte', libelle: 'Mayotte', genre: 'territoire', enjeu: 'revendication comorienne, pression migratoire', point: [45.15, -12.8], zoom: 6, mots: ['mayotte'] },
  // Ressources
  { id: 'l-gerd', libelle: 'Barrage de la Renaissance', genre: 'ressource', enjeu: 'le Nil : Éthiopie contre Égypte et Soudan', point: [35.1, 11.2], zoom: 5, mots: ['barrage de la renaissance', 'grand ethiopian renaissance', 'renaissance dam', '"gerd"'] },
  { id: 'l-caspienne', libelle: 'Mer Caspienne', genre: 'ressource', enjeu: 'hydrocarbures, corridor médian Chine–Europe', point: [51, 41.5], zoom: 4.3, mots: ['caspienne', 'caspian', 'corridor median', 'middle corridor'] },
  { id: 'l-lithium', libelle: 'Triangle du lithium', genre: 'ressource', enjeu: 'Chili, Argentine, Bolivie : la moitié des réserves', point: [-67.5, -23], zoom: 4.3, mots: ['triangle du lithium', 'lithium triangle', 'atacama', 'salar de'] },
  { id: 'l-katanga', libelle: 'Katanga : cuivre et cobalt', genre: 'ressource', enjeu: 'minerais de la transition, Chine contre États-Unis', point: [25.5, -10.7], zoom: 5, mots: ['katanga', 'kolwezi', 'lubumbashi', 'cobalt', 'copperbelt'] },
  { id: 'l-simandou', libelle: 'Simandou', genre: 'ressource', enjeu: 'le plus grand gisement de fer inexploité, capitaux chinois', point: [-8.9, 8.6], zoom: 5.5, mots: ['simandou'] },
  { id: 'l-ferghana', libelle: 'Vallée de Ferghana', genre: 'ressource', enjeu: 'eau et frontières entre Ouzbékistan, Kirghizstan, Tadjikistan', point: [71.5, 40.8], zoom: 5.5, mots: ['ferghana', 'fergana', 'batken', 'isfara'] },
  { id: 'l-grands-fonds', libelle: 'Grands fonds, Clarion-Clipperton', genre: 'ressource', enjeu: 'nodules polymétalliques, exploitation minière des fonds marins', point: [-130, 12], zoom: 3.5, mots: ['clarion', 'nodules', 'grands fonds', 'fonds marins', 'deep sea mining', 'deep-sea mining', 'seabed mining'] },
];

export const LIBELLE_GENRE: Record<GenreLieu, string> = { passage: 'Passage', territoire: 'Territoire convoité', ressource: 'Ressource' };

export const zoneParId =(id: string): Zone | undefined => ZONES.find((z) => z.id === id);

/**
 * Accélération d'une zone : articles des dernières 24 h rapportés à la moyenne quotidienne
 * des 7 derniers jours. `null` tant que la semaine est trop maigre pour dire quoi que ce soit.
 */
export function acceleration(jour: number, semaine: number): number | null {
  if (semaine < 7) return null;
  return jour / (semaine / 7);
}
