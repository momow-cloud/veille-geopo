/**
 * Tous les appels réseau de l'app passent par ici. Un écran n'appelle jamais fetch.
 */
import type { ActionAtelier, AvisEntrant, DepotRisque, DossierSaisi, FicheRisque, JalonEntrant, NoteEntrante, PieceEntrante } from '@veille/shared';
import type {
  Abonnement,
  Article,
  Avis,
  BilanAvis,
  Briefing,
  CompteVue,
  DetailPiece,
  DetailSujet,
  Dossier,
  Essentiel,
  Jalon,
  LectureHebdo,
  Note,
  PageGrandDossier,
  PageArticles,
  Piece,
  Precedents,
  Publication,
  SortieIa,
  Source,
  Traduction,
} from './types';
import type { Compte } from '@/stores';

export interface EtatGeneral {
  maintenant: string;
  derniereCollecte: string | null;
  sources: { ok: number; vide: number; limite: number; panne: number };
  articles24h: number;
  /** Articles écartés par le tri géopolitique ces dernières 24 h. */
  ecartes24h: number;
  briefingDuJour: string | null;
  regions24h: Record<string, number>;
  themes24h: Record<string, number>;
  dossiers: { id: string; titre: string; nouveaux24h: number }[];
}

export class ErreurApi extends Error {
  readonly statut: number;
  constructor(message: string, statut: number) {
    super(message);
    this.statut = statut;
  }
}

/** Prévenu quand la session expire (401) : l'app revient à l'écran de connexion. */
let surDeconnexion: () => void = () => {};
export const quandDeconnecte = (rappel: () => void) => {
  surDeconnexion = rappel;
};

async function appel<T>(chemin: string, init: RequestInit = {}): Promise<T> {
  let reponse: Response;
  try {
    const entetes = new Headers(init.headers);
    if (init.body) entetes.set('content-type', 'application/json');
    reponse = await fetch(`/api${chemin}`, {
      ...init,
      credentials: 'same-origin',
      headers: entetes,
    });
  } catch {
    throw new ErreurApi('Pas de connexion réseau.', 0);
  }
  const corps = (await reponse.json().catch(() => ({}))) as { erreur?: string };
  if (!reponse.ok) {
    if (reponse.status === 401 && !chemin.startsWith('/auth/')) surDeconnexion();
    throw new ErreurApi(corps.erreur ?? `Erreur ${reponse.status}`, reponse.status);
  }
  return corps as T;
}

const envoyer = (methode: string, corps?: unknown): RequestInit =>
  corps === undefined ? { method: methode } : { method: methode, body: JSON.stringify(corps) };

/** Du jour : les dernières 24 h. Du moment : les affaires en cours. Tout : le fil complet. */
export type VueFil = 'jour' | 'moment' | 'tout';

export interface FiltresFil {
  vue?: VueFil;
  q?: string;
  regions?: string[];
  themes?: string[];
  sources?: string[];
  favoris?: boolean;
  /** Articles écartés par le tri géopolitique (faits divers, sport…), pour vérifier le tri. */
  ecartes?: boolean;
  dossier?: string;
  /** Groupes de mots-clés (catalogue) : au moins un mot de chaque groupe. */
  mots?: string[][];
}

export function parametres(f: FiltresFil, avant?: string | null): string {
  const p = new URLSearchParams();
  if (f.vue && f.vue !== 'tout' && !f.favoris && !f.ecartes) p.set('vue', f.vue);
  if (f.ecartes) p.set('ecartes', '1');
  if (f.q?.trim()) p.set('q', f.q.trim());
  if (f.regions?.length) p.set('regions', f.regions.join(','));
  if (f.themes?.length) p.set('themes', f.themes.join(','));
  if (f.sources?.length) p.set('sources', f.sources.join(','));
  if (f.favoris) p.set('favoris', '1');
  if (f.dossier) p.set('dossier', f.dossier);
  for (const groupe of f.mots ?? []) if (groupe.length) p.append('mots', groupe.join('|'));
  if (avant) p.set('avant', avant);
  const texte = p.toString();
  return texte ? `?${texte}` : '';
}

export const api = {
  etatSession: () => appel<{ connecte: boolean; compte?: Compte }>('/auth/etat'),
  connexion: (phrase: string) => appel<{ ok: true }>('/auth/connexion', envoyer('POST', { phrase })),
  deconnexion: () => appel<{ ok: true }>('/auth/deconnexion', envoyer('POST')),

  articles: (f: FiltresFil, avant?: string | null) => appel<PageArticles>(`/articles${parametres(f, avant)}`),
  articlesParIds: (ids: string[]) =>
    ids.length ? appel<{ articles: Article[] }>(`/articles/par-ids?ids=${ids.join(',')}`) : Promise.resolve({ articles: [] }),
  /** La page de l'article, cherchée au clic (HTML brut : le texte est extrait par lib/lecture). */
  texte: (id: string) => appel<{ url: string; source: 'directe'; html: string }>(`/articles/${id}/texte`),
  /** Repli quand le site bloque le Worker : Jina Reader (gratuit, sans clé), appelé depuis le navigateur. */
  texteJina: async (url: string): Promise<string> => {
    const r = await fetch(`https://r.jina.ai/${url}`, { headers: { 'x-return-format': 'html' }, signal: AbortSignal.timeout(30_000) });
    if (!r.ok) throw new ErreurApi(`Jina Reader : ${r.status}`, r.status);
    return r.text();
  },
  favori: (id: string, favori: boolean) => appel(`/articles/${id}/favori`, envoyer('POST', { favori })),
  sujet: (id: string) => appel<DetailSujet>(`/sujets/${id}`),
  /** « Ça rappelle… » : précédents déjà générés (null sinon), ou génération (quota Gemini). */
  precedents: (id: string) => appel<{ precedents: Precedents | null }>(`/sujets/${id}/precedents`),
  genererPrecedents: (id: string) => appel<{ precedents: Precedents }>(`/sujets/${id}/precedents`, envoyer('POST')),

  pageGrandDossier: (front: string) => appel<PageGrandDossier>(`/fronts/${front}/page`),
  /** Fiche « L'essentiel » écrite par Gemini (remplace la précédente). */
  genererEssentiel: (front: string) => appel<{ essentiel: Essentiel }>(`/fronts/${front}/essentiel`, envoyer('POST')),
  /** Fiche « Le fond » : acteurs, enjeux, N.B. historiques (remplace la précédente). */
  genererFond: (front: string) => appel<{ fond: Essentiel }>(`/fronts/${front}/fond`, envoyer('POST')),
  /** Avis utile / inutile déjà donnés sur ces sorties de l'IA. */
  avis: (cles: string[]) => appel<{ avis: Record<string, Avis> }>(`/avis?cles=${cles.map(encodeURIComponent).join(',')}`),
  donnerAvis: (a: Partial<AvisEntrant> & Pick<AvisEntrant, 'cle' | 'type' | 'verdict'>) => appel<{ avis: Avis }>('/avis', envoyer('PUT', a)),
  retirerAvis: (cle: string) => appel(`/avis/${encodeURIComponent(cle)}`, envoyer('DELETE')),
  bilanAvis: () => appel<BilanAvis>('/avis/bilan'),
  /** Lecture de la semaine (la semaine en cours si `semaine` est absent) et semaines déjà lues. */
  hebdo: (semaine?: string) =>
    appel<{
      courante: string;
      lecture: LectureHebdo | null;
      semaines: string[];
    }>(`/hebdo${semaine ? `?semaine=${encodeURIComponent(semaine)}` : ''}`),
  /** Écrit (ou réécrit) la lecture de la semaine en cours : un appel Gemini. */
  genererHebdo: () => appel<{ lecture: LectureHebdo }>('/hebdo', envoyer('POST')),
  /** Change un angle en idée de l'atelier (ou renvoie celle déjà créée). */
  angleEnIdee: (semaine: string, n: number) => appel<{ piece: Piece; existante: boolean }>(`/hebdo/${semaine}/angles/${n}/piece`, envoyer('POST')),
  jalons: (front: string) => appel<{ jalons: Jalon[] }>(`/fronts/${front}/jalons`),
  comptesJalons: () => appel<{ comptes: Record<string, number> }>('/jalons/comptes'),
  creerJalon: (front: string, j: JalonEntrant) => appel<{ jalon: Jalon }>(`/fronts/${front}/jalons`, envoyer('POST', j)),
  modifierJalon: (id: string, j: JalonEntrant) => appel<{ jalon: Jalon }>(`/jalons/${id}`, envoyer('PUT', j)),
  supprimerJalon: (id: string) => appel(`/jalons/${id}`, envoyer('DELETE')),
  /** Jalons antérieurs proposés de mémoire par Gemini (tous « à vérifier »). */
  proposerJalons: (front: string) => appel<{ ajoutes: number; jalons: Jalon[] }>(`/fronts/${front}/jalons/proposer`, envoyer('POST')),
  /** Titre et extrait traduits en français (null : déjà en français). Mis en cache côté Worker. */
  traductions: (ids: string[]) => appel<{ traductions: Record<string, Traduction | null> }>('/traductions', envoyer('POST', { ids })),
  /** Volume de chaque cible du catalogue sur 7 jours. */
  /** Volume de chaque cible sur les `jours` derniers jours (7 par défaut). */
  comptesCatalogue: (
    cibles: {
      id: string;
      mots?: string[] | undefined;
      regions?: string[] | undefined;
      themes?: string[] | undefined;
    }[],
    jours?: number,
  ) => appel<{ comptes: Record<string, number> }>('/catalogue/comptes', envoyer('POST', { cibles, jours })),

  /** Fiches de risque pays déposées (PDF lu par Gemini, jamais gardé). */
  risques: () => appel<{ risques: FicheRisque[] }>('/risques'),
  deposerRisque: (d: DepotRisque) => appel<{ fiche: FicheRisque }>('/risques', envoyer('POST', d)),
  supprimerRisque: (pays: string) => appel(`/risques/${pays}`, envoyer('DELETE')),

  sources: () => appel<{ sources: Source[] }>('/sources'),
  etat: () => appel<EtatGeneral>('/etat'),

  datesBriefings: () => appel<{ dates: string[] }>('/briefings'),
  briefing: (date?: string) => appel<{ briefing: Briefing | null }>(date ? `/briefings/${date}` : '/briefings/dernier'),
  abonnement: () => appel<Abonnement>('/abonnement'),
  abonner: (email: string) => appel<Abonnement>('/abonnement', envoyer('PUT', { email })),
  desabonner: (email: string) => appel<Abonnement>('/abonnement', envoyer('DELETE', { email })),
  recevoirMaintenant: (email: string) => appel<{ ok: true; message: string }>('/abonnement/envoi', envoyer('POST', { email })),

  dossiers: () => appel<{ dossiers: Dossier[] }>('/dossiers'),
  dossier: (id: string) => appel<{ dossier: Dossier }>(`/dossiers/${id}`),
  creerDossier: (d: DossierSaisi) => appel<{ dossier: Dossier }>('/dossiers', envoyer('POST', d)),
  modifierDossier: (id: string, d: DossierSaisi) => appel<{ dossier: Dossier }>(`/dossiers/${id}`, envoyer('PUT', d)),
  supprimerDossier: (id: string) => appel(`/dossiers/${id}`, envoyer('DELETE')),

  notes: (f: { dossier?: string; piece?: string; article?: string } = {}) =>
    appel<{ notes: Note[] }>(`/notes?${new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][])}`),
  creerNote: (n: Partial<NoteEntrante> & { texte: string }) => appel<{ note: Note }>('/notes', envoyer('POST', n)),
  modifierNote: (id: string, n: NoteEntrante) => appel<{ note: Note }>(`/notes/${id}`, envoyer('PUT', n)),
  supprimerNote: (id: string) => appel(`/notes/${id}`, envoyer('DELETE')),

  pieces: () => appel<{ pieces: Piece[] }>('/pieces'),
  piece: (id: string) => appel<DetailPiece>(`/pieces/${id}`),
  creerPiece: (p: Partial<PieceEntrante> & { titre: string }) => appel<{ piece: Piece }>('/pieces', envoyer('POST', p)),
  modifierPiece: (id: string, p: PieceEntrante) => appel<{ piece: Piece }>(`/pieces/${id}`, envoyer('PUT', p)),
  supprimerPiece: (id: string) => appel(`/pieces/${id}`, envoyer('DELETE')),
  ia: (id: string, action: ActionAtelier) => appel<{ sortie: SortieIa }>(`/pieces/${id}/ia`, envoyer('POST', { action })),

  /** Les autres : pièces publiées des autres membres, en lecture seule. */
  publications: () => appel<{ publications: Publication[] }>('/publications'),
  publication: (id: string) => appel<{ publication: Publication; articles: Article[] }>(`/publications/${id}`),

  /** Comptes (MOH seul). */
  comptes: () => appel<{ comptes: CompteVue[] }>('/comptes'),
  creerCompte: (c: { nom: string; role: 'membre' | 'visiteur'; phrase: string }) => appel<{ compte: CompteVue }>('/comptes', envoyer('POST', c)),
  modifierCompte: (id: string, c: { nom?: string; phrase?: string }) => appel<{ compte: CompteVue }>(`/comptes/${id}`, envoyer('PUT', c)),
  supprimerCompte: (id: string) => appel(`/comptes/${id}`, envoyer('DELETE')),
};
