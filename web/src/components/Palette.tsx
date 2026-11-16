/**
 * Palette de commandes (⌘K / Ctrl+K) : tout l'outil au clavier.
 * Aller quelque part, filtrer le fil, ouvrir un dossier ou une analyse,
 * et, en tapant du texte : chercher, noter ou créer une analyse directement.
 */
import { CATALOGUE, FAMILLES, FRONTS } from '@veille/shared/catalogue';
import { LIBELLES_REGIONS, LIBELLES_THEMES, REGIONS, THEMES } from '@veille/shared/constantes';
import { CornerDownLeft, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'wouter';
import { MOD, scoreFlou, useRaccourcis } from '@/lib/clavier';
import { api } from '@/services/api';
import type { Dossier, Piece } from '@/services/types';
import { signaler, signalerErreur, useCatalogue, useFiltres, useInterface, useTheme } from '@/stores';
import { VUES } from './VuesFil';

interface Commande {
  id: string;
  groupe: string;
  libelle: string;
  indice?: string;
  raccourci?: string;
  action: () => void | Promise<void>;
}

export function Palette() {
  const { panneau, fermer, ouvrir } = useInterface();
  if (panneau !== 'palette') return null;
  return <PaletteOuverte fermer={fermer} ouvrirAide={() => ouvrir('aide')} />;
}

function PaletteOuverte({ fermer, ouvrirAide }: { fermer: () => void; ouvrirAide: () => void }) {
  const [saisie, setSaisie] = useState('');
  const [index, setIndex] = useState(0);
  const [dossiers, setDossiers] = useState<Dossier[]>([]);
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [, aller] = useLocation();
  const filtres = useFiltres();
  const choisirTheme = useTheme((t) => t.choisir);
  const liste = useRef<HTMLUListElement>(null);

  useEffect(() => {
    api.dossiers().then((r) => setDossiers(r.dossiers), () => {});
    api.pieces().then((r) => setPieces(r.pieces), () => {});
  }, []);

  const commandes = useMemo<Commande[]>(() => {
    const versFil = (modif: () => void) => () => {
      modif();
      aller('/fil');
    };
    const texte = saisie.trim();
    const libres: Commande[] =
      texte.length >= 2
        ? [
            { id: 'chercher', groupe: 'Avec ta saisie', libelle: `Chercher « ${texte} » dans le fil`, action: versFil(() => filtres.modifier({ q: texte, dossier: null })) },
            {
              id: 'noter',
              groupe: 'Avec ta saisie',
              libelle: `Noter : « ${texte} »`,
              indice: 'carnet',
              action: async () => {
                await api.creerNote({ texte });
                signaler('Note ajoutée au carnet');
              },
            },
            {
              id: 'analyse',
              groupe: 'Avec ta saisie',
              libelle: `Nouvelle analyse : « ${texte} »`,
              action: async () => {
                const { piece } = await api.creerPiece({ titre: texte });
                aller(`/atelier/${piece.id}`);
              },
            },
          ]
        : [];

    return [
      ...libres,
      { id: 'nav-accueil', groupe: 'Aller à', libelle: 'Accueil', raccourci: 'g h', action: () => aller('/') },
      { id: 'nav-fil', groupe: 'Aller à', libelle: 'Fil', raccourci: 'g f', action: () => aller('/fil') },
      { id: 'nav-briefing', groupe: 'Aller à', libelle: 'Briefing du jour', raccourci: 'g b', action: () => aller('/briefing') },
      { id: 'nav-dossiers', groupe: 'Aller à', libelle: 'Dossiers', raccourci: 'g d', action: () => aller('/dossiers') },
      { id: 'nouveau-dossier', groupe: 'Aller à', libelle: 'Nouveau dossier, pas à pas', action: () => aller('/dossiers?nouveau') },
      { id: 'nav-atelier', groupe: 'Aller à', libelle: 'Atelier : analyses', raccourci: 'g a', action: () => aller('/atelier') },
      { id: 'nav-carnet', groupe: 'Aller à', libelle: 'Atelier : carnet de notes', raccourci: 'g n', action: () => aller('/atelier/carnet') },
      { id: 'nav-semaine', groupe: 'Aller à', libelle: 'Lecture de la semaine : angles à écrire', raccourci: 'g l', action: () => aller('/semaine') },
      { id: 'nav-catalogue', groupe: 'Aller à', libelle: 'Catalogue de cibles', raccourci: 'g c', action: () => aller('/catalogue') },
      { id: 'nav-carte', groupe: 'Aller à', libelle: 'Carte des grands dossiers', raccourci: 'g m', action: () => aller('/carte') },
      { id: 'nav-sources', groupe: 'Aller à', libelle: 'Sources et santé', raccourci: 'g s', action: () => aller('/sources') },
      ...dossiers.map((d) => ({
        id: `filtre-dossier-${d.id}`,
        groupe: 'Fil filtré par dossier',
        libelle: d.titre,
        indice: d.motsCles.slice(0, 4).join(', '),
        action: versFil(() => filtres.modifier({ dossier: d.id, q: '' })),
      })),
      ...FRONTS.map((f) => ({ id: `chrono-${f.id}`, groupe: 'Chronologie d’un grand dossier', libelle: f.libelle, indice: `depuis ${f.depuis}`, action: () => aller(`/grands-dossiers/${f.id}`) })),
      ...dossiers.map((d) => ({ id: `dossier-${d.id}`, groupe: 'Ouvrir un dossier', libelle: d.titre, action: () => aller(`/dossiers/${d.id}`) })),
      ...pieces.map((p) => ({ id: `piece-${p.id}`, groupe: 'Ouvrir une analyse', libelle: p.titre, indice: p.statut, action: () => aller(`/atelier/${p.id}`) })),
      ...REGIONS.map((r) => ({
        id: `region-${r}`,
        groupe: 'Filtrer par région',
        libelle: LIBELLES_REGIONS[r],
        indice: filtres.regions.includes(r) ? 'actif' : undefined,
        action: versFil(() => filtres.basculer('regions', r)),
      })),
      ...THEMES.map((t) => ({
        id: `theme-${t}`,
        groupe: 'Filtrer par thème',
        libelle: LIBELLES_THEMES[t],
        indice: filtres.themes.includes(t) ? 'actif' : undefined,
        action: versFil(() => filtres.basculer('themes', t)),
      })),
      // Viser une cible du catalogue : elle seule, sur la page Catalogue.
      ...[...CATALOGUE, ...useCatalogue.getState().perso]
        .filter((c) => c.mots?.length)
        .map((c) => ({
          id: `cible-${c.id}`,
          groupe: 'Viser une cible',
          libelle: c.libelle,
          indice: FAMILLES.find((f) => f.id === c.famille)?.libelle,
          action: () => {
            useCatalogue.getState().choisir([c.id]);
            aller('/catalogue');
          },
        })),
      ...VUES.map((v) => ({ id: `vue-${v.valeur}`, groupe: 'Fil', libelle: `Vue : ${v.libelle.toLowerCase()}`, raccourci: 'v', action: versFil(() => filtres.modifier({ vue: v.valeur, favoris: false })) })),
      { id: 'favoris', groupe: 'Fil', libelle: filtres.favoris ? 'Retirer le filtre favoris' : 'Voir mes favoris', action: versFil(() => filtres.modifier({ favoris: !filtres.favoris, ecartes: false })) },
      { id: 'ecartes', groupe: 'Fil', libelle: filtres.ecartes ? 'Revenir au fil (quitter les écartés)' : 'Voir les articles écartés par le tri (faits divers, sport…)', action: versFil(() => filtres.modifier({ ecartes: !filtres.ecartes, favoris: false })) },
      { id: 'effacer', groupe: 'Fil', libelle: 'Effacer tous les filtres', raccourci: 'x', action: versFil(() => filtres.reinitialiser()) },
      { id: 'theme-clair', groupe: 'Réglages', libelle: 'Thème clair', action: () => choisirTheme('clair') },
      { id: 'theme-sombre', groupe: 'Réglages', libelle: 'Thème sombre', action: () => choisirTheme('sombre') },
      { id: 'theme-auto', groupe: 'Réglages', libelle: 'Thème automatique', action: () => choisirTheme('auto') },
      { id: 'export', groupe: 'Réglages', libelle: 'Exporter mes notes et analyses (JSON)', action: () => void window.open('/api/export', '_blank') },
      { id: 'aide', groupe: 'Réglages', libelle: 'Raccourcis clavier', raccourci: '?', action: ouvrirAide },
    ];
  }, [saisie, dossiers, pieces, filtres, aller, choisirTheme, ouvrirAide]);

  const ordonnes = useMemo(() => {
    const texte = saisie.trim();
    if (!texte) return commandes.filter((c) => !c.groupe.startsWith('Filtrer') && c.groupe !== 'Ouvrir un dossier');
    const libres = commandes.filter((c) => c.groupe === 'Avec ta saisie');
    const notees = commandes
      .filter((c) => c.groupe !== 'Avec ta saisie')
      .map((c) => ({ c, s: scoreFlou(texte, `${c.libelle} ${c.indice ?? ''}`) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 40);
    // Une correspondance forte passe devant ; sinon, le texte libre (chercher, noter…) d'abord.
    const fortes = notees.filter((x) => x.s >= 70).map((x) => x.c);
    const faibles = notees.filter((x) => x.s < 70).map((x) => x.c);
    return [...fortes, ...libres, ...faibles];
  }, [commandes, saisie]);

  useEffect(() => setIndex(0), [saisie]);
  useEffect(() => {
    liste.current?.querySelector(`[data-index="${index}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  async function executer(c: Commande | undefined) {
    if (!c) return;
    fermer();
    try {
      await c.action();
    } catch (e) {
      signalerErreur(e);
    }
  }

  useRaccourcis([
    { touches: 'escape', dansLesChamps: true, action: fermer },
    { touches: 'arrowdown', dansLesChamps: true, action: () => setIndex((i) => Math.min(i + 1, ordonnes.length - 1)) },
    { touches: 'arrowup', dansLesChamps: true, action: () => setIndex((i) => Math.max(i - 1, 0)) },
    { touches: 'enter', dansLesChamps: true, action: () => void executer(ordonnes[index]) },
  ]);

  let groupePrecedent = '';
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-3 pt-[max(env(safe-area-inset-top),1rem)] lg:pt-[12vh]" role="presentation">
      <div className="absolute inset-0 animate-[apparaitre_0.1s_ease-out] bg-black/45" onClick={fermer} />
      <div role="dialog" aria-modal="true" aria-label="Palette de commandes" className="relative flex max-h-[75dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-trait bg-surface shadow-2xl">
        <div className="flex items-center gap-3 border-b border-trait px-4">
          <Search size={18} className="shrink-0 text-encre-3" aria-hidden />
          <input
            autoFocus
            className="h-14 w-full bg-transparent text-[1.02rem] outline-none placeholder:text-encre-3"
            placeholder="Commande, dossier, région… ou texte à chercher / noter"
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-liste"
            aria-activedescendant={`palette-${index}`}
          />
          <kbd className="touche shrink-0">Échap</kbd>
        </div>
        <ul ref={liste} id="palette-liste" role="listbox" className="overflow-y-auto py-2">
          {ordonnes.length === 0 && <li className="px-4 py-6 text-center text-sm text-encre-3">Aucune commande.</li>}
          {ordonnes.map((c, i) => {
            const titre = c.groupe !== groupePrecedent ? c.groupe : null;
            groupePrecedent = c.groupe;
            return (
              <li key={c.id} role="presentation">
                {titre && <div className="px-4 pt-3 pb-1 font-mono text-[0.68rem] tracking-wider text-encre-3 uppercase">{titre}</div>}
                <div
                  id={`palette-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={i === index}
                  onMouseMove={() => setIndex(i)}
                  onClick={() => void executer(c)}
                  className="mx-2 flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-[0.95rem] aria-selected:bg-accent-doux aria-selected:text-encre"
                >
                  <span className="min-w-0 flex-1 truncate">{c.libelle}</span>
                  {c.indice && <span className="shrink-0 truncate font-mono text-xs text-encre-3">{c.indice}</span>}
                  {c.raccourci && <kbd className="touche shrink-0">{c.raccourci}</kbd>}
                  {i === index && <CornerDownLeft size={15} className="shrink-0 text-encre-3" aria-hidden />}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="flex gap-4 border-t border-trait px-4 py-2 font-mono text-[0.7rem] text-encre-3">
          <span>↑↓ naviguer</span>
          <span>↵ exécuter</span>
          <span className="ml-auto">{MOD}K palette · ? raccourcis</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
