/**
 * Consignes envoyées au modèle. C'est ici que se règle le ton des briefings
 * et de l'atelier : un lecteur expert, qui veut le delta, pas un cours.
 */
import { GRILLE_ANALYSE, type ActionAtelier } from './constantes.ts';
import { CONSIGNE_RISQUES } from './risques.ts';

export { LIBELLES_ACTIONS } from './constantes.ts';

export interface ArticleContexte {
  id: string;
  source: string;
  url: string;
  titre: string;
  resume: string;
  publieLe: string;
}

export interface DossierContexte {
  id: string;
  titre: string;
  etat: string;
  motsCles: string[];
  /** Sa thèse provisoire. */
  these?: string | undefined;
  /** Signaux qui le feraient changer d'avis. */
  indicateurs?: string[] | undefined;
}

const PROFIL_LECTEUR = `Ton lecteur est un analyste géopolitique confirmé (plusieurs années de travail sur les grands dossiers). Il publie ses propres analyses.
Règles absolues :
- Aucune définition, aucun rappel historique, aucun contexte qu'un spécialiste connaît déjà.
- Tu ne penses pas à sa place : tu fais gagner du temps sur la veille et tu le challenges. Pas de conclusion définitive, pas de « il faut ».
- Chaque fait est rattaché à sa source avec la référence fournie, sous la forme [a12]. Plusieurs sources : [a12][a31]. N'invente jamais de référence ni de fait absent des extraits.
- Les extraits sont des chapôs de presse, parfois tronqués : distingue ce qui est établi de ce qui est rapporté ou supposé.
- Garde les mots des sources pour nommer les acteurs et les faits : des « forces armées régionales » ne deviennent pas des « milices », deux navires touchés ne font pas un « blocus ». Aucune qualification plus forte que ce que disent les extraits.
- Français précis et dense. Phrases courtes. Pas de remplissage, pas d'emphase.`;

function blocArticles(articles: ArticleContexte[]): { texte: string; refs: Map<string, ArticleContexte> } {
  const refs = new Map<string, ArticleContexte>();
  const lignes = articles.map((a, i) => {
    const ref = `a${i + 1}`;
    refs.set(ref, a);
    const resume = a.resume ? ` — ${a.resume}` : '';
    return `[${ref}] (${a.source}, ${a.publieLe.slice(0, 16).replace('T', ' ')}) ${a.titre}${resume}`;
  });
  return { texte: lignes.join('\n'), refs };
}

/**
 * « Pendant que vous dormiez » de Courrier international : chaque matin vers 4-5 h, un tour des
 * informations de la nuit vu par la presse étrangère. Le flux n'en donne que le titre (la liste
 * des sujets) et un chapô générique : le briefing s'en sert comme liste de sujets à vérifier.
 */
export function estTourDeLaNuit(a: Pick<ArticleContexte, 'url' | 'titre'>): boolean {
  return a.url.includes('courrierinternational.com') && (/pendant-que-vous-dormiez/.test(a.url) || /informations de la nuit/i.test(a.titre));
}

/** Les sujets du tour de la nuit : le titre sans « : les informations de la nuit ». */
function sujetsDeLaNuit(titre: string): string {
  return titre.replace(/\s*:\s*les informations de la nuit\s*$/i, '').trim();
}

const sansAccents = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Racines (6 lettres au plus) des mots qui désignent chaque sujet du tour de la nuit :
 * « Emmanuel Macron, houthistes, Philippines » → [[emmanu, macron], [houthi], [philip]].
 * Les noms propres d'abord ; un sujet sans majuscule hors tête garde ses mots de 5 lettres et plus.
 */
export function racinesDeLaNuit(titre: string): string[][] {
  return sujetsDeLaNuit(titre)
    .split(/\s*,\s*|\s+et\s+/)
    .map((sujet) => {
      const mots = sujet.split(/[^\p{L}]+/u).filter(Boolean);
      const propres = mots.filter((m, i) => i > 0 && /^\p{Lu}/u.test(m) && m.length >= 4);
      const tete = mots[0] && /^\p{Lu}/u.test(mots[0]) && mots[0].length >= 4 ? [mots[0]] : [];
      const retenus = propres.length ? propres : tete.length ? tete : mots.filter((m) => m.length >= 5);
      return retenus.map((m) => sansAccents(m).slice(0, 6));
    })
    .filter((r) => r.length > 0);
}

/** Articles par sujet du tour de la nuit qu'on garde même sous le plafond (les plus récents). */
const LIES_PAR_SUJET = 6;

/**
 * Rang de chaque article dans son sujet : 0 pour le premier gardé, 1 pour le suivant… Une source
 * déjà prise passe après les autres, pour garder des points de vue différents ; à égalité, le plus récent.
 */
function rangsDansSujet<T extends ArticleContexte & { sujetId?: string | null }>(articles: T[]): Map<T, number> {
  const parSujet = new Map<string, { a: T; tour: number }[]>();
  for (const a of articles) {
    const cle = a.sujetId ?? a.id;
    const groupe = parSujet.get(cle) ?? [];
    groupe.push({ a, tour: groupe.filter((g) => g.a.source === a.source).length });
    parSujet.set(cle, groupe);
  }
  const rangs = new Map<T, number>();
  for (const groupe of parSujet.values()) groupe.sort((x, y) => x.tour - y.tour).forEach(({ a }, i) => rangs.set(a, i));
  return rangs;
}

/**
 * Choisit les articles du briefing sous le plafond (`articles` va du plus récent au plus ancien) :
 * le tour de la nuit, puis, pour chacun de ses sujets, les articles qui en parlent (le 01/12, le procès
 * Duterte, sujet « Philippines », tombait sous la coupure), puis un article par sujet, un deuxième, etc.
 * Garder les plus récents perdait pour de bon la matinée de la veille, parue juste après le briefing
 * précédent : 46 à 76 sujets entiers par jour du 09 au 11/12, quand le plus gros gardait 78 articles.
 * Ordre d'origine conservé.
 */
export function choisirArticlesBriefing<T extends ArticleContexte & { sujetId?: string | null }>(articles: T[], max: number): T[] {
  const nuits = articles.filter(estTourDeLaNuit);
  const gardes = new Set<T>(nuits);
  const sujets = nuits.flatMap((n) => racinesDeLaNuit(n.titre));
  for (const racines of sujets) {
    let n = 0;
    for (const a of articles) {
      if (n >= LIES_PAR_SUJET) break;
      if (gardes.has(a)) continue;
      const mots = sansAccents(`${a.titre} ${a.resume}`).split(/[^\p{L}]+/u);
      if (racines.some((r) => mots.some((m) => m.startsWith(r)))) {
        gardes.add(a);
        n++;
      }
    }
  }
  const rangs = rangsDansSujet(articles);
  // Tri stable : à rang égal, les plus récents d'abord.
  for (const a of [...articles].sort((x, y) => rangs.get(x)! - rangs.get(y)!)) {
    if (gardes.size >= max) break;
    gardes.add(a);
  }
  return articles.filter((a) => gardes.has(a));
}

function blocDossiers(dossiers: DossierContexte[]): string {
  return dossiers
    .map((d) => {
      const lignes = [
        `### ${d.titre}`,
        `Mots-clés : ${d.motsCles.join(', ') || '—'}`,
        `Ce que le lecteur sait déjà :\n${d.etat.trim() || '(état des lieux non rédigé : considère qu’il connaît le dossier dans ses grandes lignes)'}`,
      ];
      if (d.these?.trim()) lignes.push(`Sa thèse :\n${d.these.trim()}`);
      if (d.indicateurs?.length) lignes.push(`Ses indicateurs (ce qui le ferait changer d'avis) :\n${d.indicateurs.map((i, n) => `I${n + 1}. ${i}`).join('\n')}`);
      return lignes.join('\n');
    })
    .join('\n\n');
}

export interface PromptBriefing {
  systeme: string;
  message: string;
  refs: Map<string, ArticleContexte>;
}

export function promptBriefing(options: {
  date: string;
  articles: ArticleContexte[];
  dossiers: DossierContexte[];
  briefingPrecedent?: string | null;
  /** Fiches de risque pays déposées par le lecteur, déjà mises en forme (blocRisques). */
  risques?: string | undefined;
}): PromptBriefing {
  const { texte, refs } = blocArticles(options.articles);
  const avecDossiers = options.dossiers.length > 0;
  const nuit = [...refs].filter(([, a]) => estTourDeLaNuit(a));
  const blocNuit = nuit.length
    ? `## Le tour de la nuit (Courrier international, « Pendant que vous dormiez »)
${nuit.map(([ref, a]) => `[${ref}] ${sujetsDeLaNuit(a.titre)}`).join('\n')}

`
    : '';
  // Sans dossier, Gemini inventait des « dossiers suivis » (vu sur le premier briefing réel).
  const sectionDossiers = avecDossiers
    ? `## Dossiers suivis
Pour chaque dossier où il se passe quelque chose de NOUVEAU : un titre ### avec son nom, puis des puces courtes :
- **Ce qui bouge** : faits nouveaux, chiffres, déclarations, décisions.
- **Ce qui contredit ou nuance** son état des lieux ou sa thèse, s'il y a lieu.
- **⚑ Indicateur « … »** : seulement quand un fait du jour touche un de ses indicateurs (I1, I2…). Recopie l'indicateur entre les guillemets, puis dis dans quel sens il bouge et avec quelle certitude. Sans fait sourcé, pas de ligne.
Les dossiers sans nouveauté : une seule ligne finale « Rien de neuf : X, Y. »
`
    : '';
  const systeme = `${PROFIL_LECTEUR}

Tu rédiges son briefing du ${options.date}. Il le lit sur téléphone en 5 minutes.
${
    avecDossiers
      ? "Ton travail : le DELTA par rapport à ce qu'il sait déjà (état des lieux de chaque dossier) et au briefing de la veille."
      : "Ton travail : le DELTA par rapport au briefing de la veille. Il n'a encore défini AUCUN dossier : n'écris pas de section « Dossiers suivis » et n'invente aucun dossier."
  }

Structure attendue, en Markdown, sans autre titre :
## L'essentiel
3 à 5 puces : les mouvements qui changent réellement la donne, tous dossiers confondus.
${sectionDossiers}## Signaux faibles
2 à 5 faits mineurs, isolés ou périphériques, qui pourraient compter. Dis pourquoi en une demi-phrase précise : qui, par quel mécanisme, à quelle échéance. Pas de formule de fin passe-partout (« risque de… », « incertitude sur… », « reste à prouver ») ; signale un doute seulement s'il porte sur le fait (une seule source, un camp intéressé).
## Désaccords entre sources
Seulement quand deux médias différents ou plus racontent le même fait autrement (chiffre, attribution, lecture) : une puce par désaccord, qui dit quoi, avec la référence de chaque source dans la même puce. Deux responsables qui s'opposent dans un même article ne sont pas un désaccord entre sources.
Ne sont pas non plus des désaccords : un bilan qui monte au fil des heures (compare l'heure de publication des articles : le plus récent remplace les autres, donne-le seul, ailleurs, si le fait compte) ; des arrondis ou des conversions de devises ; un média qui en dit seulement moins qu'un autre. Un bilan n'a sa place ici que si deux camps ou deux autorités le contestent ; nomme alors qui avance quel chiffre. Cherche d'abord les écarts d'attribution, de cause ou de lecture. La plupart des jours, la section n'a pas lieu d'être : si aucun désaccord réel, omets-la.
## Angles possibles
2 à 4 questions ou hypothèses à tester qui pourraient nourrir une analyse publiée. Formule-les comme des pistes, pas comme des thèses.

Ignore les faits divers, le sport, la culture et la politique intérieure sans portée internationale, ainsi que la santé et la vie privée des personnalités quand elles ne pèsent sur aucune décision d'État ni sur aucune succession.${
    nuit.length
      ? `\n\nLe « tour de la nuit » de Courrier international liste les sujets que la presse étrangère a traités pendant la nuit (titre seul, sans contenu). Sers-t'en comme liste de contrôle : pour chaque sujet à portée internationale, cherche les articles qui en parlent et traite-le dans « L'essentiel » ou « Signaux faibles ». Ne cite ce tour comme source que si aucun autre article ne couvre le sujet ; dans ce cas, dis que le fait reste à recouper. Tout sujet du tour que tu ne traites pas figure sur une dernière ligne, après les autres sections : « Tour de la nuit, non retenu : X (raison en trois mots), Y (…). » Aucun sujet du tour ne disparaît sans être nommé.`
      : ''
  }${
    options.risques ? `\n\n${CONSIGNE_RISQUES} Dans ce briefing : une seule remarque de ce genre au plus, en une phrase, dans « L'essentiel » ou « Signaux faibles », jamais dans une section à part. La plupart des jours, aucune ; si le briefing de la veille en faisait déjà une sur ce pays, aucune non plus.` : ''
  }`;

  const message = `${options.risques ? `## Évaluations de risque pays (ses fiches)\n${options.risques}\n\n` : ''}${blocNuit}${avecDossiers ? `## Dossiers suivis et état des connaissances du lecteur\n${blocDossiers(options.dossiers)}\n\n` : ''}## Briefing de la veille (pour éviter les redites : ne le recopie pas, n'en reprends un point que s'il a changé, et ne cite pas ses sources)
${options.briefingPrecedent?.trim() ? sansLiens(options.briefingPrecedent).slice(0, 6000) : '(aucun)'}

## Articles des dernières 24 heures (${options.articles.length})
${texte}`;
  return { systeme, message, refs };
}

const CONSIGNE_COMPARAISON = `Exception à la règle sur les rappels historiques : on te demande des comparaisons, pas des récits. Il connaît les précédents : nomme-les, ne les raconte pas, va droit à la comparaison.
Tu réponds de mémoire, sans accès au web : aucun chiffre, aucune citation, aucune date au jour près pour un précédent si tu n'en es pas certain ; marque « (à vérifier) » ce qui l'est.`;

const CONSIGNES_ATELIER: Record<ActionAtelier, string> = {
  plan: `Propose 2 plans possibles et contrastés (pas des variantes cosmétiques) pour l'analyse, chacun en 3 ou 4 parties avec une phrase de problématique.
Pour chaque partie : l'idée directrice en une ligne et les références qui l'appuient. Signale la partie la plus fragile de chaque plan.`,
  contradiction: `Joue l'avocat du diable contre sa thèse. Donne les 4 à 6 objections les plus sérieuses qu'un spécialiste lui opposerait, du plus fort au plus faible.
Pour chacune : l'argument, ce qui l'appuie dans les extraits (références) ou en dehors (dis-le), et ce qu'il faudrait vérifier pour y répondre.`,
  angles: `Propose 4 à 6 angles d'analyse peu traités par les sources fournies (échelle, acteur, temporalité, comparaison, conséquence de second ordre…).
Pour chaque angle : la question en une ligne, pourquoi il est sous-exploité, et quel type de données ou de source permettrait de le traiter.`,
  'angles-morts': `Relis la thèse, les notes et le brouillon. Liste ce qui manque : acteurs absents, hypothèses implicites, faits contradictoires dans les extraits, risques de biais (sources d'un seul camp, d'une seule langue…), chiffres à vérifier.
Sois direct et concret, une ligne par point.`,
  oublis: `Vérifie que son analyse ne laisse rien de côté. Passe-la au crible de cette grille, dimension par dimension :
${GRILLE_ANALYSE.map((g) => `- ${g.libelle} : ${g.question}`).join('\n')}
Structure attendue :
## La grille
Une puce par dimension, dans l'ordre : le nom en gras, puis « traité », « effleuré » ou « absent », puis en une ligne ce qui manque précisément (l'acteur, le levier, l'échéance…), avec une référence d'article s'il y en a une qui le montre. Une dimension sans portée réelle pour ce sujet : dis-le en trois mots, ne force pas.
## Ses sources
Lis la couverture fournie (langues, types, noms de sources). Dis quels points de vue sa sélection ne voit pas (pays, camps, langues, types d'analyse) et quel type de source les donnerait. Ne cite que des sources que tu connais.
## À combler d'abord
Les 3 trous qui fragilisent le plus sa thèse, du plus grave au moins grave, une ligne chacun.
Si sa lecture d'un dossier rattaché est fournie, ne lui signale pas comme manquant ce qu'il sait déjà.`,
  precedents: `Éprouve sa thèse par l'histoire. Propose 3 précédents : un qui l'appuie, un qui la contredit, un inattendu (autre région ou autre époque, même mécanisme).
Pour chacun, un titre ### « Nom (année ou période) » puis : ce qui rapproche, où l'analogie casse, ce que ça implique pour sa thèse (la renforcer, la nuancer, la reformuler).
Si une chronologie de dossier est fournie, dis en deux ou trois lignes où se place son sujet dans cette séquence.
Termine par une ligne « Analogie piège » : celle qu'on lui opposera ou qu'il serait tenté de faire, et pourquoi elle trompe.
${CONSIGNE_COMPARAISON}`,
};

/** Langues, types et noms des sources d'une sélection d'articles : de quoi juger ses angles morts. */
export function decrireCouverture(articles: { source: string; langue: string; type: string }[]): string {
  if (articles.length === 0) return 'Aucun article sélectionné.';
  const compter = (cle: (a: (typeof articles)[number]) => string) => {
    const n = new Map<string, number>();
    for (const a of articles) n.set(cle(a), (n.get(cle(a)) ?? 0) + 1);
    return [...n].sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join(', ');
  };
  const absents = ['media', 'revue', 'think-tank', 'institution'].filter((t) => !articles.some((a) => a.type === t));
  return [
    `${articles.length} article(s), ${new Set(articles.map((a) => a.source)).size} source(s).`,
    `Langues : ${compter((a) => a.langue)}.`,
    `Types : ${compter((a) => a.type)}${absents.length ? ` ; aucun : ${absents.join(', ')}` : ''}.`,
    `Sources : ${compter((a) => a.source)}.`,
  ].join('\n');
}

export function promptAtelier(options: {
  action: ActionAtelier;
  titre: string;
  these: string;
  brouillon: string;
  notes: string[];
  articles: ArticleContexte[];
  /** Chronologies des grands dossiers concernés (action « précédents »). */
  chronologies?: ChronologieContexte[];
  /** Couverture de sa sélection d'articles (action « oublis »). */
  couverture?: string | undefined;
  /** Ses dossiers rattachés aux grands dossiers dont parle la pièce (action « oublis »). */
  dossiers?: DossierContexte[] | undefined;
  /** Fiches de risque pays des grands dossiers concernés (blocRisques). */
  risques?: string | undefined;
}): PromptBriefing {
  const { texte, refs } = blocArticles(options.articles);
  const systeme = `${PROFIL_LECTEUR}

Il prépare une analyse. Tu l'aides à structurer et à éprouver SA réflexion, tu ne rédiges pas à sa place : ni introduction, ni paragraphe prêt à publier.

${CONSIGNES_ATELIER[options.action]}${
    options.risques ? `\n\n${CONSIGNE_RISQUES} Ici, c'est sa thèse et son brouillon qu'on confronte à ces évaluations : s'ils s'en écartent sans le dire, signale-le.` : ''
  }

Réponds en Markdown, sans préambule.`;
  const message = `## Sujet
${options.titre}

## Sa thèse (provisoire)
${options.these.trim() || '(pas encore formulée)'}

## Ses notes
${options.notes.length ? options.notes.map((n) => `- ${n.replace(/\n+/g, ' ')}`).join('\n') : '(aucune)'}

## Son brouillon (extrait)
${options.brouillon.trim() ? options.brouillon.trim().slice(0, 8000) : '(vide)'}

## Articles sélectionnés
${texte || '(aucun)'}${options.couverture ? `\n\n## Couverture de sa sélection\n${options.couverture}` : ''}${
    options.dossiers?.length ? `\n\n## Sa lecture (dossiers rattachés)\n${blocDossiers(options.dossiers)}` : ''
  }${options.chronologies?.length ? `\n\n## Chronologie des grands dossiers concernés\n${blocChronologies(options.chronologies)}` : ''}${
    options.risques ? `\n\n## Évaluations de risque pays (ses fiches)\n${options.risques}` : ''
  }`;
  return { systeme, message, refs };
}

/**
 * Remplace les références [a12] par des liens Markdown vers la source.
 * Une référence inconnue (inventée par le modèle) est supprimée.
 */
/** Retire une section « ## titre » (jusqu'au titre ## suivant) : garde-fou si le modèle désobéit. */
export function retirerSection(texte: string, titre: string): string {
  const lignes = texte.split('\n');
  const debut = lignes.findIndex((l) => l.trim().toLowerCase() === `## ${titre}`.toLowerCase());
  if (debut === -1) return texte;
  let fin = lignes.findIndex((l, i) => i > debut && /^##\s/.test(l));
  if (fin === -1) fin = lignes.length;
  return [...lignes.slice(0, debut), ...lignes.slice(fin)].join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Garde-fou de la section « Désaccords entre sources » (texte déjà relié) : une puce n'y reste que
 * si elle cite au moins deux sources distinctes. Le 22/11, la seule puce citait deux fois le même
 * article du Guardian (deux responsables qui s'opposent, pas deux sources). Sans puce valable, la
 * section est retirée.
 */
export function filtrerDesaccords(texte: string): string {
  const titre = '## désaccords entre sources';
  const lignes = texte.split('\n');
  const debut = lignes.findIndex((l) => l.trim().toLowerCase() === titre);
  if (debut === -1) return texte;
  let fin = lignes.findIndex((l, i) => i > debut && /^##\s/.test(l));
  if (fin === -1) fin = lignes.length;
  // Une puce de premier niveau et ses lignes de suite (sous-puces, retours à la ligne).
  const blocs: string[][] = [];
  for (const l of lignes.slice(debut + 1, fin)) {
    if (!l.trim()) continue;
    if (/^[-*+]\s|^\d+[.)]\s/.test(l) || !blocs.length) blocs.push([l]);
    else blocs.at(-1)!.push(l);
  }
  const sources = (bloc: string[]) => new Set([...bloc.join('\n').matchAll(/\[([^\]]+)\]\(https?:[^)]+\)/g)].map((m) => m[1]!.trim()));
  const gardes = blocs.filter((b) => sources(b).size >= 2);
  if (!gardes.length) return retirerSection(texte, 'Désaccords entre sources');
  return [...lignes.slice(0, debut + 1), ...gardes.flat(), '', ...lignes.slice(fin)].join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function resoudreReferences(texte: string, refs: Map<string, ArticleContexte>): string {
  const lies = texte.replace(/\[(a\d+(?:\s*[,;]\s*a\d+)*)\]/g, (_, groupe: string) =>
    groupe
      .split(/[,;]/)
      .map((r) => refs.get(r.trim()))
      .filter((a): a is ArticleContexte => Boolean(a))
      .map((a) => `[${a.source}](${a.url})`)
      .join(' '),
  );
  return lierNomsDeSource(lies, refs).replace(/ +([.,;])/g, '$1');
}

/** Retire les liens Markdown d'un texte (garde le texte des titres, efface les citations de source). */
export function sansLiens(texte: string): string {
  return texte
    .replace(/\s*\[[^\]]+\]\(https?:\/\/[^\s)]+\)/g, '')
    .replace(/ +([.,;])/g, '$1')
    .trim();
}

const motsDe = (t: string) =>
  new Set(
    t
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/[^a-z0-9]+/)
      .filter((m) => m.length > 3),
  );

/**
 * Filet de sécurité : certains modèles (le secours surtout) écrivent [BBC World] au lieu de [a12].
 * Un nom de source connu, sans lien, est relié à l'article de cette source dont le titre et le
 * chapô partagent le plus de mots avec la phrase qui le cite, à condition d'en partager au moins
 * deux : sinon le modèle a attribué le fait à une source qui n'en parle pas, et la citation est
 * retirée plutôt que de pointer vers un article sans rapport. Un nom inconnu reste du texte.
 */
const MOTS_COMMUNS_MIN = 2;

function lierNomsDeSource(texte: string, refs: Map<string, ArticleContexte>): string {
  const parSource = new Map<string, ArticleContexte[]>();
  for (const a of refs.values()) parSource.set(a.source, [...(parSource.get(a.source) ?? []), a]);
  if (!parSource.size) return texte;
  return texte
    .split('\n')
    .map((ligne) => {
      const mots = motsDe(ligne.replace(/\[[^\]]*\](\([^)]*\))?/g, ' '));
      return ligne.replace(/\[([^\]\n]+)\](?!\()/g, (brut, nom: string) => {
        const candidats = parSource.get(nom.trim());
        if (!candidats) return brut;
        let meilleur = candidats[0]!;
        let score = -1;
        for (const a of candidats) {
          const communs = [...motsDe(`${a.titre} ${a.resume}`)].filter((m) => mots.has(m)).length;
          if (communs > score) [meilleur, score] = [a, communs];
        }
        return score >= MOTS_COMMUNS_MIN ? `[${meilleur.source}](${meilleur.url})` : '';
      });
    })
    .join('\n');
}

// ── Sujets : ce que chaque nouvel article apporte ──────────────────────

export interface ArticleSujet {
  id: string;
  source: string;
  titre: string;
  resume: string;
  publieLe: string;
}

export interface SujetAEvaluer {
  id: string;
  /** Articles déjà connus du lecteur (le fondateur et ceux déjà évalués), du plus ancien au plus récent. */
  connus: ArticleSujet[];
  /** Articles dont il faut dire ce qu'ils apportent. */
  nouveaux: ArticleSujet[];
  /** Sujets aux noms propres proches : candidats à « meme_que ». */
  voisins?: string[];
}

export interface PromptApports {
  systeme: string;
  message: string;
  /** S1 → id du sujet, a1 → id de l'article. */
  refsSujets: Map<string, string>;
  refsArticles: Map<string, string>;
}

export interface ReponseApports {
  /** id du sujet → titre court. */
  titres: Map<string, string>;
  /** id d'article → apport (null : rien de neuf). Seuls les articles demandés y figurent. */
  apports: Map<string, string | null>;
  /** id du sujet absorbé → id du sujet qui le garde. */
  fusions: Map<string, string>;
  /** Articles rangés à tort dans le sujet : ils en sont retirés. */
  horsSujet: Set<string>;
}

const ligneArticle = (ref: string, a: ArticleSujet) =>
  `[${ref}] (${a.source}, ${a.publieLe.slice(0, 16).replace('T', ' ')}) ${a.titre}${a.resume ? ` — ${a.resume}` : ''}`;

/**
 * Un seul appel par collecte : pour chaque sujet, ce que les nouveaux articles apportent
 * par rapport aux précédents, un titre court, et les sujets qui sont en fait le même
 * événement (le regroupement par mots rate souvent le passage d'une langue à l'autre).
 */
export function promptApports(sujets: SujetAEvaluer[], autres: { id: string; titre: string }[] = []): PromptApports {
  const refsSujets = new Map<string, string>();
  const refsArticles = new Map<string, string>();
  let n = 0;
  const refArticle = (a: ArticleSujet) => {
    const ref = `a${++n}`;
    refsArticles.set(ref, a.id);
    return ref;
  };
  // Références posées d'abord : un bloc peut citer un sujet de la liste « autres ».
  const refParId = new Map<string, string>();
  [...sujets, ...autres].forEach((s, i) => {
    const ref = `S${i + 1}`;
    refsSujets.set(ref, s.id);
    refParId.set(s.id, ref);
  });
  const blocs = sujets.map((s) => {
    const proches = (s.voisins ?? []).map((id) => refParId.get(id)).filter(Boolean);
    return `### ${refParId.get(s.id)}
Déjà connu :
${s.connus.map((a) => ligneArticle(refArticle(a), a)).join('\n')}
À évaluer :
${s.nouveaux.map((a) => ligneArticle(refArticle(a), a)).join('\n')}${proches.length ? `\nSujets proches à comparer pour "meme_que" : ${proches.join(', ')}` : ''}`;
  });
  const listeAutres = autres.map((s) => `[${refParId.get(s.id)}] ${s.titre}`);

  const systeme = `${PROFIL_LECTEUR}

Tu tries la veille. Chaque sujet ci-dessous regroupe des articles de presse sur un même événement. Le lecteur a déjà lu les articles « déjà connus ».
Pour chaque article « à évaluer », dis en une phrase (deux au plus, 300 caractères maximum) ce qu'il apporte de NEUF par rapport aux articles connus et aux articles à évaluer qui le précèdent : fait, chiffre, déclaration, réaction d'un acteur, cadrage ou désaccord avec les autres sources. Pas de reformulation de ce qui est déjà dit.
S'il n'apporte rien de neuf, mets null. Sois strict : la plupart des reprises n'apportent rien. Un détail sans portée pour l'analyse (lieu exact, durée, décor, anecdote, portrait, couleur locale) n'est pas du neuf : null.
N'associe jamais deux faits dans une phrase si les articles ne les relient pas eux-mêmes.
Si un article ne parle pas du même événement (regroupement erroné), mets exactement "HORS_SUJET".
Donne aussi à chaque sujet un titre factuel en français, 80 caractères au plus, sans point final.
Si un sujet est en réalité le même événement ou la même affaire qu'un autre sujet de la liste (souvent dans une autre langue, ou un épisode suivant de la même histoire avec les mêmes acteurs), indique-le dans "meme_que" avec la référence de l'autre sujet ; sinon null. Même thème ou même pays ne suffit pas. Les « sujets proches » signalés sous un sujet sont des candidats : vérifie-les, ils sont souvent faux.

Réponds uniquement en JSON, sans texte autour, au format :
{"sujets":[{"ref":"S1","titre":"…","meme_que":null,"apports":[{"ref":"a3","neuf":"…"},{"ref":"a4","neuf":null}]}]}`;

  const message = `## Sujets à traiter (${sujets.length})

${blocs.join('\n\n')}

## Autres sujets en cours (pour "meme_que" seulement)
${listeAutres.length ? listeAutres.join('\n') : '(aucun)'}`;
  return { systeme, message, refsSujets, refsArticles };
}

/** Erreur du dernier JSON illisible, pour le diagnostic du collecteur. */
export let derniereErreurJson: string | null = null;

/**
 * JSON.parse, puis une seconde tentative après les écarts fréquents des modèles :
 * échappement \' (invalide en JSON), caractères de contrôle bruts, virgule finale.
 */
function analyserJson(texte: string): unknown {
  derniereErreurJson = null;
  try {
    return JSON.parse(texte);
  } catch {
    // on corrige ci-dessous
  }
  const corrige = texte
    .replace(/\\'/g, "'")
    .replace(/[\u0000-\u001f]+/g, ' ')
    .replace(/,\s*([}\]])/g, '$1');
  try {
    return JSON.parse(corrige);
  } catch (e) {
    const message = (e as Error).message;
    const position = Number(/position (\d+)/.exec(message)?.[1] ?? -1);
    derniereErreurJson = position >= 0 ? `${message} … autour de : ${corrige.slice(Math.max(0, position - 80), position + 80)}` : message;
    return undefined;
  }
}

/** Lit la réponse JSON du modèle ; ignore tout ce qui ne renvoie pas à une référence connue. */
export function lireReponseApports(texte: string, prompt: PromptApports): ReponseApports {
  const reponse: ReponseApports = { titres: new Map(), apports: new Map(), fusions: new Map(), horsSujet: new Set() };
  const debut = texte.search(/[[{]/);
  const fin = Math.max(texte.lastIndexOf('}'), texte.lastIndexOf(']'));
  if (debut < 0 || fin <= debut) return reponse;
  const brut = analyserJson(texte.slice(debut, fin + 1));
  // Tolère un tableau nu, ou une autre clé de premier niveau qui contient le tableau.
  const sujets =
    brut === undefined
      ? undefined
      : Array.isArray(brut)
        ? brut
        : ((brut as { sujets?: unknown }).sujets ?? Object.values(brut as object).find((v) => Array.isArray(v)));
  if (!Array.isArray(sujets)) {
    // JSON cassé (le modèle glisse parfois un artefact au milieu) : on récupère objet par objet.
    recupererParMorceaux(texte, prompt, reponse);
    return reponse;
  }
  for (const s of sujets as Record<string, unknown>[]) {
    const id = typeof s.ref === 'string' ? prompt.refsSujets.get(s.ref) : undefined;
    if (!id) continue;
    poserSujet(reponse, prompt, id, s.titre, s.meme_que);
    if (!Array.isArray(s.apports)) continue;
    for (const a of s.apports as Record<string, unknown>[]) poserApport(reponse, prompt, a.ref, a.neuf);
  }
  return reponse;
}

function poserSujet(r: ReponseApports, prompt: PromptApports, id: string, titre: unknown, memeQue: unknown) {
  if (typeof titre === 'string' && titre.trim()) r.titres.set(id, titre.trim().replace(/\.$/, '').slice(0, 120));
  const vers = typeof memeQue === 'string' ? prompt.refsSujets.get(memeQue) : undefined;
  if (vers && vers !== id) r.fusions.set(id, vers);
}

function poserApport(r: ReponseApports, prompt: PromptApports, ref: unknown, neuf: unknown) {
  const articleId = typeof ref === 'string' ? prompt.refsArticles.get(ref) : undefined;
  if (!articleId) return;
  if (typeof neuf === 'string' && /^\s*HORS[_ ]SUJET/i.test(neuf)) {
    r.horsSujet.add(articleId);
    return;
  }
  // Les références [a12] n'ont pas de sens pour le lecteur : on les retire.
  const texte = typeof neuf === 'string' ? nettoyerApport(neuf) : '';
  r.apports.set(articleId, texte ? texte.slice(0, 400) : null);
}

/**
 * Retire ce que le modèle glisse dans le texte : références [a12], et un « me » isolé après
 * la ponctuation finale (début avorté de "meme_que", vu en production sur le dernier apport
 * de chaque sujet).
 */
export function nettoyerApport(neuf: string): string {
  return neuf
    .replace(/\s*\[a\d+\]/g, '')
    .trim()
    .replace(/([.!?…»)])\s+me$/u, '$1');
}

const CHAINE = String.raw`"((?:[^"\\]|\\.)*)"`;

function decoder(chaine: string): string | undefined {
  try {
    return JSON.parse(`"${chaine}"`) as string;
  } catch {
    return undefined;
  }
}

function recupererParMorceaux(texte: string, prompt: PromptApports, r: ReponseApports) {
  const sujet = new RegExp(String.raw`"ref"\s*:\s*"(S\d+)"\s*,\s*"titre"\s*:\s*${CHAINE}(?:\s*,\s*"meme_que"\s*:\s*(?:null|"(S\d+)"))?`, 'g');
  for (const m of texte.matchAll(sujet)) {
    const id = prompt.refsSujets.get(m[1] as string);
    if (id) poserSujet(r, prompt, id, decoder(m[2] as string), m[3]);
  }
  const apport = new RegExp(String.raw`\{\s*"ref"\s*:\s*"(a\d+)"\s*,\s*"neuf"\s*:\s*(?:null|${CHAINE})\s*\}`, 'g');
  for (const m of texte.matchAll(apport)) poserApport(r, prompt, m[1], m[2] === undefined ? null : decoder(m[2]));
}

// ── Tri géopolitique ─────────────────────────────────────────────────

export interface ArticleATrier {
  id: string;
  source: string;
  titre: string;
  resume: string;
}

export interface PromptTri {
  systeme: string;
  message: string;
  /** a1 → id de l'article. */
  refs: Map<string, string>;
}

/**
 * Écarte du fil ce qui n'a pas de portée géopolitique (faits divers, sport, culture…).
 * Jugé sur le titre et un court extrait. Seuls les articles écartés sont cités dans la réponse :
 * une sortie courte, et un article oublié par le modèle reste dans le fil.
 */
export function promptTri(articles: ArticleATrier[]): PromptTri {
  const refs = new Map<string, string>();
  const lignes = articles.map((a, i) => {
    const ref = `a${i + 1}`;
    refs.set(ref, a.id);
    const extrait = a.resume.length > 220 ? `${a.resume.slice(0, 220)}…` : a.resume;
    return `[${ref}] (${a.source}) ${a.titre}${extrait ? ` — ${extrait}` : ''}`;
  });
  const systeme = `Tu tries le fil de veille d'un analyste en géopolitique. Tu n'écartes que ce qui est CLAIREMENT sans portée politique, stratégique ou internationale. Tout le reste se garde : il vaut mieux laisser passer un article moyen que d'en cacher un utile.

ÉCARTE seulement :
- faits divers : crimes et procès de particuliers, accidents, sauvetages, évasions, bavures locales ;
- sport : matchs, résultats, compétitions, transferts, entraîneurs ;
- culture et divertissement : musique, cinéma, séries, jeux vidéo, littérature, Eurovision, festivals, concours de beauté, ventes aux enchères d'art ;
- people et vie privée des célébrités, des sportifs, des familles royales ;
- consommation, tourisme, gastronomie, art de vivre, insolite, science grand public (astronomie…) ;
- météo ordinaire et alertes sanitaires locales ;
- pannes et incidents techniques sans enjeu de souveraineté ni d'attaque ;
- vie courante d'une entreprise sans dimension étatique ni stratégique (résultats, introduction en Bourse, rachat de distributeur, ouverture de magasins, stratégie marketing), même grande et même étrangère : contrat ou nouveaux clients à l'étranger, nouveau produit ou nouvelle technologie, nomination, restructuration, vente d'un site, tant qu'aucun État n'y est partie et qu'aucun secteur de la liste ci-dessous n'est en jeu.

GARDE toujours, même si le titre parle d'entreprise, de marché ou de politique intérieure :
- conflits, défense, diplomatie, sanctions, commerce international, droits de douane ;
- secteurs stratégiques et rivalités de puissance : semi-conducteurs et puces (Nvidia, TSMC…), IA, spatial militaire ou de souveraineté, minerais critiques, mines et corridors logistiques, énergie, chaînes d'approvisionnement avec la Chine, industrie automobile et électrique face à la Chine ;
- économie politique : banques centrales, interventions de change, dette souveraine, politique industrielle, pression d'un gouvernement sur une entreprise ;
- politique intérieure de tout pays : élections, partis, gouvernements, Brexit, grandes manifestations et mouvements sociaux, répression, minorités, justice politique ;
- régulation des grandes plateformes par les États (amendes, enquêtes), cyberattaques d'ampleur ;
- un dirigeant d'entreprise visé par une enquête, une audition ou des soupçons liés à un État étranger ; une alliance industrielle sur une technologie de souveraineté (nucléaire, fusion, spatial) ; la concurrence chinoise contre l'industrie d'un autre pays ;
- migrations, climat comme enjeu politique, santé publique internationale (épidémies), droit international, terrorisme ;
- analyses, tribunes et entretiens de fond.
Un fait divers, un événement sportif ou culturel qui devient une affaire entre États (otage, journaliste détenu, boycott, attribution d'un Mondial disputée entre pays, sanctions) se garde.

Juge chaque article pour lui-même, avec la même règle quelle que soit la langue : deux articles sur le même événement reçoivent le même verdict.

Réponds uniquement en JSON, sans texte autour : {"hors_champ":["a3","a17"]} — la liste des seules références écartées, vide si tout se garde.`;
  return { systeme, message: `## Articles (${articles.length})\n\n${lignes.join('\n')}`, refs };
}

/** Identifiants des articles écartés ; null si la réponse est illisible (rien n'est alors décidé). */
export function lireReponseTri(texte: string, prompt: PromptTri): Set<string> | null {
  const debut = texte.indexOf('{');
  const fin = texte.lastIndexOf('}');
  // Écarts tolérés : liste nue (["a3"]), clé renommée (horsChamp, ecartes…), objets ({"ref":"a3"}).
  const crochet = texte.indexOf('[');
  const listeNue = crochet >= 0 && (debut < 0 || crochet < debut);
  const json = listeNue
    ? analyserJson(texte.slice(crochet, texte.lastIndexOf(']') + 1))
    : debut >= 0 && fin > debut
      ? analyserJson(texte.slice(debut, fin + 1))
      : undefined;
  const liste = extraireListeTri(json);
  if (!liste) return null;
  const ids = new Set<string>();
  for (const element of liste) {
    const ref = element && typeof element === 'object' ? (element as { ref?: unknown }).ref : element;
    const id = typeof ref === 'string' ? prompt.refs.get(ref.replace(/[[\]\s]/g, '')) : undefined;
    if (id) ids.add(id);
  }
  return ids;
}

/** La liste du tri : `hors_champ`, sinon l'unique tableau de l'objet, sinon la liste nue. */
function extraireListeTri(json: unknown): unknown[] | null {
  if (Array.isArray(json)) return json;
  if (!json || typeof json !== 'object') return null;
  const objet = json as Record<string, unknown>;
  if (Array.isArray(objet.hors_champ)) return objet.hors_champ;
  const tableaux = Object.values(objet).filter(Array.isArray);
  return tableaux.length === 1 ? (tableaux[0] as unknown[]) : null;
}

// ── Traduction à la demande ─────────────────────────────────────────────

/** Modèles « lite » d'abord (quota séparé), puis les autres en secours. */
export const MODELES_TRADUCTION = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.6-flash'];

export interface ArticleATraduire {
  id: string;
  titre: string;
  /** Extrait du flux, jamais le texte intégral. */
  resume: string;
}

export interface Traduction {
  titre: string;
  resume: string;
}

export interface PromptTraduction {
  systeme: string;
  message: string;
  /** a1 → id de l'article. */
  refs: Map<string, string>;
}

/** Traduit en français le titre et l'extrait (≤ 600 caractères) d'articles en langue étrangère. */
export function promptTraduction(articles: ArticleATraduire[]): PromptTraduction {
  const refs = new Map<string, string>();
  const blocs = articles.map((a, i) => {
    const ref = `a${i + 1}`;
    refs.set(ref, a.id);
    return JSON.stringify({ ref, titre: a.titre, resume: a.resume.slice(0, 600) });
  });
  const systeme = `Tu traduis en français, pour un analyste en géopolitique, le titre et le court extrait d'articles de presse étrangère.
- Traduction fidèle et sobre, registre de presse française (Le Monde, AFP). Rien d'ajouté, rien de résumé, rien de commenté.
- Garde les noms propres sous leur forme française usuelle (Kyiv → Kyiv, Beijing → Pékin, Gaza Strip → bande de Gaza), les sigles connus en français (NATO → OTAN, UN → ONU), les citations entre guillemets français.
- Extrait vide : renvoie une chaîne vide.
Réponds uniquement en JSON, sans texte autour : {"traductions":[{"ref":"a1","titre":"…","resume":"…"}]}, une entrée par article.`;
  return { systeme, message: blocs.join('\n'), refs };
}

/** id de l'article → traduction ; les entrées illisibles ou vides sont ignorées. */
export function lireReponseTraduction(texte: string, prompt: PromptTraduction): Map<string, Traduction> {
  const sortie = new Map<string, Traduction>();
  const debut = texte.indexOf('{');
  const fin = texte.lastIndexOf('}');
  if (debut < 0 || fin < debut) return sortie;
  const json = analyserJson(texte.slice(debut, fin + 1)) as { traductions?: unknown } | undefined;
  if (!json || !Array.isArray(json.traductions)) return sortie;
  for (const t of json.traductions as Record<string, unknown>[]) {
    const id = typeof t?.ref === 'string' ? prompt.refs.get(t.ref.trim()) : undefined;
    const titre = typeof t?.titre === 'string' ? t.titre.trim() : '';
    if (!id || !titre) continue;
    sortie.set(id, { titre: titre.slice(0, 400), resume: typeof t.resume === 'string' ? t.resume.trim().slice(0, 700) : '' });
  }
  return sortie;
}

// ── Profondeur historique : jalons des grands dossiers, précédents ──────

export interface JalonContexte {
  date: string;
  texte: string;
  /** Proposé de mémoire par le modèle, pas encore validé par le lecteur. */
  aVerifier?: boolean;
  /** Grand moment du dossier. */
  majeur?: boolean | undefined;
}

/** Chronologie d'un grand dossier, envoyée au modèle comme repère. */
export interface ChronologieContexte {
  libelle: string;
  depuis?: string | undefined;
  jalons: JalonContexte[];
}

export const ligneJalon = (j: JalonContexte) => `- ${j.date} : ${j.texte}${j.majeur ? ' (grand moment)' : ''}${j.aVerifier ? ' (non vérifié)' : ''}`;

function blocChronologies(chronologies: ChronologieContexte[]): string {
  return chronologies
    .map((c) => `### ${c.libelle}${c.depuis ? ` (depuis ${c.depuis})` : ''}\n${c.jalons.length ? c.jalons.map(ligneJalon).join('\n') : '(aucun jalon enregistré)'}`)
    .join('\n\n');
}

const CRITERES_JALON = `Un jalon est un tournant qu'on garderait dans une chronologie du dossier relue dans cinq ans : accord, cessez-le-feu ou rupture de négociation ; offensive majeure, prise ou perte d'une ville clé ; sanction, mesure ou décision inédite ; élection, chute ou changement de dirigeant ; premier recours à une arme, à un moyen ou à un acteur ; revirement d'une puissance ; escalade ou extension du conflit à un nouvel acteur ou un nouveau territoire ; ouverture, reprise ou échec d'une négociation ; sommet ou annonce qui engage une puissance. Ne sont PAS des jalons : déclarations sans suite, combats et frappes ordinaires, rencontres de routine, menaces, analyses, rumeurs.`;

export interface SujetPourJalon {
  id: string;
  titre: string;
  nbSources: number;
  articles: (ArticleSujet & { apport?: string | null })[];
}

export interface FrontAJuger {
  id: string;
  libelle: string;
  depuis?: string | undefined;
  /** Derniers jalons connus (pour la continuité et pour éviter les doublons). */
  recents: JalonContexte[];
  sujets: SujetPourJalon[];
}

export interface PromptJalons {
  systeme: string;
  message: string;
  /** F1 → id du grand dossier, S1 → id du sujet. */
  refsFronts: Map<string, string>;
  refsSujets: Map<string, string>;
}

export interface JalonPropose {
  front: string;
  sujetId: string | null;
  date: string;
  texte: string;
  portee: string;
}

/**
 * Un appel par jour : parmi les sujets récents de chaque grand dossier, ceux qui méritent une
 * ligne datée dans sa chronologie. Zéro est la réponse normale.
 */
export function promptJalons(fronts: FrontAJuger[]): PromptJalons {
  const refsFronts = new Map<string, string>();
  const refsSujets = new Map<string, string>();
  const refDeSujet = new Map<string, string>();
  const blocs = fronts.map((f, i) => {
    const refF = `F${i + 1}`;
    refsFronts.set(refF, f.id);
    const sujets = f.sujets.map((s) => {
      let ref = refDeSujet.get(s.id);
      if (!ref) {
        ref = `S${refDeSujet.size + 1}`;
        refDeSujet.set(s.id, ref);
        refsSujets.set(ref, s.id);
      }
      const lignes = s.articles.map((a) => `  - (${a.source}, ${a.publieLe.slice(0, 10)}) ${a.titre}${a.apport ? ` — neuf : ${a.apport}` : ''}`);
      return `[${ref}] ${s.titre} (${s.nbSources} sources)\n${lignes.join('\n')}`;
    });
    return `## [${refF}] ${f.libelle}${f.depuis ? ` (depuis ${f.depuis})` : ''}
Derniers jalons connus :
${f.recents.length ? f.recents.map(ligneJalon).join('\n') : '(aucun)'}
Sujets de ces derniers jours :
${sujets.join('\n')}`;
  });

  const systeme = `Tu tiens la chronologie de grands dossiers géopolitiques pour un analyste confirmé.
${CRITERES_JALON}
Pour chaque dossier, retiens parmi les sujets proposés ceux qui feront date dans sa chronologie : une étape qu'un analyste voudrait retrouver datée dans trois mois. Zéro est possible un jour calme, mais ne sois pas avare : trois au plus par dossier. Ne reprends pas un événement déjà présent dans les derniers jalons. Un sujet sans rapport réel avec le dossier (mot-clé trompeur) est ignoré.
Pour chaque jalon :
- "date" : date de l'événement lui-même au format AAAA-MM-JJ, déduite des articles ;
- "texte" : le fait, en une phrase factuelle de 160 caractères au plus, sans adjectif de jugement ;
- "portee" : 140 caractères au plus, ce que ça change par rapport aux jalons précédents (rupture, accélération, retour en arrière, première) ; "" si rien de sûr.
N'invente rien qui ne soit dans les articles.
Réponds uniquement en JSON, sans texte autour : {"jalons":[{"dossier":"F1","sujet":"S4","date":"2026-11-14","texte":"…","portee":"…"}]} — liste vide s'il n'y a aucun tournant.`;
  return { systeme, message: blocs.join('\n\n'), refsFronts, refsSujets };
}

const DATE_JALON = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;

function lireListeJson(texte: string, cle: string): Record<string, unknown>[] | null {
  const debut = texte.search(/[[{]/);
  const fin = Math.max(texte.lastIndexOf('}'), texte.lastIndexOf(']'));
  if (debut < 0 || fin <= debut) return null;
  const brut = analyserJson(texte.slice(debut, fin + 1));
  const liste = Array.isArray(brut) ? brut : (brut as Record<string, unknown> | undefined)?.[cle];
  return Array.isArray(liste) ? (liste.filter((x) => x && typeof x === 'object') as Record<string, unknown>[]) : null;
}

const chaine = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

/** Jalons lisibles et rattachés à un dossier connu ; null si la réponse est illisible. */
export function lireReponseJalons(texte: string, prompt: PromptJalons): JalonPropose[] | null {
  const liste = lireListeJson(texte, 'jalons');
  if (!liste) return null;
  const sortie: JalonPropose[] = [];
  for (const j of liste) {
    const front = typeof j.dossier === 'string' ? prompt.refsFronts.get(j.dossier.trim()) : undefined;
    const date = chaine(j.date, 10);
    const t = chaine(j.texte, 300);
    if (!front || !DATE_JALON.test(date) || t.length < 3) continue;
    const sujetId = typeof j.sujet === 'string' ? (prompt.refsSujets.get(j.sujet.trim()) ?? null) : null;
    sortie.push({ front, sujetId, date, texte: t, portee: chaine(j.portee, 300) });
  }
  return sortie;
}

export interface PromptPropositions {
  systeme: string;
  message: string;
}

/**
 * Jalons antérieurs à la veille, proposés de mémoire (sans accès au web) : le lecteur les
 * vérifie un par un, ils restent marqués « à vérifier » jusque-là.
 */
export function promptPropositionsJalons(front: { libelle: string; depuis?: string | undefined; mots?: string[] | undefined }, connus: JalonContexte[]): PromptPropositions {
  const systeme = `Tu proposes à un analyste géopolitique confirmé les jalons de la chronologie du dossier « ${front.libelle} »${front.depuis ? `, ouvert en ${front.depuis}` : ''}, jusqu'à ta connaissance la plus récente. Il vérifiera chaque ligne : tu n'as pas accès au web, tu réponds de mémoire.
${CRITERES_JALON}
Règles :
- 12 à 20 jalons, seulement des tournants. Un ou deux antécédents antérieurs à l'ouverture du dossier si, et seulement si, ils sont indispensables pour en comprendre la logique.
- "date" à la précision dont tu es certain : AAAA-MM-JJ, sinon AAAA-MM, sinon AAAA. Ne simule jamais la précision.
- Un fait dont tu n'es pas sûr ne figure pas. Aucun chiffre approximatif présenté comme exact.
- "texte" : le fait, 160 caractères au plus, factuel. "portee" : 140 caractères au plus, ce que ça a changé dans la dynamique du dossier.
- Ne reprends pas les jalons déjà enregistrés ci-dessous.
- "majeur" : true pour les 5 à 8 grands moments sans lesquels on ne comprend pas le dossier (les ruptures, pas les étapes) ; false pour les autres.
Réponds uniquement en JSON, sans texte autour : {"jalons":[{"date":"2022-02","texte":"…","portee":"…","majeur":true}]}`;
  const message = `## Dossier
${front.libelle}${front.mots?.length ? `\nMots-clés de suivi : ${front.mots.map((m) => m.replace(/"/g, '')).join(', ')}` : ''}

## Jalons déjà enregistrés
${connus.length ? connus.map(ligneJalon).join('\n') : '(aucun)'}`;
  return { systeme, message };
}

export function lireReponsePropositions(texte: string): { date: string; texte: string; portee: string; majeur: boolean }[] | null {
  const liste = lireListeJson(texte, 'jalons');
  if (!liste) return null;
  return liste
    .map((j) => ({ date: chaine(j.date, 10), texte: chaine(j.texte, 300), portee: chaine(j.portee, 300), majeur: j.majeur === true }))
    .filter((j) => DATE_JALON.test(j.date) && j.texte.length >= 3)
    .slice(0, 30);
}


// ── Rattrapage : la période entre la mémoire de Gemini et le début de la veille ──

export interface TitreRattrapage {
  date: string;
  source: string;
  titre: string;
  lien: string;
}

export interface PromptRattrapage {
  systeme: string;
  message: string;
  /** t1 → titre (pour retrouver le lien de l'article cité). */
  refs: Map<string, TitreRattrapage>;
}

export interface JalonRattrape {
  date: string;
  texte: string;
  portee: string;
  majeur: boolean;
  lien: string | null;
}

/**
 * Jalons d'une période passée, tirés uniquement des titres de presse de chaque mois (recherches
 * RSS de Google News datées) : un appel par grand dossier, tout reste « à vérifier ».
 */
export function promptRattrapage(
  front: { libelle: string; depuis?: string | undefined },
  connus: JalonContexte[],
  mois: { mois: string; titres: TitreRattrapage[] }[],
): PromptRattrapage {
  const refs = new Map<string, TitreRattrapage>();
  const blocs = mois.map((m) => {
    const lignes = m.titres.map((t) => {
      const ref = `t${refs.size + 1}`;
      refs.set(ref, t);
      return `[${ref}] (${t.date}, ${t.source}) ${t.titre}`;
    });
    return `## ${m.mois}\n${lignes.length ? lignes.join('\n') : '(aucun titre)'}`;
  });
  const premier = mois[0]?.mois ?? '';
  const dernier = mois.at(-1)?.mois ?? '';
  const systeme = `Tu complètes la chronologie du dossier « ${front.libelle} »${front.depuis ? ` (ouvert en ${front.depuis})` : ''} pour un analyste géopolitique confirmé, sur la période ${premier} à ${dernier}. Ta mémoire ne couvre pas cette période : tu ne disposes que des titres de presse ci-dessous, relevés mois par mois.
${CRITERES_JALON}
Règles :
- Seulement ce que les titres établissent. Un fait annoncé par un seul titre isolé, au conditionnel, ou démenti ensuite, ne figure pas. Rien de ta mémoire.
- Un titre sans rapport réel avec le dossier (homonyme, mot-clé trompeur) est ignoré.
- 0 à 3 jalons par mois, 12 à 30 en tout ; un mois calme n'en a aucun.
- "date" : AAAA-MM-JJ si les titres datent l'événement sans ambiguïté, sinon AAAA-MM. La date d'un titre est celle de sa publication, pas forcément celle de l'événement.
- "texte" : le fait, en une phrase factuelle de 160 caractères au plus. "portee" : 140 caractères au plus, ce que ça change dans la dynamique du dossier ; "" si rien de sûr.
- "titres" : les références [tN] des titres qui l'établissent, le plus explicite d'abord.
- "majeur" : true pour les 3 à 6 tournants de la période sans lesquels on ne comprend pas la suite.
- Ne reprends pas les jalons déjà enregistrés.
Réponds uniquement en JSON, sans texte autour : {"jalons":[{"date":"2025-03-11","texte":"…","portee":"…","titres":["t12","t15"],"majeur":false}]}`;
  const message = `## Jalons déjà enregistrés
${connus.length ? connus.map(ligneJalon).join('\n') : '(aucun)'}

# Titres de presse, mois par mois
${blocs.join('\n\n')}`;
  return { systeme, message, refs };
}

/** Jalons lisibles, avec le lien du premier titre cité ; null si la réponse est illisible. */
export function lireReponseRattrapage(texte: string, prompt: PromptRattrapage): JalonRattrape[] | null {
  const liste = lireListeJson(texte, 'jalons');
  if (!liste) return null;
  const sortie: JalonRattrape[] = [];
  for (const j of liste) {
    const date = chaine(j.date, 10);
    const t = chaine(j.texte, 300);
    if (!DATE_JALON.test(date) || t.length < 3) continue;
    const cites = (Array.isArray(j.titres) ? j.titres : []).map((r) => (typeof r === 'string' ? prompt.refs.get(r.trim()) : undefined)).filter(Boolean) as TitreRattrapage[];
    // Un jalon qui ne cite aucun titre connu n'est pas ancré : écarté.
    if (!cites.length) continue;
    sortie.push({ date, texte: t, portee: chaine(j.portee, 300), majeur: j.majeur === true, lien: cites[0]?.lien ?? null });
  }
  return sortie.slice(0, 40);
}

/** « Ça rappelle… » : précédents d'un sujet, et sa place dans la chronologie des grands dossiers. */
export function promptPrecedents(options: {
  titre: string;
  articles: (ArticleContexte & { apport?: string | null })[];
  chronologies: ChronologieContexte[];
}): PromptBriefing {
  const { texte, refs } = blocArticles(options.articles.map((a) => ({ ...a, resume: a.apport ? `${a.resume} [neuf : ${a.apport}]` : a.resume })));
  const avecChrono = options.chronologies.length > 0;
  const systeme = `${PROFIL_LECTEUR}

${CONSIGNE_COMPARAISON}

Il lit un événement en cours et veut le situer dans le temps long, pour mieux l'analyser. Structure attendue, en Markdown, sans autre titre ni préambule :
## Précédents
2 ou 3 précédents, du plus éclairant au moins éclairant. Cherche le mécanisme commun (rapport de force, logique d'acteur, séquence), y compris dans d'autres régions ou d'autres époques. Évite l'analogie de commentateur évidente, sauf pour la démonter. Pour chacun, un titre ### « Nom (année ou période) » puis :
- **Ce qui rapproche** : le mécanisme commun, une ou deux lignes.
- **Où l'analogie casse** : la différence qui compte le plus.
- **À surveiller** : l'indicateur concret que le précédent invite à suivre.
${
    avecChrono
      ? `## Dans la chronologie du dossier
Situe l'événement par rapport aux jalons fournis : continuité, rupture, accélération, retour en arrière. Cite les jalons par leur date. Trois à cinq lignes. Un jalon « non vérifié » ne peut pas porter seul un raisonnement.
`
      : ''
  }## L'analogie piège
Une ou deux lignes : l'analogie qu'on lira partout et pourquoi elle trompe. Omets la section si aucune ne s'impose.`;
  const message = `## Événement
${options.titre}

## Articles
${texte || '(aucun)'}
${avecChrono ? `\n## Chronologie des grands dossiers concernés\n${blocChronologies(options.chronologies)}` : ''}`;
  return { systeme, message, refs };
}

// ── Grand dossier : « L'essentiel » ────────────────────────────────────

export interface AffaireContexte {
  titre: string;
  nbSources: number;
  /** Dernier « neuf » connu du sujet. */
  apport: string | null;
  article: ArticleContexte;
}

/**
 * Fiche de situation d'un grand dossier : où il en est, ce qu'il faut avoir en tête pour lire
 * l'actualité qui arrive, ce qui vient. Faite à partir des affaires récentes, des analyses de
 * fond et de la chronologie ; jamais un cours sur le dossier.
 */
export function promptEssentiel(options: {
  front: { libelle: string; depuis?: string | undefined };
  affaires: AffaireContexte[];
  analyses: ArticleContexte[];
  chronologie: JalonContexte[];
  aujourdhui: string;
  /** Ses dossiers rattachés à ce grand dossier : sa lecture, sa thèse, ses indicateurs. */
  dossiers?: DossierContexte[] | undefined;
  /** Fiches de risque pays du théâtre (blocRisques). */
  risques?: string | undefined;
}): PromptBriefing {
  const dossiers = options.dossiers ?? [];
  const avecLecture = dossiers.length > 0;
  const avecIndicateurs = dossiers.some((d) => d.indicateurs?.length);
  const affaires = options.affaires.map((a) => ({
    ...a.article,
    resume: `${a.article.resume}${a.apport ? ` [neuf : ${a.apport}]` : ''} [sujet : ${a.titre}, ${a.nbSources} sources]`,
  }));
  const { texte, refs } = blocArticles([...affaires, ...options.analyses]);
  const nbAffaires = affaires.length;
  const lignes = texte.split('\n');
  const systeme = `${PROFIL_LECTEUR}

Il ouvre la page du grand dossier « ${options.front.libelle} »${options.front.depuis ? ` (ouvert en ${options.front.depuis})` : ''} et veut, en deux minutes, savoir où il en est aujourd'hui (${options.aujourdhui}). Ce n'est pas un cours : il connaît l'histoire du dossier. Ce qu'il lui faut, c'est l'état du rapport de force et ce qui a bougé.
Structure attendue, en Markdown, sans autre titre ni préambule :
## Où on en est
3 à 5 puces. La situation actuelle, chacune avec ses sources. Ce qui a changé ces dernières semaines d'abord.
## Ce qu'il faut avoir en tête
3 à 5 puces : les ressorts qui commandent la suite (positions et lignes rouges des acteurs, contraintes, leviers, rapports de force). Seulement ce que les articles ou la chronologie étayent ; une puce sans source dit d'où elle vient (chronologie) ou n'existe pas.
## Les désaccords
1 à 3 puces : où les sources divergent sur les faits ou sur la lecture. Omets la section s'il n'y en a pas.
## À surveiller
2 à 4 puces : échéances datées et signaux concrets qui feraient basculer la lecture. Une échéance sans date sûre est dite « annoncée », pas datée.
${
    avecLecture
      ? `## Face à ta lecture
Confronte les articles à SA lecture (état des lieux et thèse, fournis plus bas). 2 à 5 puces, chacune commençant par l'une de ces étiquettes en gras :
- **Conforte** : un fait récent qui appuie sa thèse.
- **Contredit** : un fait récent qui la contredit ou l'affaiblit. Commence par ceux-là.
- **A vieilli** : une phrase de son état des lieux que l'actualité a dépassée ; cite-la courte entre guillemets et dis ce qui a changé.
- **Absent** : un acteur ou une dimension qui pèse dans les articles et que sa lecture ignore.
Ne reformule pas sa thèse, ne lui en propose pas une autre.
${
          avecIndicateurs
            ? `## Ses indicateurs
Une puce par indicateur, dans l'ordre : l'indicateur recopié en italique, puis « bouge », « immobile » ou « rien dans les sources », et le fait qui le montre avec sa référence. N'invente aucun mouvement.
`
            : ''
        }`
      : ''
  }${
    options.risques
      ? `## Face au risque pays
1 à 3 puces. ${CONSIGNE_RISQUES} Si rien ne s'en écarte, une seule puce : « Cohérent avec » l'organisme et la date de la fiche.
`
      : ''
  }Une chronologie « non vérifiée » ne porte jamais seule une affirmation.`;
  const message = `## Affaires des dernières semaines (une ligne par sujet, la plus récente)
${lignes.slice(0, nbAffaires).join('\n') || '(aucune)'}

## Analyses de fond (revues, think tanks, institutions)
${lignes.slice(nbAffaires).join('\n') || '(aucune)'}

## Chronologie du dossier
${options.chronologie.length ? options.chronologie.map(ligneJalon).join('\n') : '(aucun jalon enregistré)'}${
    avecLecture ? `\n\n## Sa lecture (ses dossiers rattachés)\n${blocDossiers(dossiers)}` : ''
  }${options.risques ? `\n\n## Évaluations de risque pays (ses fiches)\n${options.risques}` : ''}`;
  return { systeme, message, refs };
}

// ── Grand dossier : « Le fond » (acteurs, enjeux, N.B. historiques) ─────

/**
 * Fiche de fond d'un grand dossier : qui pèse, ce qui se joue, l'histoire qui l'éclaire. C'est la
 * seule sortie où l'histoire est demandée (exception voulue par MOH au « pas de rappel » du
 * profil) : elle doit servir à lire l'actualité, jamais faire un cours. Deux matériaux, tracés :
 * les articles (références [a12]) et la mémoire du modèle, marquée « (mémoire) » et à vérifier.
 */
export function promptFond(options: {
  front: { libelle: string; depuis?: string | undefined };
  analyses: ArticleContexte[];
  affaires: ArticleContexte[];
  chronologie: JalonContexte[];
  aujourdhui: string;
}): PromptBriefing {
  const { texte, refs } = blocArticles([...options.analyses, ...options.affaires]);
  const lignes = texte.split('\n');
  const nbAnalyses = options.analyses.length;
  const systeme = `Ton lecteur est un analyste géopolitique confirmé, qui publie ses propres analyses. Il construit sa fiche de fond sur le grand dossier « ${options.front.libelle} »${options.front.depuis ? ` (ouvert en ${options.front.depuis})` : ''}, aujourd'hui ${options.aujourdhui} : qui pèse, ce qui se joue, et l'histoire sans laquelle on lit mal l'actualité.
Ici, et seulement ici, l'histoire est demandée : pour lui elle est la clé de lecture. Mais pas de manuel : chaque élément doit éclairer ce qui se passe aujourd'hui.

Deux matériaux, toujours tracés :
- les articles fournis : chaque fait qui en vient porte sa référence, sous la forme [a12] (plusieurs : [a12][a31]). N'invente jamais de référence ;
- ta propre connaissance : tout ce qui en vient finit par « (mémoire) ». Un fait dont tu n'es pas certain ne figure pas. Dates à la précision dont tu es sûr (année seule si besoin), aucun chiffre approximatif présenté comme exact.
Les analyses de fond (revues, think tanks) priment pour les positions et les enjeux ; l'actualité sert à dater ce qui a bougé. Quand les sources divergent sur la position d'un acteur, dis-le.
Français précis et dense, phrases courtes, pas d'emphase, pas de « il faut ».

Structure attendue, en Markdown, sans autre titre ni préambule :
## Les acteurs
5 à 8 acteurs (États, dirigeants, armées et groupes armés, organisations, tiers), du plus déterminant au moins déterminant. Pour chacun, un titre ### avec son nom, puis quatre puces d'une ligne :
- **Veut** : son objectif réel, pas son discours.
- **Ligne rouge** : ce qu'il ne peut pas accepter.
- **Leviers** : ce qu'il a en main.
- **Contraintes** : ce qui le freine (intérieur, économie, armée, alliés).
## Les enjeux
3 à 5 puces : ce qui se joue réellement (territoire, sécurité, ressources, ordre régional, précédent juridique, crédibilité), au-delà du récit officiel. Chacune commence par l'enjeu en gras.
## N.B. historiques
6 à 10 puces, dans l'ordre chronologique, y compris très antérieures à l'ouverture du dossier quand c'est là que se trouve la clé (siècles si nécessaire). Choisis les faits qui expliquent les représentations des acteurs (mémoire, griefs, mythes nationaux) et les structures (frontières, peuplement, dépendances, traités). Pas la date que tout le monde cite sans dire ce qu'elle explique. Format exact de chaque puce :
- **N.B. (date) — intitulé court.** Le fait, une ou deux phrases. *Aujourd'hui :* ce qu'il éclaire dans le dossier actuel.
## Les lectures qui s'opposent
2 ou 3 puces : les grilles d'interprétation qui s'affrontent dans les analyses (par exemple réaliste contre libérale, ou deux récits nationaux), avec qui les porte. Omets la section si les articles n'en montrent pas.`;
  const message = `## Analyses de fond (revues, think tanks, institutions)
${lignes.slice(0, nbAnalyses).join('\n') || '(aucune)'}

## Actualité récente (une ligne par sujet)
${lignes.slice(nbAnalyses).join('\n') || '(aucune)'}

## Chronologie déjà enregistrée (ne la recopie pas)
${options.chronologie.length ? options.chronologie.map(ligneJalon).join('\n') : '(aucun jalon enregistré)'}`;
  return { systeme, message, refs };
}

// ── Lecture de la semaine : relier la semaine, ses dossiers, et un angle à écrire ─────

export interface PieceContexte {
  titre: string;
  these: string;
  statut: string;
}

/** Un angle d'analyse proposé par la lecture de la semaine. */
export interface AngleHebdo {
  titre: string;
  /** Thèse contestable, à éprouver dans l'atelier. */
  these: string;
  /** Pourquoi cette semaine (Markdown, références résolues en liens). */
  pourquoi: string;
  /** La lecture dominante que l'angle prend à contre-pied. */
  contrePied: string;
  /** Articles d'appui (identifiants). */
  articleIds: string[];
}

/**
 * Lecture hebdomadaire : ce qui relie les affaires de la semaine (pas un résumé par affaire),
 * les signaux faibles, le delta pour ses dossiers et ses analyses en cours, et trois angles
 * à écrire. Les angles reviennent en JSON pour devenir des idées dans l'atelier.
 */
export function promptHebdo(options: {
  semaine: { debut: string; fin: string };
  affaires: AffaireContexte[];
  analyses: ArticleContexte[];
  dossiers: DossierContexte[];
  enCours: PieceContexte[];
  publiees: string[];
}): PromptBriefing {
  const affaires = options.affaires.map((a) => ({
    ...a.article,
    resume: `${a.article.resume}${a.apport ? ` [neuf : ${a.apport}]` : ''} [sujet : ${a.titre}, ${a.nbSources} sources]`,
  }));
  const { texte, refs } = blocArticles([...affaires, ...options.analyses]);
  const lignes = texte.split('\n');
  const nbAffaires = affaires.length;
  const avecDossiers = options.dossiers.length > 0;
  const avecEnCours = options.enCours.length > 0;
  const systeme = `${PROFIL_LECTEUR}

C'est sa lecture de la semaine (du ${options.semaine.debut} au ${options.semaine.fin}). Il a lu les briefings quotidiens : ne refais pas la revue de presse, ne résume pas les affaires une à une. Ton travail : relier, puis lui donner de quoi écrire. Il publie une analyse par semaine ; un bon angle est contestable, daté par l'actualité de la semaine, et peu traité par les sources dominantes.

Structure attendue, en Markdown, sans autre titre ni préambule :
## Ce qui relie la semaine
3 à 5 puces. Chacune commence par le fil en gras (une dynamique, un rapport de force, une contradiction) et montre comment plusieurs affaires, souvent de régions différentes, en relèvent. Une puce qui ne relie qu'une affaire n'a pas sa place.
## Signaux faibles
2 à 4 puces : ce qui est passé presque inaperçu (une source, un détail, une analyse de fond) et pourrait compter. Dis pourquoi en une phrase.
## Ce que les sources ne disent pas
1 à 3 puces : où la couverture de la semaine est déséquilibrée (une seule lecture, une région ou un acteur absent, un consensus trop rapide).
${
    avecDossiers
      ? `## Pour tes dossiers
Une puce par dossier qui a bougé : le titre du dossier en gras, ce qui change pour SA lecture (état des lieux, thèse, indicateurs). Omets les dossiers immobiles ; dis-le en une ligne s'ils le sont tous.
`
      : ''
  }${
    avecEnCours
      ? `## Pour tes analyses en cours
Une puce par analyse en cours que la semaine nourrit ou fragilise : son titre en gras, ce qui l'appuie ou la contredit, avec les références. Omets les autres.
`
      : ''
  }## Angles
Puis, et seulement à la toute fin, un bloc \`\`\`json contenant exactement :
{"angles":[{"titre":"…","these":"…","pourquoi":"…","contrePied":"…","refs":["a3","a12"]}]}
Trois angles, différents par la région ou par la nature (un seul peut toucher un grand dossier évident). Pour chacun :
- titre : titre provisoire d'analyse, 12 mots au plus, pas de point d'interrogation racoleur ;
- these : une thèse contestable en une phrase, qu'il pourra défendre ou réfuter ;
- pourquoi : pourquoi cette semaine, une phrase, avec références [a12] ;
- contrePied : la lecture dominante que l'angle conteste, une phrase ;
- refs : 3 à 6 références d'appui prises dans la liste.
N'en propose aucun qui recouvre une analyse en cours ou déjà publiée (listées plus bas).`;
  const message = `## Affaires de la semaine (une ligne par sujet, les plus couvertes)
${lignes.slice(0, nbAffaires).join('\n') || '(aucune)'}

## Analyses de fond de la semaine (revues, think tanks, institutions)
${lignes.slice(nbAffaires).join('\n') || '(aucune)'}${avecDossiers ? `\n\n## Sa lecture (ses dossiers actifs)\n${blocDossiers(options.dossiers)}` : ''}

## Ses analyses en cours
${avecEnCours ? options.enCours.map((p) => `- ${p.titre} (${p.statut})${p.these.trim() ? ` : ${p.these.trim().replace(/\n+/g, ' ')}` : ''}`).join('\n') : '(aucune)'}

## Ses analyses publiées récemment
${options.publiees.length ? options.publiees.map((t) => `- ${t}`).join('\n') : '(aucune)'}`;
  return { systeme, message, refs };
}

// ── Synthèse de la semaine pour les visiteurs : à la manière des synthèses mensuelles de Diploweb ─────

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « 2026-12-01 » → « 1er décembre 2026 ». */
export function dateEnLettres(jour: string): string {
  const [a, m, j] = jour.split('-').map(Number) as [number, number, number];
  return `${j === 1 ? '1er' : j} ${MOIS[m - 1]} ${a}`;
}

/**
 * Synthèse de l'actualité internationale de la semaine, pour les visiteurs (aucun dossier, aucune
 * pièce). Forme calquée sur les synthèses mensuelles d'Axelle Degans sur Diploweb (novembre 2026
 * relue le 05/12/2026) : un chapeau, une ligne de sommaire, des blocs thématiques sous des
 * intertitres éditoriaux, des paragraphes qui s'ouvrent sur le pays, la date dans la phrase, des
 * citations courtes, puis « Ne pas oublier » et « Bonnes nouvelles ». Aucune référence dans le texte.
 */
export function promptSynthese(options: { semaine: { debut: string; fin: string }; affaires: AffaireContexte[]; analyses: ArticleContexte[] }): PromptBriefing {
  const affaires = options.affaires.map((a) => ({
    ...a.article,
    resume: `${a.article.resume}${a.apport ? ` [neuf : ${a.apport}]` : ''} [sujet : ${a.titre}, ${a.nbSources} sources]`,
  }));
  const { texte, refs } = blocArticles([...affaires, ...options.analyses]);
  const lignes = texte.split('\n');
  const nbAffaires = affaires.length;
  const debut = dateEnLettres(options.semaine.debut);
  const fin = dateEnLettres(options.semaine.fin);
  const systeme = `Tu écris la synthèse de l'actualité internationale de la semaine du ${debut} au ${fin}, pour un public cultivé qui suit la géopolitique : étudiants de classes préparatoires et d'université, candidats aux concours, curieux. Ils n'ont pas lu la presse de la semaine.

Tu écris exactement à la manière des synthèses mensuelles de l'actualité internationale publiées sur Diploweb (celles d'une professeure de géopolitique en classes préparatoires), ramenées à une semaine.

Forme, en Markdown, sans titre principal (l'écran l'affiche) :
1. Un chapeau de deux phrases, adressé au lecteur : ce que cette synthèse lui donne (faire le point sur la semaine, préparer un oral, une copie, un concours). Il ne résume pas le contenu.
2. Une ligne qui commence par « Au sommaire : » et énumère les intertitres séparés par des points-virgules, terminée par « etc. ».
3. Six à neuf blocs thématiques, chacun sous un intertitre « ## ». Les intertitres sont des formules éditoriales courtes, jamais des noms de régions ni des étiquettes neutres : un jeu de mots, une image, une accroche qui donne la thèse du bloc (sur le modèle de « Le sort des urnes », « Purges à la chinoise », « Un autre monde... »). Points de suspension permis. L'ordre est thématique, pas géographique : un bloc peut rapprocher plusieurs pays qui relèvent du même mouvement (des élections, une guerre, une recomposition d'alliances, la puissance chinoise, le climat, les technologies...). Commence par le bloc le plus marquant de la semaine.
4. Dans chaque bloc, un à quatre paragraphes de 60 à 150 mots, en prose continue : aucune puce, aucun gras, aucun tableau. Presque chaque paragraphe s'ouvre sur le pays ou le lieu : « En Bulgarie, », « Au Paraguay, », « Aux États-Unis, », « L'Espagne ... », « Le Danemark ... ». La date n'ouvre jamais le paragraphe ; elle se glisse dans la première phrase (« le 2 décembre 2026 », « en début de semaine », « fin novembre 2026 »), l'année toujours en entier.
5. Un bloc « ## Ne pas oublier » : un ou deux paragraphes très courts (30 à 50 mots) sur une situation qui sort des radars (un conflit oublié, un otage, une crise humanitaire), si les extraits en donnent une. Sinon, omets-le.
6. Un dernier bloc « ## Bonnes nouvelles » : deux ou trois paragraphes très courts (30 à 50 mots), une nouvelle positive chacun (un accord, une découverte, une inauguration, une libération, une réussite à portée internationale), le lieu entre parenthèses, sur un ton admiratif qui peut finir par « Bravo ! » ou un point d'exclamation. Seulement des faits présents dans les extraits ; s'il n'y en a aucun, omets le bloc.
Pas de conclusion générale, pas de signature, pas de mention de copyright, pas de lien.

Style :
- Présent de narration pour les faits de la semaine, passé composé pour ce qui est achevé, futur ou conditionnel pour les suites (« devrait », « pourrait »).
- Phrases amples, avec subordonnées et incises entre tirets, qui relient les faits : « car », « alors que », « donc », « or », « ainsi », « désormais », « en miroir ». Un fait sert de signal d'une tendance plus large (« Désormais, peu de pays... »).
- Analyse engagée : des jugements nets mais fondés, des comparaisons, une image de temps en temps. Une question rhétorique peut clore un bloc. Des « d'abord... ensuite... » structurent un enjeu.
- Citations courtes entre guillemets français « », tirées des extraits (mots d'un dirigeant, formule officielle), sans longue attribution.
- Chiffres en chiffres pour les données (« 58 % », « 258 sièges », « 167 milliards d'euros »), petits nombres en lettres. Termes étrangers en italique (*mid-terms*).
- Un peu de contexte quand le lecteur en a besoin pour comprendre (une demi-phrase, pas un cours) : le public n'est pas spécialiste.
- Entre 1 200 et 1 800 mots en tout.

Exactitude, sans exception :
- N'utilise que les faits des extraits fournis ; n'invente ni fait, ni chiffre, ni date, ni citation. Les extraits sont des chapôs de presse, parfois tronqués : ce qui est rapporté reste rapporté (« selon », « affirme »).
- Garde les mots des sources pour nommer les acteurs : des « forces armées régionales » ne deviennent pas des « milices », deux navires touchés ne font pas un « blocus ».
- Les références [a12] des extraits servent à toi seul : n'en écris aucune dans le texte.
- Ne parle ni de toi, ni des sources, ni de « cette synthèse » ailleurs que dans le chapeau.`;
  const message = `## Affaires de la semaine (une ligne par sujet, les plus couvertes, dans l'ordre du temps)
${lignes.slice(0, nbAffaires).join('\n') || '(aucune)'}

## Analyses de fond de la semaine (revues, think tanks, institutions)
${lignes.slice(nbAffaires).join('\n') || '(aucune)'}`;
  return { systeme, message, refs };
}

/** Nettoie la synthèse : retire un éventuel titre « # », les références et les blocs de code. */
export function lireReponseSynthese(texte: string): string {
  return texte
    .replace(/```[\s\S]*?```/g, '')
    .replace(/^#\s.*$/m, '')
    .replace(/ *\[a\d+(?:\s*[,;]\s*a\d+)*\]/g, '')
    .replace(/ +([.,])/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const coupe = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/**
 * Sépare la lecture (Markdown, références résolues) des angles (bloc JSON final). Si le bloc
 * manque ou est illisible, la lecture reste et les angles sont vides : jamais d'échec total.
 */
export function lireReponseHebdo(texte: string, refs: Map<string, ArticleContexte>): { contenu: string; angles: AngleHebdo[] } {
  const blocs = [...texte.matchAll(/```(?:json)?\s*\n?([\s\S]*?)```/g)];
  const dernier = blocs.at(-1);
  let angles: AngleHebdo[] = [];
  let corps = texte;
  if (dernier) {
    corps = texte.slice(0, dernier.index) + texte.slice(dernier.index + dernier[0].length);
    try {
      const brut = JSON.parse(dernier[1] ?? '') as { angles?: unknown };
      angles = (Array.isArray(brut.angles) ? brut.angles : [])
        .map((a: Record<string, unknown>) => ({
          titre: coupe(a.titre, 200),
          these: coupe(a.these, 600),
          pourquoi: resoudreReferences(coupe(a.pourquoi, 600), refs),
          contrePied: coupe(a.contrePied, 400),
          articleIds: [
            ...new Set(
              (Array.isArray(a.refs) ? a.refs : [])
                .map((r: unknown) => refs.get(String(r).replace(/[[\]\s]/g, ''))?.id)
                .filter((id: string | undefined): id is string => Boolean(id)),
            ),
          ].slice(0, 8),
        }))
        .filter((a) => a.titre && a.these)
        .slice(0, 3);
    } catch {
      angles = [];
    }
  }
  const contenu = resoudreReferences(retirerSection(corps, 'Angles'), refs).trim();
  return { contenu, angles };
}
