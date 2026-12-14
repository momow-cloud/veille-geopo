/**
 * Fiches de risque pays (Bpifrance Assurance Export, ou autre organisme) : MOH dépose le PDF
 * qu'il a téléchargé lui-même, Gemini en tire une fiche courte, le PDF n'est jamais gardé.
 *
 * Contraintes du projet : pas de scraping (le dépôt est manuel), jamais le texte intégral
 * (points reformulés, 600 caractères au plus en tout), lien vers la source.
 */
import { z } from 'zod';
import { ageFiche, JOURS_FICHE_ANCIENNE, MAX_CARACTERES_POINTS, moisFiche, TAILLE_MAX_PDF, type FicheRisque, type NoteRisque } from './constantes.ts';

export { ageFiche, JOURS_FICHE_ANCIENNE, MAX_CARACTERES_POINTS, TAILLE_MAX_PDF, type FicheRisque, type NoteRisque };

export const ficheRisqueMajSchema = z.object({
  lien: z.union([z.url().max(500), z.literal('')]).optional(),
  dateFiche: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/).optional(),
});

export const depotRisqueSchema = z.object({
  /** Contenu du PDF en base64 (sans préfixe data:). */
  pdf: z.string().min(100).max(Math.ceil((TAILLE_MAX_PDF * 4) / 3) + 8),
  lien: z.union([z.url().max(500), z.literal('')]).default(''),
});
export type DepotRisque = z.infer<typeof depotRisqueSchema>;

export function promptRisque(aujourdhui: string): { systeme: string; message: string } {
  const systeme = `Tu lis une fiche d'analyse de risque pays (assureur-crédit, agence d'export, banque publique) pour un analyste géopolitique confirmé. Il garde de la fiche une trace courte qui lui sert à confronter l'actualité et ses propres analyses à cette évaluation.

Règles :
- N'invente rien. Une note, une date ou une tendance absente du document reste vide.
- Les notes sont recopiées telles quelles avec leur échelle (« 6/7 », « C », « élevé »), jamais converties ni interprétées.
- Les points de vigilance sont REFORMULÉS en tes mots, jamais recopiés : 3 à 5 puces, chacune une phrase dense de 150 caractères au plus. Ce qui motive la note : fragilités politiques, sécuritaires, financières, de balance des paiements, de gouvernance. Pas de généralités (« contexte incertain »).
- Français précis, sans emphase.

Réponds uniquement par un objet JSON :
{"pays": "code ISO 3166 alpha-3", "nom": "nom du pays en français", "organisme": "auteur de la fiche", "dateFiche": "AAAA-MM-JJ, AAAA-MM ou AAAA", "notes": [{"libelle": "…", "valeur": "…"}], "tendance": "…", "points": ["…"]}
Si le document n'est pas une analyse de risque pays, réponds {"erreur": "ce que c'est, en quelques mots"}.`;
  const message = `Aujourd'hui : ${aujourdhui}. Voici la fiche jointe. Extrais-la selon les règles.`;
  return { systeme, message };
}

const chaine = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const DATE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;

/** Coupe les points pour tenir dans MAX_CARACTERES_POINTS (un point coupé finit par « … »). */
export function plafonnerPoints(points: string[], max = MAX_CARACTERES_POINTS): string[] {
  const garde: string[] = [];
  let reste = max;
  for (const p of points) {
    if (reste < 40) break;
    if (p.length <= reste) {
      garde.push(p);
      reste -= p.length;
    } else {
      garde.push(`${p.slice(0, reste - 1).trimEnd()}…`);
      break;
    }
  }
  return garde;
}

export type ExtractionRisque =
  | { ok: true; fiche: Omit<FicheRisque, 'lien' | 'modele' | 'creeLe' | 'majLe'> }
  | { ok: false; erreur: string };

/** JSON.parse, puis une seconde tentative après les écarts fréquents des modèles (\', contrôles bruts, virgule finale). */
function jsonTolerant(texte: string): Record<string, unknown> | undefined {
  for (const t of [texte, texte.replace(/\\'/g, "'").replace(/[\u0000-\u001f]+/g, ' ').replace(/,\s*([}\]])/g, '$1')]) {
    try {
      const v = JSON.parse(t) as unknown;
      if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
    } catch {
      // essai suivant
    }
  }
  return undefined;
}

/** Lit la réponse de Gemini ; refuse ce qui n'a pas de pays identifiable. */
export function lireReponseRisque(texte: string): ExtractionRisque {
  const debut = texte.indexOf('{');
  const fin = texte.lastIndexOf('}');
  const brut = debut >= 0 && fin > debut ? jsonTolerant(texte.slice(debut, fin + 1)) : undefined;
  if (!brut || typeof brut !== 'object') {
    const apercu = texte.replace(/\s+/g, ' ').slice(0, 160);
    return { ok: false, erreur: `Réponse de Gemini illisible${fin <= debut ? ' (JSON incomplet, sans doute tronqué)' : ''}. Début : « ${apercu} »` };
  }
  if (typeof brut.erreur === 'string' && brut.erreur.trim()) {
    return { ok: false, erreur: `Ce PDF ne ressemble pas à une fiche risque pays (${chaine(brut.erreur, 120)}).` };
  }
  const pays = chaine(brut.pays, 10).toUpperCase();
  if (!/^[A-Z]{3}$/.test(pays)) return { ok: false, erreur: 'Gemini n’a pas identifié le pays de la fiche.' };
  const dateFiche = chaine(brut.dateFiche, 10);
  const notes = (Array.isArray(brut.notes) ? brut.notes : [])
    .map((n) => (n && typeof n === 'object' ? { libelle: chaine((n as NoteRisque).libelle, 60), valeur: chaine((n as NoteRisque).valeur, 30) } : null))
    .filter((n): n is NoteRisque => Boolean(n?.libelle && n.valeur))
    .slice(0, 4);
  const points = plafonnerPoints(
    (Array.isArray(brut.points) ? brut.points : [])
      .map((p) => chaine(p, 220))
      .filter(Boolean)
      .slice(0, 5),
  );
  return {
    ok: true,
    fiche: {
      pays,
      nom: chaine(brut.nom, 60) || pays,
      organisme: chaine(brut.organisme, 60) || 'Bpifrance',
      dateFiche: DATE.test(dateFiche) ? dateFiche : '',
      notes,
      tendance: chaine(brut.tendance, 60),
      points,
    },
  };
}

/** Bloc à glisser dans un prompt (briefing, grand dossier, atelier). Vide sans fiche. */
export function blocRisques(fiches: Pick<FicheRisque, 'nom' | 'organisme' | 'dateFiche' | 'notes' | 'tendance' | 'points'>[], aujourdhui: string): string {
  return fiches
    .map((f) => {
      const age = ageFiche(f.dateFiche, aujourdhui);
      const date = f.dateFiche ? `fiche du ${f.dateFiche}${age != null && age > JOURS_FICHE_ANCIENNE ? `, ANCIENNE (${moisFiche(f.dateFiche, aujourdhui)} mois)` : ''}` : 'date inconnue';
      const notes = f.notes.map((n) => `${n.libelle} : ${n.valeur}`).join(' ; ') || 'pas de note';
      const tendance = f.tendance ? ` ; tendance : ${f.tendance}` : '';
      const points = f.points.map((p) => `  - ${p}`).join('\n');
      return `- ${f.nom} (${f.organisme}, ${date}) : ${notes}${tendance}${points ? `\n${points}` : ''}`;
    })
    .join('\n');
}

/** Consigne commune : comment se servir des fiches de risque dans une sortie. */
export const CONSIGNE_RISQUES = `Les évaluations de risque pays fournies (organismes publics d'assurance-crédit) sont un point de comparaison, pas une source de faits : ne les cite jamais comme preuve d'un événement. Qu'une fiche n'intègre pas un événement postérieur à sa date va de soi : ne le signale jamais. N'en parle que si un fait change le risque de payer, d'investir ou de commercer dans le pays (défaut, sanctions, contrôle des changes, guerre sur son sol, chute du régime, coupure d'une exportation vitale) ET va à l'encontre de la note ou de la tendance. Dis alors ce qui devrait bouger, dans quel sens et par quel mécanisme, en nommant l'organisme et la date de la fiche.`;

/** Codes Natural Earth (ADM0_A3, ceux des zones de la carte) qui diffèrent de l'ISO alpha-3. */
const ADM0_VERS_ISO: Record<string, string> = { PSX: 'PSE', SDS: 'SSD', KOS: 'XKX' };
export const versIso = (code: string): string => ADM0_VERS_ISO[code] ?? code;
