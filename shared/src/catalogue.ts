/**
 * Catalogue de cibles : des sujets prêts à viser (pays, géoéconomie, énergie, climat…).
 *
 * Sans dépendance : le front l'importe via « @veille/shared/catalogue ».
 *
 * Une cible vise soit une colonne du classement (régions, thèmes), soit des mots-clés cherchés
 * dans le titre et l'extrait (au moins un des mots). Mots-clés, syntaxe de la recherche :
 * - un mot seul est un préfixe (« sanction » attrape sanctions, sanctionné) ;
 * - entre guillemets, le mot exact (« "inde" » n'attrape pas « indépendance ») ;
 * - plusieurs mots = l'expression exacte (« droits de douane »).
 * Accents indifférents. Toujours FR + EN : la moitié des sources est anglophone.
 */
import { LIBELLES_REGIONS, LIBELLES_THEMES, REGIONS, THEMES } from './constantes.ts';
import { replierAccents } from './texte.ts';

export const FAMILLES = [
  { id: 'fronts', libelle: 'Grands dossiers en cours' },
  { id: 'regions', libelle: 'Régions' },
  { id: 'pays', libelle: 'Pays' },
  { id: 'organisations', libelle: 'Organisations' },
  { id: 'geoeconomie', libelle: 'Géoéconomie' },
  { id: 'energie', libelle: 'Énergie & ressources' },
  { id: 'ecologie', libelle: 'Écologie & climat' },
  { id: 'securite', libelle: 'Sécurité & puissance' },
  { id: 'tech', libelle: 'Tech & normes' },
  { id: 'themes', libelle: 'Thèmes du classement' },
  { id: 'perso', libelle: 'Mes cibles' },
] as const;
export type Famille = (typeof FAMILLES)[number]['id'];

export interface Cible {
  id: string;
  famille: Famille;
  libelle: string;
  /** Au moins un de ces mots-clés (titre + extrait). */
  mots?: string[];
  /** Ou une région / un thème du classement. */
  region?: string;
  theme?: string;
  /** Grands dossiers : depuis quand l'affaire dure (affiché tel quel, ex. « février 2022 »). */
  depuis?: string;
}

const m = (famille: Famille, id: string, libelle: string, mots: string[]): Cible => ({ id, famille, libelle, mots });

/**
 * Grands dossiers en cours : les guerres et rivalités structurantes qui durent.
 * Mots-clés précis (lieux, acteurs), pas de termes génériques seuls. À tenir à jour à la main.
 */
const f = (id: string, libelle: string, depuis: string, mots: string[]): Cible => ({ id, famille: 'fronts', libelle, depuis, mots });

export const FRONTS: Cible[] = [
  f('f-ukraine', 'Guerre en Ukraine', 'février 2022', ['ukrain', 'kyiv', 'kiev', 'zelensk', 'donbas', 'zaporij', 'zaporizh']),
  f('f-gaza', 'Gaza et Proche-Orient', 'octobre 2023', ['gaza', 'hamas', 'cisjordanie', 'west bank', 'hezbollah', 'netanyahou', 'netanyahu']),
  f('f-iran', 'Iran : nucléaire, Golfe, Houthis', '2018', ['"iran"', 'iranien', 'iranian', 'teheran', 'tehran', 'ormuz', 'hormuz', 'houthi']),
  f('f-chine-usa', 'Chine – États-Unis : commerce et technologies', '2018', ['semi-conducteur', 'semiconductor', 'chipmaker', 'export control', 'controle des exportations', 'terres rares', 'rare earth', 'guerre commerciale', 'trade war']),
  f('f-taiwan', 'Taïwan et mer de Chine', '2022', ['taiwan', 'taipei', 'mer de chine', 'south china sea', 'spratly', 'scarborough']),
  f('f-russie-otan', 'Russie – OTAN : réarmement, guerre hybride', '2022', ['otan', '"nato"', 'rearmement', 'rearmament', 'flotte fantome', 'shadow fleet', 'guerre hybride', 'hybrid warfare']),
  f('f-soudan', 'Guerre au Soudan', 'avril 2023', ['soudan', 'sudan', 'darfour', 'darfur', 'fasher', 'forces de soutien rapide', 'rapid support forces']),
  f('f-rdc', 'Est de la RDC : M23 et Rwanda', '2021', ['"rdc"', '"drc"', 'kivu', 'goma', '"m23"', 'kinshasa']),
  f('f-sahel', 'Sahel : juntes et djihadisme', '2012', ['sahel', '"mali"', 'malien', 'burkina', '"niger"', 'bamako', 'ouagadougou', 'niamey', 'africa corps']),
  f('f-coree-nord', 'Corée du Nord : missiles et nucléaire', '2006', ['coree du nord', 'north korea', 'nord-coreen', 'north korean', 'pyongyang', 'kim jong']),
  f('f-birmanie', 'Birmanie : guerre civile', 'février 2021', ['birmanie', 'myanmar', 'junte birmane', 'naypyidaw']),
];

export const CATALOGUE: Cible[] = [
  ...FRONTS,
  ...REGIONS.map((r) => ({ id: `r-${r}`, famille: 'regions' as const, libelle: LIBELLES_REGIONS[r], region: r })),

  m('pays', 'etats-unis', 'États-Unis', ['etats-unis', 'americain', 'washington', 'maison blanche', 'white house', 'trump', 'pentagon', 'pentagone', 'united states']),
  m('pays', 'chine', 'Chine', ['chine', 'chinois', 'china', 'chinese', 'pekin', 'beijing', 'xi jinping']),
  m('pays', 'russie', 'Russie', ['russie', 'russe', 'russia', 'russian', 'kremlin', 'poutine', 'putin', 'moscou', 'moscow']),
  m('pays', 'ukraine', 'Ukraine', ['ukrain', 'kyiv', 'kiev', 'zelensky']),
  m('pays', 'israel', 'Israël & Palestine', ['israel', 'gaza', 'cisjordanie', 'west bank', 'palestin', 'hamas', 'netanyahou', 'netanyahu']),
  m('pays', 'iran', 'Iran', ['"iran"', 'iranien', 'iranian', 'teheran', 'tehran', 'khamenei']),
  m('pays', 'turquie', 'Turquie', ['turquie', 'turkey', 'turkiye', 'turc', 'turque', 'turkish', 'erdogan', 'ankara']),
  m('pays', 'golfe', 'Monarchies du Golfe', ['arabie saoudite', 'saudi', 'riyad', 'riyadh', 'emirats', 'emirati', '"uae"', 'qatar', 'doha', 'koweit', 'kuwait', 'oman', 'bahrein', 'bahrain']),
  m('pays', 'egypte', 'Égypte', ['egypte', 'egypt', 'le caire', 'cairo', '"sissi"', '"sisi"']),
  m('pays', 'maghreb', 'Algérie & Maroc', ['algerie', 'algeria', 'algerien', 'maroc', 'morocc', 'marocain', 'sahara occidental', 'western sahara', 'tebboune']),
  m('pays', 'inde', 'Inde', ['"inde"', '"india"', 'indien', 'indian', 'new delhi', 'modi']),
  m('pays', 'pakistan', 'Pakistan & Afghanistan', ['pakistan', 'islamabad', 'afghanistan', 'afghan', 'taliban', 'kaboul', 'kabul']),
  m('pays', 'japon', 'Japon', ['japon', 'japan', 'japonais', 'japanese', 'tokyo']),
  m('pays', 'corees', 'Corées', ['coree', 'korea', 'coreen', 'korean', 'seoul', 'pyongyang', 'kim jong']),
  m('pays', 'taiwan', 'Taïwan', ['taiwan', 'taipei', 'lai ching-te', 'detroit de taiwan', 'taiwan strait']),
  m('pays', 'asean', 'Asie du Sud-Est', ['vietnam', 'philippin', 'indonesi', 'malaisie', 'malaysia', 'singapour', 'singapore', 'thailand', 'thailande', 'birmanie', 'myanmar', 'cambodge', 'cambodia']),
  m('pays', 'australie', 'Australie & Pacifique', ['australi', 'canberra', 'nouvelle-zelande', 'new zealand', 'pacifique sud', 'south pacific', 'nouvelle-caledonie', 'new caledonia', 'aukus']),
  m('pays', 'bresil', 'Brésil', ['bresil', 'brazil', 'bresilien', 'brazilian', 'lula', 'brasilia']),
  m('pays', 'mexique', 'Mexique', ['mexique', 'mexico', 'mexicain', 'mexican', 'sheinbaum']),
  m('pays', 'venezuela', 'Venezuela & Caraïbes', ['venezuela', 'maduro', 'caracas', 'cuba', 'cubain', 'cuban', 'haiti', 'haitien', 'haitian']),
  m('pays', 'argentine', 'Argentine & Cône Sud', ['argentin', 'milei', 'buenos aires', '"chili"', '"chile"', 'paraguay', 'uruguay']),
  m('pays', 'sahel', 'Sahel', ['sahel', '"mali"', 'malien', 'burkina', '"niger"', 'nigerien', 'tchad', '"chad"', 'africa corps', 'wagner', '"aes"']),
  m('pays', 'rdc', 'RDC & Grands Lacs', ['"rdc"', '"drc"', 'congo', 'kinshasa', 'rwanda', 'm23', 'burundi', 'ouganda', 'uganda', 'goma']),
  m('pays', 'corne', 'Corne de l’Afrique & Soudan', ['soudan', 'sudan', 'ethiopie', 'ethiopia', 'somalie', 'somalia', 'erythree', 'eritrea', 'djibouti', 'khartoum']),
  m('pays', 'nigeria', 'Nigeria & Afrique de l’Ouest', ['nigeria', 'abuja', 'senegal', 'cote d ivoire', 'ivory coast', 'ghana', 'cedeao', 'ecowas']),
  m('pays', 'afrique-sud', 'Afrique du Sud', ['afrique du sud', 'south africa', 'pretoria', 'ramaphosa', 'johannesburg']),
  m('pays', 'france', 'France', ['france', 'francais', 'french', 'macron', 'elysee', 'quai d orsay']),
  m('pays', 'allemagne', 'Allemagne', ['allemagne', 'allemand', 'germany', 'german', 'berlin', 'merz', 'bundeswehr']),
  m('pays', 'royaume-uni', 'Royaume-Uni', ['royaume-uni', '"uk"', 'britanni', 'british', 'londres', 'london', 'starmer', 'brexit']),
  m('pays', 'europe-centrale', 'Europe centrale & Balkans', ['pologne', 'poland', 'polish', 'hongrie', 'hungar', 'orban', 'slovaquie', 'slovakia', 'tchequie', 'czech', 'serbie', 'serbia', 'kosovo', 'bosnie', 'bosnia', 'balkans', 'roumanie', 'romania', 'moldavie', 'moldova']),
  m('pays', 'caucase', 'Caucase & Asie centrale', ['georgie', 'georgia', 'armenie', 'armenia', 'azerbaidjan', 'azerbaijan', 'caucase', 'caucasus', 'kazakhstan', 'ouzbekistan', 'uzbekistan', 'asie centrale', 'central asia']),

  m('organisations', 'ue', 'Union européenne', ['union europeenne', 'european union', 'commission europeenne', 'european commission', 'bruxelles', 'brussels', 'von der leyen', 'parlement europeen', 'european parliament', '"ue"', ]),
  m('organisations', 'otan', 'OTAN', ['otan', 'nato', 'rutte', 'alliance atlantique', 'atlantic alliance']),
  m('organisations', 'onu', 'ONU & Conseil de sécurité', ['"onu"', 'nations unies', 'united nations', 'conseil de securite', 'security council', 'guterres']),
  m('organisations', 'brics', 'BRICS & Sud global', ['brics', 'sud global', 'global south', 'organisation de cooperation de shanghai', 'shanghai cooperation', '"ocs"', '"sco"']),
  m('organisations', 'g7', 'G7 & G20', ['"g7"', '"g20"']),
  m('organisations', 'opep', 'OPEP+', ['opep', 'opec']),
  m('organisations', 'fmi', 'FMI & Banque mondiale', ['"fmi"', '"imf"', 'fonds monetaire', 'monetary fund', 'banque mondiale', 'world bank']),
  m('organisations', 'omc', 'OMC', ['"omc"', '"wto"', 'organisation mondiale du commerce', 'world trade organization']),
  m('organisations', 'ua', 'Union africaine', ['union africaine', 'african union']),
  m('organisations', 'cpi', 'CPI & justice internationale', ['cour penale internationale', 'international criminal court', '"cpi"', '"icc"', 'cour internationale de justice', 'international court of justice', '"cij"', '"icj"']),

  m('geoeconomie', 'commerce', 'Commerce & droits de douane', ['droits de douane', 'tarif', 'tariff', 'guerre commerciale', 'trade war', 'accord commercial', 'trade deal', 'trade agreement', 'libre-echange', 'free trade', 'protectionnis', 'mercosur', 'exportation', 'export', 'importation']),
  m('geoeconomie', 'sanctions', 'Sanctions & contrôle des exports', ['sanction', 'embargo', 'gel des avoirs', 'asset freeze', 'controle des exportations', 'export control', 'liste noire', 'blacklist', 'entity list', 'ofac']),
  m('geoeconomie', 'monnaies', 'Monnaies & dollar', ['dollar', 'dedollaris', 'de-dollar', '"yuan"', 'renminbi', '"euro"', '"yen"', 'devise', 'currency', 'taux de change', 'exchange rate', 'monnaie numerique', 'digital currency', 'swift']),
  m('geoeconomie', 'dette', 'Dette & finance', ['dette', 'debt', 'obligations souveraines', 'sovereign bond', 'defaut de paiement', '"default"', 'restructuration', 'bond market', 'marche obligataire', 'agence de notation', 'credit rating']),
  m('geoeconomie', 'banques-centrales', 'Banques centrales & inflation', ['banque centrale', 'central bank', 'reserve federale', 'federal reserve', '"fed"', '"bce"', '"ecb"', 'taux directeur', 'interest rate', 'inflation']),
  m('geoeconomie', 'semi-conducteurs', 'Semi-conducteurs', ['semi-conducteur', 'semiconductor', 'semiconducteur', '"puce"', '"puces"', '"chip"', '"chips"', 'nvidia', 'tsmc', 'asml', 'samsung electronics', 'fonderie']),
  m('geoeconomie', 'minerais', 'Terres rares & minerais critiques', ['terres rares', 'rare earth', 'minerais critiques', 'critical minerals', 'lithium', 'cobalt', 'nickel', 'cuivre', 'copper', 'graphite', 'gallium', 'germanium', 'uranium', 'mines', 'mining']),
  m('geoeconomie', 'chaines', 'Chaînes d’approvisionnement', ['chaine d approvisionnement', 'chaines d approvisionnement', 'supply chain', 'relocalisation', 'reshoring', 'friend-shoring', 'friendshoring', 'derisking', 'de-risking', 'decouplage', 'decoupling', 'penurie', 'shortage']),
  m('geoeconomie', 'maritime', 'Routes maritimes & détroits', ['detroit', 'strait', 'canal de suez', 'suez canal', 'canal de panama', 'panama canal', 'ormuz', 'hormuz', 'bab el-mandeb', 'mer rouge', 'red sea', 'malacca', 'fret maritime', 'shipping', 'porte-conteneurs', 'container ship', 'flotte fantome', 'shadow fleet']),
  m('geoeconomie', 'investissements', 'Investissements & routes de la soie', ['investissement', 'investment', 'routes de la soie', 'belt and road', 'nouvelles routes', 'fonds souverain', 'sovereign wealth', 'rachat', 'acquisition', 'filtrage des investissements', 'investment screening', 'cfius']),
  m('geoeconomie', 'politique-industrielle', 'Politique industrielle & subventions', ['politique industrielle', 'industrial policy', 'subvention', 'subsid', 'aides d etat', 'state aid', 'chips act', 'inflation reduction act', 'souverainete economique', 'economic security', 'securite economique']),
  m('geoeconomie', 'croissance', 'Croissance & conjoncture', ['croissance', 'economic growth', '"pib"', '"gdp"', 'recession', 'conjoncture', 'chomage', 'unemployment', 'marches financiers', 'stock market', 'bourse']),
  m('geoeconomie', 'aide', 'Aide au développement', ['aide au developpement', 'development aid', 'aide publique', 'foreign aid', 'usaid', 'aide humanitaire', 'humanitarian aid', 'bailleur', 'donor']),

  m('energie', 'petrole', 'Pétrole', ['petrole', '"oil"', 'brent', 'baril', 'barrel', 'crude', '"brut"', 'raffinerie', 'refinery', 'oleoduc', 'pipeline']),
  m('energie', 'gaz', 'Gaz & GNL', ['"gaz"', '"gas"', '"gnl"', '"lng"', 'gazoduc', 'gazprom', 'gaz naturel', 'natural gas']),
  m('energie', 'nucleaire-civil', 'Nucléaire civil', ['centrale nucleaire', 'nuclear plant', 'nuclear power', 'reacteur', 'reactor', '"edf"', 'rosatom', 'aiea', 'iaea', '"smr"', 'enrichissement', 'enrichment']),
  m('energie', 'renouvelables', 'Renouvelables & électricité', ['renouvelable', 'renewable', 'solaire', 'solar', 'eolien', 'wind power', 'wind farm', 'hydrogene', 'hydrogen', 'reseau electrique', 'power grid', 'electricite', 'electricity', 'batterie', 'battery']),
  m('energie', 'eau', 'Eau', ['ressources en eau', 'water', 'barrage', '"dam"', 'fleuve', 'secheresse', 'drought', '"nil"', '"nile"', 'mekong', '"indus"', 'stress hydrique', 'water stress']),
  m('energie', 'alimentation', 'Alimentation & agriculture', ['"ble"', 'wheat', 'cereale', 'grain', 'engrais', 'fertili', 'securite alimentaire', 'food security', 'famine', 'faim', 'hunger', 'agricult', '"riz"', '"rice"', 'soja', '"soybean"']),
  m('energie', 'peche-mers', 'Pêche & fonds marins', ['peche', 'fishing', 'fisheries', 'fonds marins', 'seabed', 'deep sea', 'grands fonds', 'zone economique exclusive', 'exclusive economic zone', '"zee"']),

  m('ecologie', 'cop', 'Négociations climat (COP)', ['"cop30"', '"cop31"', '"cop"', 'ccnucc', 'unfccc', 'accord de paris', 'paris agreement', 'negociations climatiques', 'climate talks', 'finance climat', 'climate finance']),
  m('ecologie', 'transition', 'Transition & décarbonation', ['transition energetique', 'energy transition', 'decarbon', 'neutralite carbone', 'net zero', 'net-zero', 'marche carbone', 'carbon market', 'taxe carbone', 'carbon tax', 'mecanisme d ajustement carbone', 'cbam', 'emissions']),
  m('ecologie', 'rechauffement', 'Réchauffement & catastrophes', ['rechauffement', 'global warming', 'climate change', 'changement climatique', 'canicule', 'heatwave', 'inondation', 'flood', 'cyclone', 'ouragan', 'hurricane', 'typhon', 'typhoon', 'incendie', 'wildfire', 'catastrophe naturelle']),
  m('ecologie', 'biodiversite', 'Biodiversité & forêts', ['biodiversite', 'biodiversity', 'deforestation', 'foret', 'forest', 'amazonie', 'amazon rainforest', 'oceans', 'pollution', 'plastique', 'plastic']),
  m('ecologie', 'arctique', 'Arctique & pôles', ['arctique', 'arctic', 'groenland', 'greenland', 'antarctique', 'antarctica', 'route du nord', 'northern sea route', 'banquise', 'sea ice']),
  m('ecologie', 'climat-securite', 'Climat & sécurité', ['refugies climatiques', 'climate refugees', 'migrations climatiques', 'climate migration', 'climat et securite', 'climate security']),

  m('securite', 'defense', 'Défense & armement', ['defense', 'armee', 'military', 'militaire', 'armement', 'arms', 'weapons', 'budget de defense', 'defense spending', 'industrie de defense', 'defence industry', 'missile', 'drone', '"tank"', '"tanks"', 'munitions']),
  m('securite', 'nucleaire-militaire', 'Nucléaire militaire & prolifération', ['arme nucleaire', 'nuclear weapon', 'dissuasion', 'deterrence', 'proliferation', 'tnp', '"npt"', 'ogive', 'warhead', 'essai nucleaire', 'nuclear test', 'new start']),
  m('securite', 'cyber', 'Cyber & guerre informationnelle', ['cyber', 'piratage', 'hack', 'rancongiciel', 'ransomware', 'desinformation', 'disinformation', 'ingerence', 'interference', 'propagande', 'propaganda', 'influence']),
  m('securite', 'espace', 'Espace', ['spatial', 'space', 'satellite', 'starlink', 'orbite', 'orbit', 'lanceur', 'launcher', 'nasa', '"esa"', 'spacex']),
  m('securite', 'renseignement', 'Renseignement', ['renseignement', 'intelligence', 'espion', 'spy', 'espionnage', '"cia"', 'mossad', '"dgse"', '"fsb"', '"mi6"']),
  m('securite', 'terrorisme', 'Terrorisme & djihadisme', ['terroris', 'djihad', 'jihad', 'etat islamique', 'islamic state', 'daech', '"isis"', 'al-qaida', 'al qaeda', 'attentat', 'jnim']),
  m('securite', 'migrations', 'Migrations & frontières', ['migrant', 'migration', 'refugie', 'refugee', 'asile', 'asylum', 'frontiere', 'border', 'expulsion', 'deportation']),
  m('securite', 'paix', 'Cessez-le-feu & négociations de paix', ['cessez-le-feu', 'ceasefire', 'cease-fire', 'treve', 'truce', 'negociations de paix', 'peace talks', 'accord de paix', 'peace deal', 'mediation']),

  m('tech', 'ia', 'Intelligence artificielle', ['intelligence artificielle', 'artificial intelligence', '"ia"', 'openai', 'anthropic', 'deepseek', 'data center', 'centre de donnees']),
  m('tech', 'telecoms', 'Télécoms, 5G & câbles', ['5g', '6g', 'huawei', 'telecom', 'cable sous-marin', 'undersea cable', 'submarine cable']),
  m('tech', 'plateformes', 'Plateformes & données', ['tiktok', '"meta"', 'google', '"apple"', '"amazon"', 'microsoft', 'musk', 'donnees personnelles', 'personal data', '"dma"', '"dsa"', 'regulation numerique', 'big tech']),
  m('tech', 'normes', 'Normes & gouvernance technologique', ['normes', 'gouvernance de l internet', 'internet governance', 'souverainete numerique', 'digital sovereignty', 'reglement', 'regulation']),

  ...THEMES.map((t) => ({ id: `t-${t}`, famille: 'themes' as const, libelle: LIBELLES_THEMES[t], theme: t })),
];

/** Filtres d'API d'une sélection : OU dans une même famille, ET entre familles. */
export function filtresSelection(cibles: Cible[]): { regions: string[]; themes: string[]; mots: string[][] } {
  const regions = cibles.flatMap((c) => (c.region ? [c.region] : []));
  const themes = cibles.flatMap((c) => (c.theme ? [c.theme] : []));
  const parFamille = new Map<string, string[]>();
  for (const c of cibles) {
    if (!c.mots?.length) continue;
    parFamille.set(c.famille, [...(parFamille.get(c.famille) ?? []), ...c.mots]);
  }
  return { regions, themes, mots: [...parFamille.values()] };
}

const jetons = (texte: string) => replierAccents(texte).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * Le texte contient-il au moins un des mots-clés ? Même règle que la recherche plein texte
 * du Worker : un mot seul est un préfixe, entre guillemets ou à plusieurs mots il est exact.
 */
export function correspondMots(texte: string, mots: string[]): boolean {
  const t = jetons(texte);
  return mots.some((m) => {
    const exact = m.includes('"') || m.trim().includes(' ');
    const cherche = jetons(m.replace(/"/g, ''));
    if (cherche.length === 0) return false;
    for (let i = 0; i + cherche.length <= t.length; i++) {
      const ok = cherche.every((x, k) => {
        const mot = t[i + k] as string;
        return k === cherche.length - 1 && !exact ? mot.startsWith(x) : mot === x;
      });
      if (ok) return true;
    }
    return false;
  });
}

/**
 * Grands dossiers dont parle un sujet : un titre suffit ; dans les extraits, il en faut deux
 * (un mot en passant ne fait pas le sujet).
 */
export function frontsDe(titres: string[], resumes: string[] = [], fronts: Cible[] = FRONTS): Cible[] {
  return fronts.filter((f) => {
    const mots = f.mots ?? [];
    return titres.some((t) => correspondMots(t, mots)) || resumes.filter((r) => correspondMots(r, mots)).length >= 2;
  });
}

export const frontParId = (id: string): Cible | undefined => FRONTS.find((f) => f.id === id);

/**
 * Âge (jours) au-delà duquel « Le fond » d'un grand dossier est refait d'office. Étalé pour que les
 * fiches ne se refassent pas toutes le même jour : 13 jours pour les deux premiers grands dossiers,
 * 14 pour les deux suivants… 18 pour les 11ᵉ et 12ᵉ, puis la boucle reprend à 13 (ordre de FRONTS).
 */
export function joursFraicheurFond(id: string): number {
  const rang = Math.max(FRONTS.findIndex((f) => f.id === id), 0);
  return 13 + Math.floor((rang % 12) / 2);
}
