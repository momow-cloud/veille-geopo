/**
 * Source de vérité du modèle de données, partagée par le collecteur,
 * le Worker et le front. Un changement ici se répercute partout.
 */
import { z } from 'zod';
import { FRONTS } from './catalogue.ts';
import { ACTIONS_ATELIER, MOTIFS_INUTILE, MOTIFS_UTILE, REGIONS, STATUTS_PIECE, THEMES, TYPES_AVIS, TYPES_SOURCE } from './constantes.ts';

export * from './constantes.ts';

/** Une source telle que décrite dans config/sources.yaml. */
export const sourceSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, 'identifiant en minuscules, chiffres et tirets'),
  nom: z.string().min(1),
  url: z.url(),
  site: z.url().optional(),
  langue: z.enum(['fr', 'en', 'de', 'es', 'it', 'ar', 'autre']).default('fr'),
  type: z.enum(TYPES_SOURCE).default('media'),
  payant: z.boolean().default(false),
  /** Régions ajoutées d'office à chaque article (source spécialisée). */
  regions: z.array(z.enum(REGIONS)).default([]),
  actif: z.boolean().default(true),
});
export type Source = z.infer<typeof sourceSchema>;

export const fichierSourcesSchema = z.object({
  sources: z.array(sourceSchema).min(1),
});

/** Un article tel qu'envoyé par le collecteur : jamais le texte intégral. */
export const articleSchema = z.object({
  id: z.string().length(16),
  sourceId: z.string(),
  url: z.url(),
  titre: z.string().min(1).max(500),
  resume: z.string().max(800),
  publieLe: z.string(), // ISO 8601
  langue: z.string(),
  regions: z.array(z.enum(REGIONS)),
  themes: z.array(z.enum(THEMES)),
  payant: z.boolean(),
});
export type Article = z.infer<typeof articleSchema>;

/** Résultat d'une tentative de collecte pour une source. */
export const santeSchema = z.object({
  sourceId: z.string(),
  ok: z.boolean(),
  erreur: z.string().max(500).optional(),
  nbArticles: z.number().int().nonnegative(),
  dureeMs: z.number().int().nonnegative(),
  le: z.string(),
});
export type Sante = z.infer<typeof santeSchema>;

export const ingestionSchema = z.object({
  sources: z.array(sourceSchema).max(300).default([]),
  sante: z.array(santeSchema).max(300).default([]),
  articles: z.array(articleSchema).max(200).default([]),
});
export type Ingestion = z.infer<typeof ingestionSchema>;

export const briefingEntrantSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  modele: z.string(),
  contenu: z.string().min(1).max(60_000),
  nbArticles: z.number().int().nonnegative(),
  /** Version des visiteurs (sans les dossiers de MOH). */
  public: z.boolean().optional(),
});
export type BriefingEntrant = z.infer<typeof briefingEntrantSchema>;

export const dossierSchema = z.object({
  titre: z.string().min(1).max(120),
  /** État des lieux rédigé par l'utilisateur : ce qu'il sait déjà. */
  etat: z.string().max(6000).default(''),
  motsCles: z.array(z.string().min(2).max(60)).max(30).default([]),
  actif: z.boolean().default(true),
  /** Sa thèse provisoire : confrontée à l'actualité par « L'essentiel » et le briefing. */
  these: z.string().max(2000).default(''),
  /** Ce qui le ferait changer d'avis : le briefing signale quand l'un de ces signaux bouge. */
  indicateurs: z.array(z.string().trim().min(3).max(200)).max(8).default([]),
  /** Grand dossier du catalogue (f-ukraine…) que ce dossier éclaire. */
  frontId: z
    .string()
    .refine((id) => FRONTS.some((f) => f.id === id), 'grand dossier inconnu')
    .nullable()
    .default(null),
});
export type DossierEntrant = z.infer<typeof dossierSchema>;
/** Ce que le front envoie : les champs ayant une valeur par défaut sont facultatifs. */
export type DossierSaisi = z.input<typeof dossierSchema>;

export const noteSchema = z.object({
  texte: z.string().min(1).max(10_000),
  articleIds: z.array(z.string().length(16)).max(50).default([]),
  dossierId: z.string().nullable().default(null),
  pieceId: z.string().nullable().default(null),
});
export type NoteEntrante = z.infer<typeof noteSchema>;

export const pieceSchema = z.object({
  titre: z.string().min(1).max(200),
  these: z.string().max(2000).default(''),
  statut: z.enum(STATUTS_PIECE).default('idee'),
  articleIds: z.array(z.string().length(16)).max(40).default([]),
  brouillon: z.string().max(100_000).default(''),
  /** Jour de publication (AAAA-MM-JJ). Absent : le Worker garde le sien ou met aujourd'hui. */
  publieLe: z.iso.date().nullable().default(null),
  /** Où l'analyse a paru (vide tant qu'elle n'est pas en ligne). */
  lien: z.union([z.literal(''), z.url({ protocol: /^https?$/ }).max(500)]).default(''),
});
export type PieceEntrante = z.infer<typeof pieceSchema>;

/** Résultat du regroupement en sujets, envoyé par le collecteur. */
export const sujetsEntrantSchema = z.object({
  /** Sujets créés ou dont le titre change. */
  sujets: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        titre: z.string().max(200).nullable(),
      }),
    )
    .max(1000)
    .default([]),
  attributions: z
    .array(
      z.object({
        articleId: z.string().length(16),
        sujetId: z.string().min(1).max(40),
      }),
    )
    .max(1000)
    .default([]),
  /** Sujet `de` absorbé par `vers` (même événement, souvent dans une autre langue). */
  fusions: z
    .array(
      z.object({
        de: z.string().min(1).max(40),
        vers: z.string().min(1).max(40),
      }),
    )
    .max(200)
    .default([]),
  /** apport null = l'article n'apporte rien de neuf. */
  apports: z
    .array(
      z.object({
        articleId: z.string().length(16),
        apport: z.string().max(600).nullable(),
      }),
    )
    .max(500)
    .default([]),
  /** Sujets liés (mêmes acteurs, autre épisode) : remplace la liste enregistrée du sujet. */
  liens: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        lies: z.array(z.string().min(1).max(40)).max(5),
      }),
    )
    .max(1000)
    .default([]),
  /** Tri géopolitique : horsChamp = faits divers, sport, culture… (masqué du fil, jamais supprimé). */
  tri: z
    .array(z.object({ articleId: z.string().length(16), horsChamp: z.boolean() }))
    .max(1000)
    .default([]),
});
export type SujetsEntrant = z.infer<typeof sujetsEntrantSchema>;

/** Date d'un jalon, à la précision connue : AAAA, AAAA-MM ou AAAA-MM-JJ. */
export const dateJalonSchema = z.string().regex(/^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/, 'date AAAA, AAAA-MM ou AAAA-MM-JJ');

/** Jalon saisi ou modifié dans l'app. */
export const jalonSchema = z.object({
  date: dateJalonSchema,
  texte: z.string().trim().min(3).max(300),
  portee: z.string().trim().max(300).default(''),
  aVerifier: z.boolean().default(false),
  /** Grand moment du dossier, montré en tête de sa page. */
  majeur: z.boolean().default(false),
});
export type JalonEntrant = z.infer<typeof jalonSchema>;

/** Jalons repérés à la collecte, envoyés par le collecteur. */
export const jalonsEntrantSchema = z.object({
  /** Date ISO du passage (enregistrée même sans jalon : le passage suivant part de là). */
  passage: z.string(),
  jalons: z
    .array(
      z.object({
        front: z.string().min(1).max(40),
        date: dateJalonSchema,
        texte: z.string().min(3).max(300),
        portee: z.string().max(300).default(''),
        sujetId: z.string().min(1).max(40).nullable().default(null),
      }),
    )
    .max(60)
    .default([]),
});
export type JalonsEntrant = z.infer<typeof jalonsEntrantSchema>;

/** Historique d'un grand dossier proposé de mémoire par Gemini (collecteur) : tout « à vérifier ». */
export const histoireEntranteSchema = z.object({
  front: z.string().min(1).max(40),
  jalons: z
    .array(
      z.object({
        date: dateJalonSchema,
        texte: z.string().min(3).max(300),
        portee: z.string().max(300).default(''),
        majeur: z.boolean().default(false),
      }),
    )
    .max(30)
    .default([]),
});
export type HistoireEntrante = z.infer<typeof histoireEntranteSchema>;

/** Jalons d'une période passée tirés des titres de presse (collecteur) : origine « presse », à vérifier. */
export const rattrapageEntrantSchema = z.object({
  front: z.string().min(1).max(40),
  jalons: z
    .array(
      z.object({
        date: dateJalonSchema,
        texte: z.string().min(3).max(300),
        portee: z.string().max(300).default(''),
        majeur: z.boolean().default(false),
        lien: z.string().url().max(2000).nullable().default(null),
      }),
    )
    .max(40)
    .default([]),
});
export type RattrapageEntrant = z.infer<typeof rattrapageEntrantSchema>;

/**
 * Avis sur une sortie de l'IA. `cle` désigne une version précise (une fiche refaite est un autre
 * avis) ; `contenu` en garde une copie, car les fiches en cache sont écrasées quand on les refait.
 */
export const avisSchema = z.object({
  cle: z
    .string()
    .min(3)
    .max(200)
    .regex(/^[a-z]+:[\w:.\-]+$/),
  type: z.enum(TYPES_AVIS),
  /** Action de l'atelier, grand dossier, sujet, date… : de quoi regrouper. */
  detail: z.string().max(120).default(''),
  verdict: z.union([z.literal(1), z.literal(-1)]),
  motifs: z
    .array(z.enum([...MOTIFS_UTILE, ...MOTIFS_INUTILE]))
    .max(6)
    .default([]),
  commentaire: z.string().max(1000).default(''),
  modele: z.string().max(80).default(''),
  contenu: z.string().max(40_000).default(''),
});
export type AvisEntrant = z.infer<typeof avisSchema>;
