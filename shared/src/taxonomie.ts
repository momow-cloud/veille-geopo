/**
 * Classement des articles par région et par thème, par mots-clés (FR + EN).
 *
 * Pas d'IA ici, volontairement : c'est gratuit, instantané, prévisible et ça ne
 * consomme pas le quota Gemini. Pour affiner, ajoute des mots-clés ci-dessous.
 *
 * Règles d'écriture des mots-clés :
 * - en minuscules et SANS accents (le texte est normalisé avant comparaison) ;
 * - `*` final = préfixe (« ukrain* » attrape ukraine, ukrainien, ukrainian…) ;
 * - les mots sont comparés en entier, « iran » n'attrape donc pas « irangate ».
 */
import type { Region, Theme } from './constantes.ts';

export { LIBELLES_REGIONS, LIBELLES_THEMES } from './constantes.ts';
import { replierAccents } from './texte.ts';

const MOTS_REGIONS: Record<Region, string[]> = {
  europe: [
    'europe*', 'union europeenne', 'ue', 'eu', 'bruxelles', 'brussels', 'commission europeenne',
    'european commission', 'otan', 'nato', 'france', 'francais*', 'french', 'paris', 'macron',
    'allemagne', 'german*', 'allemand*', 'berlin', 'merz', 'royaume-uni', 'uk', 'britanni*', 'british',
    'londres', 'london', 'italie', 'ital*', 'rome', 'espagne', 'espagnol*', 'spain', 'spanish',
    'madrid', 'pologne', 'polonais*', 'poland', 'polish', 'varsovie', 'warsaw', 'hongrie',
    'hongrois*', 'hungar*', 'orban', 'roumanie', 'roumain*', 'romania*', 'serbie', 'serb*',
    'kosovo', 'bosnie', 'bosnia*', 'balkans', 'grece', 'greece', 'grec*', 'greek', 'pays-bas',
    'netherlands', 'dutch', 'belgique', 'belgium', 'suede', 'sweden', 'swedish', 'finlande',
    'finland', 'finnish', 'norvege', 'norway', 'danemark', 'denmark', 'baltes', 'baltic',
    'estonie', 'estonia*', 'lettonie', 'latvia*', 'lituanie', 'lithuania*', 'moldavie', 'moldova',
    'slovaquie', 'slovakia', 'tchequie', 'czech', 'autriche', 'austria*', 'suisse',
    'switzerland', 'swiss', 'irlande', 'ireland', 'portugal', 'chypre', 'cyprus',
  ],
  'russie-eurasie': [
    'russie', 'russe', 'russes', 'russia', 'russian*', 'moscou', 'moscow', 'kremlin', 'poutine', 'putin', 'ukrain*', 'kyiv', 'kiev',
    'zelensky*', 'donbass', 'donbas', 'crimee', 'crimea', 'bielorussie', 'belarus*',
    'loukachenko', 'lukashenko', 'georgie', 'tbilissi', 'tbilisi', 'armenie',
    'armenia*', 'azerbaidjan', 'azerbaijan*', 'caucase', 'caucasus', 'kazakhstan', 'ouzbekistan',
    'uzbekistan', 'kirghizstan', 'kyrgyzstan', 'tadjikistan', 'tajikistan', 'turkmenistan',
    'asie centrale', 'central asia',
  ],
  'moyen-orient': [
    'moyen-orient', 'proche-orient', 'middle east', 'israel*', 'gaza', 'cisjordanie',
    'west bank', 'palestin*', 'hamas', 'hezbollah', 'liban', 'leban*', 'beyrouth', 'beirut',
    'syrie', 'syria*', 'damas', 'damascus', 'irak', 'iraq*', 'bagdad', 'baghdad', 'iran*',
    'teheran', 'tehran', 'arabie saoudite', 'saudi*', 'riyad', 'riyadh', 'emirats', 'emirati*',
    'uae', 'qatar*', 'doha', 'yemen*', 'houthi*', 'oman', 'koweit', 'kuwait', 'bahrein',
    'bahrain', 'jordanie', 'jordan', 'turquie', 'turkey', 'turkiye', 'turc', 'turque', 'turkish',
    'erdogan', 'ankara', 'kurde*', 'kurd*', 'netanyahou', 'netanyahu', 'golfe persique',
    'persian gulf',
  ],
  maghreb: [
    'maghreb', 'maroc', 'morocc*', 'marocain*', 'rabat', 'algerie', 'algeria*', 'algerien*',
    'alger', 'algiers', 'tunisie', 'tunisia*', 'tunisien*', 'tunis', 'libye', 'libya*', 'tripoli',
    'egypte', 'egypt*', 'le caire', 'cairo', 'sahara occidental', 'western sahara', 'mauritanie',
    'mauritania',
  ],
  afrique: [
    'afrique', 'africa*', 'sahel', 'mali', 'malien*', 'bamako', 'burkina', 'niger', 'niamey', 'tchad',
    'chad', 'soudan', 'sudan*', 'khartoum', 'ethiopie', 'ethiopia*', 'erythree', 'eritrea',
    'somalie', 'somalia*', 'kenya*', 'nigeria*', 'senegal*', 'dakar', 'cote d ivoire',
    'ivory coast', 'cameroun', 'cameroon', 'congo*', 'rdc', 'drc', 'kinshasa', 'rwanda*',
    'burundi', 'ouganda', 'uganda', 'tanzanie', 'tanzania', 'mozambique', 'angola',
    'afrique du sud', 'south africa*', 'zimbabwe', 'madagascar', 'centrafrique',
    'central african republic', 'gabon', 'ghana', 'guinee', 'guinea', 'togo', 'benin',
    'wagner', 'africa corps', 'union africaine', 'african union', 'cedeao', 'ecowas',
  ],
  'asie-est': [
    'chine', 'china', 'chinois*', 'chinese', 'pekin', 'beijing', 'xi jinping', 'taiwan*',
    'taipei', 'hong kong', 'xinjiang', 'tibet', 'japon', 'japan*', 'japonais*', 'tokyo',
    'coree', 'korea*', 'coreen*', 'seoul', 'pyongyang', 'kim jong*', 'mongolie', 'mongolia',
  ],
  'asie-sud': [
    'inde', 'india', 'indian', 'indians', 'indien*', 'new delhi', 'delhi', 'modi', 'pakistan*', 'islamabad',
    'afghanistan', 'afghan*', 'kaboul', 'kabul', 'taliban*', 'talibans', 'bangladesh*', 'sri lanka',
    'nepal', 'cachemire', 'kashmir', 'maldives',
  ],
  'asie-sud-est': [
    'asean', 'vietnam*', 'hanoi', 'philippin*', 'manille', 'manila', 'indonesi*', 'jakarta',
    'malaisie', 'malaysia*', 'singapour', 'singapore', 'thailand*', 'thailande', 'bangkok',
    'birmanie', 'myanmar', 'cambodge', 'cambodia', 'laos', 'mer de chine', 'south china sea',
  ],
  oceanie: [
    'australie', 'australia*', 'canberra', 'nouvelle-zelande', 'new zealand', 'pacifique sud',
    'south pacific', 'nouvelle-caledonie', 'new caledonia', 'papouasie', 'papua', 'fidji', 'fiji',
    'iles salomon', 'solomon islands', 'aukus', 'indo-pacifique', 'indo-pacific',
  ],
  'amerique-nord': [
    'etats-unis', 'etats unis', 'united states', 'us', 'americain*', 'american*', 'usa', 'u.s',
    'washington', 'maison blanche', 'white house', 'pentagone', 'pentagon', 'trump', 'congres',
    'congress', 'canada', 'canadien*', 'canadian*', 'ottawa', 'groenland', 'greenland',
  ],
  'amerique-latine': [
    'amerique latine', 'latin america*', 'mexique', 'mexico', 'mexic*', 'bresil', 'brazil*',
    'bresilien*', 'lula', 'argentin*', 'buenos aires', 'milei', 'venezuela*', 'maduro',
    'colombie', 'colombia*', 'cuba*', 'chili', 'chile*', 'perou', 'peru*', 'bolivie', 'bolivia*',
    'equateur', 'ecuador*', 'haiti*', 'nicaragua*', 'panama', 'guatemala', 'honduras',
    'salvador', 'uruguay', 'paraguay',
  ],
  poles: [
    'arctique', 'arctic', 'antarctique', 'antarctic*', 'pole nord', 'north pole', 'svalbard',
    'route maritime du nord', 'northern sea route',
  ],
};

const MOTS_THEMES: Record<Theme, string[]> = {
  'conflits-defense': [
    'guerre*', 'war', 'wars', 'conflit*', 'conflict*', 'armee*', 'army', 'militaire*',
    'military', 'frappe*', 'strike*', 'missile*', 'drone*', 'offensive*', 'bombard*', 'shelling',
    'troupes', 'troops', 'defense', 'defence', 'armement*', 'weapon*', 'arms',
    'cessez-le-feu', 'ceasefire', 'cease-fire', 'otan', 'nato', 'invasion', 'coup d etat', 'coup attempt',
    'putsch', 'milice*', 'militia*', 'rebelle*', 'rebel*', 'insurrection', 'insurgen*',
  ],
  diplomatie: [
    'diplomat*', 'negociation*', 'negotiat*', 'sommet', 'summit', 'accord*', 'agreement*',
    'traite', 'treaty', 'ambassad*', 'embass*', 'ministre des affaires etrangeres',
    'foreign minister', 'secretary of state', 'pourparlers', 'talks', 'mediation', 'mediat*',
    'g7', 'g20', 'brics', 'visite officielle', 'state visit', 'rapprochement', 'normalisation',
    'normalization',
  ],
  'economie-sanctions': [
    'sanction*', 'embargo', 'tarif*', 'tariff*', 'droits de douane', 'douane*', 'commerce',
    'trade', 'exportation*', 'exports', 'importations', 'imports', 'pib', 'gdp', 'inflation',
    'dette', 'debt', 'fmi', 'imf', 'banque mondiale', 'world bank', 'omc', 'wto', 'croissance',
    'recession', 'monnaie', 'currency', 'dollar', 'yuan', 'investissement*', 'investment*',
    'chaines d approvisionnement', 'supply chain*', 'semi-conducteur*', 'semiconductor*',
  ],
  'energie-ressources': [
    'energie', 'energy', 'petrole', 'oil', 'gaz', 'gas', 'gnl', 'lng', 'opep', 'opec',
    'pipeline', 'gazoduc', 'oleoduc', 'nord stream', 'electricite', 'electricity', 'charbon',
    'coal', 'uranium', 'lithium', 'terres rares', 'rare earth*', 'mineraux critiques',
    'critical minerals', 'cobalt', 'cuivre', 'copper', 'ble', 'wheat', 'cereales', 'grain',
  ],
  nucleaire: [
    'nucleaire', 'nuclear', 'atomique', 'atomic', 'aiea', 'iaea', 'enrichissement',
    'enrichment', 'ogive*', 'warhead*', 'dissuasion', 'deterrence', 'tnp', 'npt', 'new start',
  ],
  'tech-cyber-espace': [
    'cyber*', 'piratage', 'hack*', 'intelligence artificielle', 'artificial intelligence', 'ia',
    'ai', 'puce*', 'chip', 'chips', 'satellite*', 'spatial', 'space force', 'starlink', 'desinformation',
    'disinformation', 'ingerence*', 'interference', 'espionnage', 'espionage', 'surveillance',
    'cable sous-marin', 'undersea cable*', 'subsea cable*', 'quantique', 'quantum',
  ],
  climat: [
    'climat*', 'climate', 'cop2*', 'cop3*', 'rechauffement', 'warming', 'emissions', 'carbone',
    'carbon', 'secheresse', 'drought', 'inondation*', 'flood*', 'canicule', 'heatwave',
    'transition energetique', 'energy transition',
  ],
  migrations: [
    'migra*', 'refugie*', 'refugee*', 'asile', 'asylum', 'frontiere*', 'border*', 'exil*',
    'deplaces', 'deplacees', 'displaced', 'passeur*', 'smuggl*', 'frontex',
  ],
  'politique-interieure': [
    'election*', 'electoral*', 'scrutin', 'vote', 'votes', 'referendum', 'parlement',
    'parliament', 'gouvernement', 'government', 'premier ministre', 'prime minister',
    'opposition', 'manifestation*', 'protest*', 'coalition', 'destitution',
    'impeachment', 'constitution*', 'corruption', 'populis*', 'extreme droite', 'far right',
  ],
  'droit-onu': [
    'onu', 'un', 'nations unies', 'united nations', 'conseil de securite', 'security council',
    'cpi', 'icc', 'cij', 'icj', 'cour penale internationale', 'international criminal court',
    'cour internationale de justice', 'international court of justice', 'droit international',
    'international law', 'droits de l homme', 'human rights', 'crime* de guerre', 'war crime*',
    'genocide', 'humanitaire', 'humanitarian',
  ],
  terrorisme: [
    'terroris*', 'jihad*', 'djihad*', 'etat islamique', 'islamic state', 'isis', 'daech', 'daesh',
    'al-qaida', 'al-qaeda', 'al qaeda', 'attentat*', 'jnim', 'shebab', 'al-shabaab', 'boko haram',
  ],
};

function compiler(mots: string[]): RegExp {
  const morceaux = mots.map((mot) => {
    const prefixe = mot.endsWith('*');
    const base = replierAccents(prefixe ? mot.slice(0, -1) : mot)
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/[\s-]+/g, '[\\s-]+');
    return prefixe ? `${base}[a-z0-9]*` : base;
  });
  return new RegExp(`(?<![a-z0-9])(?:${morceaux.join('|')})(?![a-z0-9])`);
}

const REGEX_REGIONS = Object.entries(MOTS_REGIONS).map(
  ([cle, mots]) => [cle as Region, compiler(mots)] as const,
);
const REGEX_THEMES = Object.entries(MOTS_THEMES).map(
  ([cle, mots]) => [cle as Theme, compiler(mots)] as const,
);

/**
 * Les sigles courts et ambigus (UE, UN, IA, US…) ne sont fiables qu'en
 * majuscules dans le texte d'origine : « un » est d'abord un article.
 */
const SIGLES_SENSIBLES = new Set(['ue', 'eu', 'un', 'ia', 'ai', 'us', 'uk', 'usa', 'u.s', 'rdc', 'drc', 'cpi', 'cij']);

function nettoyerFauxPositifs(texteOriginal: string, texteReplie: string): string {
  // Remplace par des espaces les sigles en minuscules du texte d'origine,
  // pour qu'ils ne déclenchent rien. Les longueurs restent identiques.
  return texteReplie.replace(/[a-z.]+/g, (mot, index: number) => {
    if (!SIGLES_SENSIBLES.has(mot)) return mot;
    const original = texteOriginal.slice(index, index + mot.length);
    return original === original.toUpperCase() ? mot : ' '.repeat(mot.length);
  });
}

export interface Classement {
  regions: Region[];
  themes: Theme[];
}

export function classer(texte: string, regionsImposees: readonly Region[] = []): Classement {
  const replie = replierAccents(texte);
  const propre = replie.length === texte.length ? nettoyerFauxPositifs(texte, replie) : replie;
  const regions = new Set<Region>(regionsImposees);
  for (const [region, regex] of REGEX_REGIONS) if (regex.test(propre)) regions.add(region);
  const themes: Theme[] = [];
  for (const [theme, regex] of REGEX_THEMES) if (regex.test(propre)) themes.push(theme);
  return { regions: [...regions], themes };
}
