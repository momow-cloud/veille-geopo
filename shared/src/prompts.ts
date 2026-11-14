/**
 * Consignes envoyées au modèle. C'est ici que se règle le ton des briefings
 * et de l'atelier : un lecteur expert, qui veut le delta, pas un cours.
 */
import type { ActionAtelier } from './constantes.ts';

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
}

const PROFIL_LECTEUR = `Ton lecteur est un analyste géopolitique confirmé (plusieurs années de travail sur les grands dossiers). Il publie ses propres analyses.
Règles absolues :
- Aucune définition, aucun rappel historique, aucun contexte qu'un spécialiste connaît déjà.
- Tu ne penses pas à sa place : tu fais gagner du temps sur la veille et tu le challenges. Pas de conclusion définitive, pas de « il faut ».
- Chaque fait est rattaché à sa source avec la référence fournie, sous la forme [a12]. Plusieurs sources : [a12][a31]. N'invente jamais de référence ni de fait absent des extraits.
- Les extraits sont des chapôs de presse, parfois tronqués : distingue ce qui est établi de ce qui est rapporté ou supposé.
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

function blocDossiers(dossiers: DossierContexte[]): string {
  return dossiers
    .map(
      (d) =>
        `### ${d.titre}\nMots-clés : ${d.motsCles.join(', ') || '—'}\nCe que le lecteur sait déjà :\n${d.etat.trim() || '(état des lieux non rédigé : considère qu’il connaît le dossier dans ses grandes lignes)'}`,
    )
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
}): PromptBriefing {
  const { texte, refs } = blocArticles(options.articles);
  const avecDossiers = options.dossiers.length > 0;
  // Sans dossier, Gemini inventait des « dossiers suivis » (vu sur le premier briefing réel).
  const sectionDossiers = avecDossiers
    ? `## Dossiers suivis
Pour chaque dossier où il se passe quelque chose de NOUVEAU : un titre ### avec son nom, puis des puces courtes :
- **Ce qui bouge** : faits nouveaux, chiffres, déclarations, décisions.
- **Ce qui contredit ou nuance** son état des lieux, s'il y a lieu.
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
2 à 5 faits mineurs, isolés ou périphériques, qui pourraient compter. Dis pourquoi en une demi-phrase et marque l'incertitude.
## Désaccords entre sources
Quand des sources divergent sur un fait, un chiffre ou une lecture : qui dit quoi, en une ou deux lignes chacun. Si aucun désaccord réel, omets la section.
## Angles possibles
2 à 4 questions ou hypothèses à tester qui pourraient nourrir une analyse publiée. Formule-les comme des pistes, pas comme des thèses.

Ignore les faits divers, le sport, la culture et la politique intérieure sans portée internationale.`;

  const message = `${avecDossiers ? `## Dossiers suivis et état des connaissances du lecteur\n${blocDossiers(options.dossiers)}\n\n` : ''}## Briefing de la veille (pour éviter les redites)
${options.briefingPrecedent?.trim() ? options.briefingPrecedent.trim().slice(0, 6000) : '(aucun)'}

## Articles des dernières 24 heures (${options.articles.length})
${texte}`;
  return { systeme, message, refs };
}

const CONSIGNES_ATELIER: Record<ActionAtelier, string> = {
  plan: `Propose 2 plans possibles et contrastés (pas des variantes cosmétiques) pour l'analyse, chacun en 3 ou 4 parties avec une phrase de problématique.
Pour chaque partie : l'idée directrice en une ligne et les références qui l'appuient. Signale la partie la plus fragile de chaque plan.`,
  contradiction: `Joue l'avocat du diable contre sa thèse. Donne les 4 à 6 objections les plus sérieuses qu'un spécialiste lui opposerait, du plus fort au plus faible.
Pour chacune : l'argument, ce qui l'appuie dans les extraits (références) ou en dehors (dis-le), et ce qu'il faudrait vérifier pour y répondre.`,
  angles: `Propose 4 à 6 angles d'analyse peu traités par les sources fournies (échelle, acteur, temporalité, comparaison, conséquence de second ordre…).
Pour chaque angle : la question en une ligne, pourquoi il est sous-exploité, et quel type de données ou de source permettrait de le traiter.`,
  'angles-morts': `Relis la thèse, les notes et le brouillon. Liste ce qui manque : acteurs absents, hypothèses implicites, faits contradictoires dans les extraits, risques de biais (sources d'un seul camp, d'une seule langue…), chiffres à vérifier.
Sois direct et concret, une ligne par point.`,
};

export function promptAtelier(options: {
  action: ActionAtelier;
  titre: string;
  these: string;
  brouillon: string;
  notes: string[];
  articles: ArticleContexte[];
}): PromptBriefing {
  const { texte, refs } = blocArticles(options.articles);
  const systeme = `${PROFIL_LECTEUR}

Il prépare une analyse. Tu l'aides à structurer et à éprouver SA réflexion, tu ne rédiges pas à sa place : ni introduction, ni paragraphe prêt à publier.

${CONSIGNES_ATELIER[options.action]}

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
${texte || '(aucun)'}`;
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

export function resoudreReferences(texte: string, refs: Map<string, ArticleContexte>): string {
  return texte.replace(/\[(a\d+(?:\s*[,;]\s*a\d+)*)\]/g, (_, groupe: string) =>
    groupe
      .split(/[,;]/)
      .map((r) => refs.get(r.trim()))
      .filter((a): a is ArticleContexte => Boolean(a))
      .map((a) => `[${a.source}](${a.url})`)
      .join(' '),
  ).replace(/ +([.,;])/g, '$1');
}
