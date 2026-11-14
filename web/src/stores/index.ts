/** État global de l'app (zustand). Les écrans ne connaissent que ces stores et services/api. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { FiltresFil, VueFil } from '@/services/api';

// ── Session ───────────────────────────────────────────────────────────

interface EtatSession {
  connecte: boolean | null;
  definir: (connecte: boolean) => void;
}

export const useSession = create<EtatSession>((set) => ({
  connecte: null,
  definir: (connecte) => set({ connecte }),
}));

// ── Filtres du fil (mémorisés sur l'appareil) ─────────────────────────

interface EtatFiltres extends Required<Omit<FiltresFil, 'dossier'>> {
  /** Dossier sélectionné dans le panneau du mode terminal (non mémorisé). */
  dossier: string | null;
  modifier: (f: Partial<Omit<FiltresFil, 'dossier'>> & { dossier?: string | null }) => void;
  basculer: (cle: 'regions' | 'themes' | 'sources', valeur: string) => void;
  reinitialiser: () => void;
}

const FILTRES_VIDES = { vue: 'jour' as VueFil, q: '', regions: [] as string[], themes: [] as string[], sources: [] as string[], favoris: false, ecartes: false, dossier: null as string | null };

export const useFiltres = create<EtatFiltres>()(
  persist(
    (set) => ({
      ...FILTRES_VIDES,
      modifier: (f) => set(f),
      basculer: (cle, valeur) =>
        set((e) => ({ [cle]: e[cle].includes(valeur) ? e[cle].filter((v) => v !== valeur) : [...e[cle], valeur] })),
      // La vue choisie (jour, moment, tout) n'est pas un filtre : elle reste.
      reinitialiser: () => set(({ vue }) => ({ ...FILTRES_VIDES, vue })),
    }),
    { name: 'veille.filtres', partialize: ({ vue, regions, themes, sources, favoris }) => ({ vue, regions, themes, sources, favoris }) },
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
export const signalerErreur = (e: unknown) =>
  useMessages.getState().afficher(e instanceof Error ? e.message : 'Une erreur est survenue.', 'erreur');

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

// ── Interface globale : palette, aide, saisie rapide ──────────────────

export type Panneau = 'palette' | 'aide' | 'note' | null;

interface EtatInterface {
  panneau: Panneau;
  ouvrir: (p: Panneau) => void;
  fermer: () => void;
}

export const useInterface = create<EtatInterface>((set) => ({
  panneau: null,
  ouvrir: (panneau) => set({ panneau }),
  fermer: () => set({ panneau: null }),
}));
