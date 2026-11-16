/**
 * Carte : les grands dossiers sur un globe.
 *
 * Chaque grand dossier a son théâtre (pays colorés selon le volume de la semaine) et une
 * pastille : articles des dernières 24 h. Le signal à lire est l'accélération (24 h contre la
 * moyenne quotidienne de la semaine), pas le volume brut, qui suit surtout la taille des rédactions.
 *
 * Globe : MapLibre GL en projection « globe », fond Natural Earth 1:110m servi par l'app
 * (aucune tuile, aucune clé). Ce module est chargé à la demande : MapLibre pèse lourd.
 */
import { FRONTS, type Cible } from '@veille/shared/catalogue';
import { acceleration, ZONES, type Zone } from '@veille/shared/geo';
import { AttributionControl, Map as CarteMapLibre, Marker, NavigationControl, setWorkerUrl, type MapOptions } from 'maplibre-gl';
// MapLibre 6 cherche son worker à côté de son propre module : une fois l'app construite, ce
// chemin n'existe plus. On fait copier le worker (autonome, sans import) par Vite et on le désigne.
import urlWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { ArrowRight, Globe, Newspaper } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'wouter';
import { EnTete, Erreur, EtatVide } from '@/components/ui';
import { useGrandEcran, useRaccourcis } from '@/lib/clavier';
import { melanger } from '@/lib/couleurs';
import { api } from '@/services/api';
import { useCatalogue, useInterface } from '@/stores';

setWorkerUrl(urlWorker);

type Style = Exclude<MapOptions['style'], string | undefined>;
type Comptes = { jour: Record<string, number>; semaine: Record<string, number> };
type Origine = 'clavier' | 'pointeur';

const VUE_MONDE = { center: [25, 22] as [number, number], zoom: 1.7 };
/** Seuil à partir duquel une zone « accélère » (24 h ≥ 1,5 × la moyenne quotidienne). */
const SEUIL_ACCELERATION = 1.5;

interface Ligne {
  front: Cible;
  zone: Zone;
  jour: number | null;
  semaine: number | null;
  accel: number | null;
}

/** Volumes des grands dossiers sur 24 h et sur 7 jours (deux appels en parallèle). */
function useComptes() {
  const [comptes, setComptes] = useState<Comptes | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    let actif = true;
    const cibles = FRONTS.map((f) => ({ id: f.id, mots: f.mots }));
    setErreur(null);
    Promise.all([api.comptesCatalogue(cibles, 1), api.comptesCatalogue(cibles, 7)]).then(
      ([j, s]) => actif && setComptes({ jour: j.comptes, semaine: s.comptes }),
      (e: Error) => actif && setErreur(e.message),
    );
    return () => {
      actif = false;
    };
  }, [generation]);
  return { comptes, erreur, recharger: () => setGeneration((g) => g + 1) };
}

// ── Couleurs : lues dans les jetons CSS, relues quand le thème change ──

interface Couleurs {
  fond: string;
  surface: string;
  surface2: string;
  trait: string;
  encre3: string;
  accent: string;
}

function lireCouleurs(): Couleurs {
  const s = getComputedStyle(document.documentElement);
  const v = (nom: string, defaut: string) => s.getPropertyValue(nom).trim() || defaut;
  return {
    fond: v('--fond', '#f6f3ee'),
    surface: v('--surface', '#fcfbf8'),
    surface2: v('--surface-2', '#efebe3'),
    trait: v('--trait', '#e2ddd3'),
    encre3: v('--encre-3', '#857f76'),
    accent: v('--accent', '#8c2f23'),
  };
}

/** Change à chaque bascule clair / sombre (choix explicite ou réglage du système). */
function useCouleurs(): Couleurs {
  const [couleurs, setCouleurs] = useState(lireCouleurs);
  useEffect(() => {
    const relire = () => setCouleurs(lireCouleurs());
    const observateur = new MutationObserver(relire);
    observateur.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', relire);
    return () => {
      observateur.disconnect();
      mq.removeEventListener('change', relire);
    };
  }, []);
  return couleurs;
}

function style(c: Couleurs): Style {
  return {
    version: 8,
    projection: { type: 'globe' },
    sky: { 'atmosphere-blend': 0 },
    sources: { pays: { type: 'geojson', data: '/pays-110m.geojson', attribution: 'Natural Earth' } },
    layers: [
      { id: 'ocean', type: 'background', paint: { 'background-color': c.surface } },
      { id: 'terres', type: 'fill', source: 'pays', paint: { 'fill-color': c.surface2 } },
      { id: 'theatres', type: 'fill', source: 'pays', filter: ['in', ['get', 'code'], ['literal', []]], paint: { 'fill-color': c.accent, 'fill-opacity': 0.5 } },
      { id: 'frontieres', type: 'line', source: 'pays', paint: { 'line-color': c.trait, 'line-width': 0.6 } },
      { id: 'theatre-choisi', type: 'line', source: 'pays', filter: ['in', ['get', 'code'], ['literal', []]], paint: { 'line-color': c.accent, 'line-width': 1.8 } },
    ],
  };
}

const mouvementReduit = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Carte() {
  const grand = useGrandEcran();
  const [, aller] = useLocation();
  const { comptes, erreur, recharger } = useComptes();
  const couleurs = useCouleurs();
  const choisirCatalogue = useCatalogue((s) => s.choisir);
  const libre = useInterface((s) => s.panneau === null);

  const conteneur = useRef<HTMLDivElement>(null);
  const carte = useRef<CarteMapLibre | null>(null);
  const [prete, setPrete] = useState(false);
  const [sansWebgl, setSansWebgl] = useState(false);
  const [choisie, setChoisie] = useState<string | null>(null);
  const origine = useRef<Origine>('pointeur');

  // Lignes triées : les plus actives des dernières 24 h d'abord, puis la semaine.
  const lignes: Ligne[] = useMemo(() => {
    const l = ZONES.flatMap((zone) => {
      const front = FRONTS.find((f) => f.id === zone.id);
      if (!front) return [];
      const jour = comptes ? (comptes.jour[zone.id] ?? 0) : null;
      const semaine = comptes ? (comptes.semaine[zone.id] ?? 0) : null;
      return [{ front, zone, jour, semaine, accel: jour !== null && semaine !== null ? acceleration(jour, semaine) : null }];
    });
    return comptes ? l.sort((a, b) => b.jour! - a.jour! || b.semaine! - a.semaine!) : l;
  }, [comptes]);

  // Une pastille par zone : des nœuds DOM posés par MapLibre, remplis par React (portails).
  const noeuds = useMemo(() => Object.fromEntries(ZONES.map((z) => [z.id, document.createElement('div')])), []);

  // Création du globe, une fois.
  useEffect(() => {
    if (!conteneur.current) return;
    let c: CarteMapLibre;
    try {
      c = new CarteMapLibre({
        container: conteneur.current,
        style: style(lireCouleurs()),
        ...VUE_MONDE,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        renderWorldCopies: false,
        maxZoom: 6,
      });
    } catch {
      setSansWebgl(true);
      return;
    }
    c.touchZoomRotate.disableRotation();
    c.addControl(new NavigationControl({ showCompass: false }), 'bottom-right');
    c.addControl(new AttributionControl({ compact: true }), 'bottom-left');
    const marqueurs = ZONES.map((z) => new Marker({ element: noeuds[z.id]! }).setLngLat(z.centre).addTo(c));
    c.on('load', () => setPrete(true));
    carte.current = c;
    return () => {
      marqueurs.forEach((m) => m.remove());
      c.remove();
      carte.current = null;
    };
  }, [noeuds]);

  // Clic sur un pays d'un théâtre : on choisit la zone.
  useEffect(() => {
    const c = carte.current;
    if (!c || !prete) return;
    const zoneDuPays = (code: string) => ZONES.find((z) => z.pays.includes(code))?.id;
    const clic = (e: { features?: { properties: Record<string, unknown> }[] }) => {
      const id = zoneDuPays(String(e.features?.[0]?.properties.code ?? ''));
      if (id) {
        origine.current = 'pointeur';
        setChoisie(id);
      }
    };
    const entrer = () => (c.getCanvas().style.cursor = 'pointer');
    const sortir = () => (c.getCanvas().style.cursor = '');
    c.on('click', 'theatres', clic);
    c.on('mouseenter', 'theatres', entrer);
    c.on('mouseleave', 'theatres', sortir);
    return () => {
      c.off('click', 'theatres', clic);
      c.off('mouseenter', 'theatres', entrer);
      c.off('mouseleave', 'theatres', sortir);
    };
  }, [prete]);

  // Couleurs du globe : thème, volumes de la semaine, zone choisie.
  useEffect(() => {
    const c = carte.current;
    if (!c || !prete) return;
    c.setPaintProperty('ocean', 'background-color', couleurs.surface);
    c.setPaintProperty('terres', 'fill-color', couleurs.surface2);
    c.setPaintProperty('frontieres', 'line-color', couleurs.trait);
    c.setPaintProperty('theatre-choisi', 'line-color', couleurs.accent);
    const max = Math.max(1, ...lignes.map((l) => l.semaine ?? 0));
    const teinte: Record<string, string> = {};
    for (const l of lignes) {
      const t = 0.18 + 0.62 * Math.sqrt((l.semaine ?? 0) / max);
      for (const code of l.zone.pays) teinte[code] ??= melanger(couleurs.surface2, couleurs.accent, t);
    }
    const codes = Object.keys(teinte);
    c.setFilter('theatres', ['in', ['get', 'code'], ['literal', codes]]);
    c.setPaintProperty('theatres', 'fill-opacity', 1);
    // Une teinte par pays de théâtre (expression « match » : code → couleur, sinon la terre).
    // (Les types de MapLibre ne savent pas typer une liste de paires construite à la volée.)
    const correspondance = ['match', ['get', 'code'], ...codes.flatMap((k) => [k, teinte[k]!]), couleurs.surface2] as never;
    c.setPaintProperty('theatres', 'fill-color', codes.length ? correspondance : couleurs.surface2);
    const zone = ZONES.find((z) => z.id === choisie);
    c.setFilter('theatre-choisi', ['in', ['get', 'code'], ['literal', zone?.pays ?? []]]);
  }, [prete, couleurs, lignes, choisie]);

  // Caméra : au clavier, un déplacement bref (on enchaîne les zones) ; au pointeur, un vol
  // qui montre le trajet ; rien d'animé si le système demande moins de mouvement.
  useEffect(() => {
    const c = carte.current;
    if (!c || !prete) return;
    const zone = ZONES.find((z) => z.id === choisie);
    // Sur grand écran, la fiche de la zone couvre le haut du globe : on décale le cadrage.
    const cible = { ...(zone ? { center: zone.centre, zoom: zone.zoom } : VUE_MONDE), padding: { top: zone && grand ? 130 : 0, bottom: 0, left: 0, right: 0 } };
    if (mouvementReduit()) c.jumpTo(cible);
    else if (origine.current === 'clavier') c.easeTo({ ...cible, duration: 280 });
    else c.flyTo({ ...cible, duration: 900, curve: 1.3 });
  }, [prete, choisie, grand]);

  const choisir = useCallback((id: string | null, o: Origine) => {
    origine.current = o;
    setChoisie(id);
  }, []);

  const deplacer = (pas: 1 | -1) => {
    const ids = lignes.map((l) => l.zone.id);
    const i = choisie ? ids.indexOf(choisie) : -1;
    choisir(ids[(i + pas + ids.length) % ids.length] ?? null, 'clavier');
  };
  const ouvrirChronologie = (id: string) => aller(`/grands-dossiers/${id}`);
  const ouvrirArticles = (id: string) => {
    choisirCatalogue([id]);
    aller('/catalogue');
  };

  useRaccourcis([
    { touches: 'j', actif: libre, action: () => deplacer(1) },
    { touches: 'arrowdown', actif: libre, action: () => deplacer(1) },
    { touches: 'k', actif: libre, action: () => deplacer(-1) },
    { touches: 'arrowup', actif: libre, action: () => deplacer(-1) },
    { touches: 'enter', actif: libre && choisie !== null, action: () => choisie && ouvrirChronologie(choisie) },
    { touches: 'a', actif: libre && choisie !== null, action: () => choisie && ouvrirArticles(choisie) },
    { touches: '0', actif: libre, action: () => choisir(null, 'clavier') },
    { touches: 'escape', actif: libre && choisie !== null, action: () => choisir(null, 'clavier') },
    { touches: 'r', actif: libre, action: recharger },
  ]);

  const ligneChoisie = lignes.find((l) => l.zone.id === choisie) ?? null;
  const maxSemaine = Math.max(1, ...lignes.map((l) => l.semaine ?? 0));

  const globe = sansWebgl ? (
    <EtatVide icone={<Globe size={36} strokeWidth={1.5} />} titre="Le globe ne peut pas s’afficher">
      Ce navigateur n’a pas WebGL. La liste des grands dossiers reste disponible.
    </EtatVide>
  ) : (
    // MapLibre impose « position: relative » à son conteneur : on le place dans un calque absolu.
    <div className="absolute inset-0">
      <div ref={conteneur} className="carte-globe h-full w-full" role="region" aria-label="Globe des grands dossiers" />
    </div>
  );

  const pastilles = ZONES.map((z) => {
    const l = lignes.find((x) => x.zone.id === z.id);
    if (!l) return null;
    const taille = 26 + 18 * Math.sqrt((l.semaine ?? 0) / maxSemaine);
    const accelere = l.accel !== null && l.accel >= SEUIL_ACCELERATION;
    return createPortal(
      <button
        type="button"
        onClick={() => choisir(z.id, 'pointeur')}
        aria-label={`${l.front.libelle} : ${l.jour ?? '…'} articles en 24 h`}
        aria-pressed={choisie === z.id}
        style={{ minWidth: taille, height: taille }}
        className={`pastille-zone ${accelere ? 'pastille-zone-accelere' : ''}`}
      >
        {l.jour ?? '·'}
      </button>,
      noeuds[z.id]!,
      z.id,
    );
  });

  const liste = (
    <ol className="divide-y divide-trait" aria-label="Grands dossiers">
      {lignes.map((l, i) => (
        <li key={l.zone.id}>
          <button
            type="button"
            onClick={() => choisir(l.zone.id, 'pointeur')}
            aria-current={choisie === l.zone.id ? 'true' : undefined}
            className="grid w-full grid-cols-[1.25rem_minmax(0,1fr)_auto] items-baseline gap-x-3 px-4 py-2.5 text-left hover:bg-surface-2 aria-[current=true]:bg-surface-2"
          >
            <span className="font-mono text-[0.75rem] text-encre-3 tabular-nums">{i + 1}</span>
            <span className="min-w-0">
              <span className="block truncate text-[0.92rem] font-medium text-encre">{l.front.libelle}</span>
              <span className="block text-[0.75rem] text-encre-3">depuis {l.front.depuis}</span>
            </span>
            <Volumes ligne={l} />
          </button>
        </li>
      ))}
    </ol>
  );

  const detail = ligneChoisie && (
    <div className="space-y-2.5">
      <div>
        <h2 className="font-texte text-[1.05rem] leading-snug font-semibold text-encre">{ligneChoisie.front.libelle}</h2>
        <p className="text-[0.8rem] text-encre-3">
          depuis {ligneChoisie.front.depuis} · {ligneChoisie.jour ?? '…'} en 24 h · {ligneChoisie.semaine ?? '…'} en 7 j
          {ligneChoisie.accel !== null && <> · rythme {formaterAccel(ligneChoisie.accel)} sur 7 j</>}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="bouton bouton-plein" onClick={() => ouvrirChronologie(ligneChoisie.zone.id)}>
          Chronologie <ArrowRight size={16} />
          {grand && <kbd className="touche ml-1">↵</kbd>}
        </button>
        <button type="button" className="bouton bouton-discret" onClick={() => ouvrirArticles(ligneChoisie.zone.id)}>
          <Newspaper size={16} /> Articles
          {grand && <kbd className="touche ml-1">a</kbd>}
        </button>
      </div>
    </div>
  );

  const alerte = erreur && <Erreur message={erreur} reessayer={recharger} />;

  if (grand)
    return (
      <div className="grid h-[calc(100dvh-2rem)] grid-cols-[minmax(19rem,23rem)_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] overflow-hidden">
        <aside className="flex min-h-0 flex-col border-r border-trait" aria-label="Grands dossiers sur la carte">
          <header className="border-b border-trait px-4 py-3">
            <h1 className="font-texte text-lg font-semibold">Carte</h1>
            <p className="text-[0.8rem] text-encre-3">Pastille : articles en 24 h. Teinte : volume sur 7 jours. Liseré : accélération.</p>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {alerte}
            {liste}
          </div>
          <footer className="flex flex-wrap gap-x-3 gap-y-1 border-t border-trait px-4 py-2 text-[0.75rem] text-encre-3">
            <span><kbd className="touche">j</kbd> <kbd className="touche">k</kbd> zone</span>
            <span><kbd className="touche">↵</kbd> chronologie</span>
            <span><kbd className="touche">a</kbd> articles</span>
            <span><kbd className="touche">0</kbd> monde</span>
          </footer>
        </aside>
        <section className="relative min-h-0 min-w-0 bg-fond" aria-label="Globe">
          {globe}
          {detail && <div className="absolute top-4 left-4 z-10 w-[min(24rem,calc(100%-2rem))] rounded-xl border border-trait bg-surface p-4 shadow-[var(--ombre)]">{detail}</div>}
          {pastilles}
        </section>
      </div>
    );

  return (
    <>
      <EnTete titre="Carte" sousTitre="Les grands dossiers, là où ils se jouent" />
      {alerte}
      <div className="relative mb-3 h-[52dvh] overflow-hidden rounded-xl border border-trait bg-fond">
        {globe}
        {pastilles}
      </div>
      {detail && <div className="mb-3 rounded-xl border border-trait bg-surface p-4">{detail}</div>}
      <p className="mb-2 text-[0.8rem] text-encre-3">Pastille : articles en 24 h. Teinte : volume sur 7 jours. Liseré : accélération.</p>
      <div className="overflow-hidden rounded-xl border border-trait bg-surface">{liste}</div>
    </>
  );
}

function formaterAccel(a: number): string {
  return `×${a.toLocaleString('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}`;
}

function Volumes({ ligne }: { ligne: Ligne }) {
  if (ligne.jour === null) return <span className="text-[0.8rem] text-encre-3">…</span>;
  const accelere = ligne.accel !== null && ligne.accel >= SEUIL_ACCELERATION;
  return (
    <span className="text-right font-mono text-[0.8rem] tabular-nums">
      <span className="text-encre">{ligne.jour}</span>
      <span className="text-encre-3"> / {ligne.semaine}</span>
      {ligne.accel !== null && (
        <span className={`block text-[0.7rem] ${accelere ? 'font-semibold text-accent' : 'text-encre-3'}`} title="24 h rapportées à la moyenne quotidienne sur 7 jours">
          {formaterAccel(ligne.accel)}
        </span>
      )}
    </span>
  );
}
