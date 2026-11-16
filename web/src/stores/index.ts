/** État global de l'app (zustand). Les écrans ne connaissent que ces stores et services/api. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Cible } from '@veille/shared/catalogue';
import type { FiltresFil, VueFil } from '@/services/api';
import type { Traduction } from '@/services/types';

// ── Session ───────────────────────────────────────────────────────────

export type Role = 'admin' | 'membre' | 'visiteur';
export interface Compte {
  id: string;
  nom: string;
  role: Role;
}

interface EtatSession {
  connecte: boolean | null;
  /** Compte connecté ; null hors connexion (ou hors ligne : on suppose MOH). */
  compte: Compte | null;
  definir: (connecte: boolean, compte?: Compte | null) => void;
}

export const useSession = create<EtatSession>((set) => ({
  connecte: null,
  compte: null,
  definir: (connecte, compte = null) => {
    // Un visiteur n'a ni favoris ni dossiers : on retire ces filtres mémorisés sur l'appareil.
    if (compte?.role === 'visiteur') useFiltres.getState().modifier({ favoris: false, dossier: null });
    set({ connecte, compte: connecte ? compte : null });
  },
}));

/**
 * Ce que le compte connecté peut faire. `ecrire` : dossiers, notes, pièces, favoris, boutons
 * qui appellent Gemini (pas les visiteurs). `admin` : comptes, avis sur les sorties IA.
 * Hors ligne (compte inconnu), on suppose MOH : l'app reste utilisable sur ses lectures en cache.
 */
export function useDroits() {
  const role = useSession((s) => s.compte?.role ?? 'admin');
  return {
    role,
    ecrire: role !== 'visiteur',
    admin: role === 'admin',
    visiteur: role === 'visiteur',
  };
}

// ── Filtres du fil (mémorisés sur l'appareil) ─────────────────────────

interface EtatFiltres extends Required<Omit<FiltresFil, 'dossier' | 'mots'>> {
  /** Dossier sélectionné dans le panneau du mode terminal (non mémorisé). */
  dossier: string | null;
  modifier: (
    f: Partial<Omit<FiltresFil, 'dossier' | 'mots'>> & {
      dossier?: string | null;
    },
  ) => void;
  basculer: (cle: 'regions' | 'themes' | 'sources', valeur: string) => void;
  reinitialiser: () => void;
}

const FILTRES_VIDES = {
  vue: 'jour' as VueFil,
  q: '',
  regions: [] as string[],
  themes: [] as string[],
  sources: [] as string[],
  favoris: false,
  ecartes: false,
  dossier: null as string | null,
};

export const useFiltres = create<EtatFiltres>()(
  persist(
    (set) => ({
      ...FILTRES_VIDES,
      modifier: (f) => set(f),
      basculer: (cle, valeur) =>
        set((e) => ({
          [cle]: e[cle].includes(valeur) ? e[cle].filter((v) => v !== valeur) : [...e[cle], valeur],
        })),
      // La vue choisie (jour, moment, tout) n'est pas un filtre : elle reste.
      reinitialiser: () => set(({ vue }) => ({ ...FILTRES_VIDES, vue })),
    }),
    {
      name: 'veille.filtres',
      partialize: ({ vue, regions, themes, sources, favoris }) => ({
        vue,
        regions,
        themes,
        sources,
        favoris,
      }),
    },
  ),
);

// ── Messages éphémères ────────────────────────────────────────────────

interface Message {
  id: number;
  texte: string;
  type: 'info' | 'erreur';
}

interface EtatMessages {
  messages: Message[];
  afficher: (texte: string, type?: Message['type']) => void;
  retirer: (id: number) => void;
}

let compteur = 0;
export const useMessages = create<EtatMessages>((set, get) => ({
  messages: [],
  afficher: (texte, type = 'info') => {
    const id = ++compteur;
    set((e) => ({ messages: [...e.messages.slice(-2), { id, texte, type }] }));
    setTimeout(() => get().retirer(id), type === 'erreur' ? 6000 : 3000);
  },
  retirer: (id) => set((e) => ({ messages: e.messages.filter((m) => m.id !== id) })),
}));

export const signaler = (texte: string) => useMessages.getState().afficher(texte);
export const signalerErreur = (e: unknown) => useMessages.getState().afficher(e instanceof Error ? e.message : 'Une erreur est survenue.', 'erreur');

// ── Thème ─────────────────────────────────────────────────────────────

export type Theme = 'auto' | 'clair' | 'sombre';

function lireTheme(): Theme {
  try {
    const t = localStorage.getItem('veille.theme');
    return t === 'clair' || t === 'sombre' ? t : 'auto';
  } catch {
    return 'auto';
  }
}

interface EtatTheme {
  theme: Theme;
  choisir: (t: Theme) => void;
}

export const useTheme = create<EtatTheme>((set) => ({
  theme: lireTheme(),
  choisir: (theme) => {
    try {
      if (theme === 'auto') localStorage.removeItem('veille.theme');
      else localStorage.setItem('veille.theme', theme);
    } catch {
      /* stockage indisponible : le choix vaut pour la session */
    }
    if (theme === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    set({ theme });
  },
}));

// ── Mise en page du mode terminal (mémorisée sur l'appareil) ──────────

interface EtatMiseEnPage {
  /** Colonne de droite (détail du sujet) repliée dans le fil terminal. */
  detailReplie: boolean;
  basculerDetail: () => void;
  /** Détail affiché en grand (à la place du fil) ; non mémorisé. */
  detailAgrandi: boolean;
  /** Montre le détail : déplié (clic) ou en grand (double-clic, Entrée). */
  montrerDetail: (grand?: boolean) => void;
  reduireDetail: () => void;
}

export const useMiseEnPage = create<EtatMiseEnPage>()(
  persist(
    (set) => ({
      detailReplie: false,
      basculerDetail: () => set((e) => ({ detailReplie: !e.detailReplie, detailAgrandi: false })),
      detailAgrandi: false,
      montrerDetail: (grand = false) =>
        set((e) => ({
          detailReplie: false,
          detailAgrandi: grand || e.detailAgrandi,
        })),
      reduireDetail: () => set({ detailAgrandi: false }),
    }),
    {
      name: 'veille.mise-en-page',
      partialize: ({ detailReplie }) => ({ detailReplie }),
    },
  ),
);

// ── Traduction en français (mode mémorisé sur l'appareil, traductions gardées pour la session) ──

interface EtatTraductions {
  actif: boolean;
  /** id → traduction ; null : déjà en français. */
  cache: Record<string, Traduction | null>;
  basculer: () => void;
  ajouter: (t: Record<string, Traduction | null>) => void;
}

export const useTraductions = create<EtatTraductions>()(
  persist(
    (set) => ({
      actif: false,
      cache: {},
      basculer: () => set((e) => ({ actif: !e.actif })),
      ajouter: (t) => set((e) => ({ cache: { ...e.cache, ...t } })),
    }),
    { name: 'veille.traduction', partialize: ({ actif }) => ({ actif }) },
  ),
);

// ── Catalogue : cibles choisies et cibles personnelles (mémorisées sur l'appareil) ──

export type PeriodeCatalogue = 'jour' | 'tout';

interface EtatCatalogue {
  selection: string[];
  perso: Cible[];
  periode: PeriodeCatalogue;
  basculer: (id: string) => void;
  choisir: (ids: string[]) => void;
  vider: () => void;
  ajouterPerso: (c: Cible) => void;
  retirerPerso: (id: string) => void;
  definirPeriode: (p: PeriodeCatalogue) => void;
}

export const useCatalogue = create<EtatCatalogue>()(
  persist(
    (set) => ({
      selection: [],
      perso: [],
      periode: 'tout',
      basculer: (id) =>
        set((e) => ({
          selection: e.selection.includes(id) ? e.selection.filter((x) => x !== id) : [...e.selection, id],
        })),
      choisir: (selection) => set({ selection }),
      vider: () => set({ selection: [] }),
      ajouterPerso: (c) =>
        set((e) => ({
          perso: [...e.perso.filter((x) => x.id !== c.id), c],
          selection: [...e.selection.filter((x) => x !== c.id), c.id],
        })),
      retirerPerso: (id) =>
        set((e) => ({
          perso: e.perso.filter((x) => x.id !== id),
          selection: e.selection.filter((x) => x !== id),
        })),
      definirPeriode: (periode) => set({ periode }),
    }),
    { name: 'veille.catalogue' },
  ),
);
