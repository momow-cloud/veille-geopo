/**
 * Carte : les grands dossiers sur un globe.
 *
 * Chaque grand dossier a son théâtre (pays colorés selon le volume de la semaine) et une
 * pastille : articles des dernières 24 h. Le signal à lire est l'accélération (24 h contre la
 * moyenne quotidienne de la semaine), pas le volume brut, qui suit surtout la taille des rédactions.
 *
 * Étincelles (petites étoiles fixes) : guerres (rouge) et fortes tensions (ambre), sur les grands dossiers concernés et
 * sur des points chauds qui n'ont pas leur page (`POINTS_CHAUDS`). Un point sans article depuis
 * 7 jours s'éteint. Au clic, les derniers articles qui en parlent.
 *
 * Losanges : lieux stratégiques hors conflit (`LIEUX_STRATEGIQUES` : passages, territoires
 * convoités, ressources), jamais éteints.
 *
 * Globe : MapLibre GL en projection « globe », fond Natural Earth 1:110m servi par l'app
 * (aucune tuile, aucune clé). Ce module est chargé à la demande : MapLibre pèse lourd.
 */
import { FRONTS, type Cible } from '@veille/shared/catalogue';
import { acceleration, LIBELLE_GENRE, LIEUX_STRATEGIQUES, POINTS_CHAUDS, ZONES, type LieuStrategique, type Niveau, type PointChaud, type Zone } from '@veille/shared/geo';
import { AttributionControl, Map as CarteMapLibre, Marker, NavigationControl, setWorkerUrl, type MapOptions } from 'maplibre-gl';
// MapLibre 6 cherche son worker à côté de son propre module : une fois l'app construite, ce
// chemin n'existe plus. On fait copier le worker (autonome, sans import) par Vite et on le désigne.
import urlWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { ArrowRight, Globe, Newspaper, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'wouter';
import { CarteArticle } from '@/components/articles';
import { EnTete, Erreur, EtatVide, Squelettes } from '@/components/ui';
import { useGrandEcran } from '@/lib/clavier';
import { melanger } from '@/lib/couleurs';
import { api } from '@/services/api';
import type { Article } from '@/services/types';
import { useCatalogue } from '@/stores';

setWorkerUrl(urlWorker);

type Style = Exclude<MapOptions['style'], string | undefined>;
type Comptes = { jour: Record<string, number>; semaine: Record<string, number> };

const VUE_MONDE = { center: [25, 22] as [number, number], zoom: 1.7 };
/** Seuil à partir duquel une zone « accélère » (24 h ≥ 1,5 × la moyenne quotidienne). */
const SEUIL_ACCELERATION = 1.5;
/** En dessous de ce volume sur 7 jours, un point chaud est éteint (plus d'actualité). */
const SEUIL_ACTIF = 3;
/** Articles montrés d'emblée dans la fiche d'une zone ou d'un point chaud. */
const ARTICLES_VISIBLES = 5;

const LIBELLE_NIVEAU: Record<Niveau, string> = { guerre: 'Guerre', tension: 'Forte tension' };

interface Ligne {
  front: Cible;
  zone: Zone;
  jour: number | null;
  semaine: number | null;
  accel: number | null;
}

interface LignePoint {
  point: PointChaud;
  jour: number | null;
  semaine: number | null;
  accel: number | null;
}

interface LigneLieu {
  lieu: LieuStrategique;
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
    const cibles = [...FRONTS.map((f) => ({ id: f.id, mots: f.mots })), ...POINTS_CHAUDS.map((p) => ({ id: p.id, mots: p.mots })), ...LIEUX_STRATEGIQUES.map((l) => ({ id: l.id, mots: l.mots }))];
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

/** Derniers articles d'une zone ou d'un point chaud (première page du fil, tous articles). */
function useArticlesDe(mots: string[] | undefined) {
  const cle = mots?.join('|') ?? '';
  const [etat, setEtat] = useState<{ cle: string; articles: Article[] | null; erreur: string | null }>({ cle: '', articles: null, erreur: null });
  useEffect(() => {
    if (!cle) return;
    let actif = true;
    setEtat({ cle, articles: null, erreur: null });
    api.articles({ vue: 'tout', mots: [cle.split('|')] }).then(
      (r) => actif && setEtat({ cle, articles: r.articles, erreur: null }),
      (e: Error) => actif && setEtat({ cle, articles: null, erreur: e.message }),
    );
    return () => {
      actif = false;
    };
  }, [cle]);
  return etat.cle === cle ? etat : { cle, articles: null, erreur: null };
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

  const conteneur = useRef<HTMLDivElement>(null);
  const carte = useRef<CarteMapLibre | null>(null);
  const [prete, setPrete] = useState(false);
  const [sansWebgl, setSansWebgl] = useState(false);
  const [choisie, setChoisie] = useState<string | null>(null);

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

  const lignesPoints: LignePoint[] = useMemo(() => {
    const l = POINTS_CHAUDS.map((point) => {
      const jour = comptes ? (comptes.jour[point.id] ?? 0) : null;
      const semaine = comptes ? (comptes.semaine[point.id] ?? 0) : null;
      return { point, jour, semaine, accel: jour !== null && semaine !== null ? acceleration(jour, semaine) : null };
    });
    return comptes ? l.sort((a, b) => b.jour! - a.jour! || b.semaine! - a.semaine!) : l;
  }, [comptes]);

  const lignesLieux: LigneLieu[] = useMemo(() => {
    const l = LIEUX_STRATEGIQUES.map((lieu) => {
      const jour = comptes ? (comptes.jour[lieu.id] ?? 0) : null;
      const semaine = comptes ? (comptes.semaine[lieu.id] ?? 0) : null;
      return { lieu, jour, semaine, accel: jour !== null && semaine !== null ? acceleration(jour, semaine) : null };
    });
    return comptes ? l.sort((a, b) => b.jour! - a.jour! || b.semaine! - a.semaine!) : l;
  }, [comptes]);

  // Une pastille par zone : des nœuds DOM posés par MapLibre, remplis par React (portails).
  const noeuds = useMemo(() => Object.fromEntries([...ZONES, ...POINTS_CHAUDS, ...LIEUX_STRATEGIQUES].map((z) => [z.id, document.createElement('div')])), []);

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
    const marqueurs = [
      // Lieux, puis points chauds : les pastilles des grands dossiers passent par-dessus.
      ...LIEUX_STRATEGIQUES.map((l) => new Marker({ element: noeuds[l.id]!, opacityWhenCovered: '0' }).setLngLat(l.point).addTo(c)),
      ...POINTS_CHAUDS.map((p) => new Marker({ element: noeuds[p.id]!, opacityWhenCovered: '0' }).setLngLat(p.point).addTo(c)),
      ...ZONES.map((z) => new Marker({ element: noeuds[z.id]!, opacityWhenCovered: '0' }).setLngLat(z.point ?? z.centre).addTo(c)),
    ];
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
      if (id) setChoisie(id);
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

  // Caméra : un vol qui montre le trajet ; rien d'animé si le système demande moins de mouvement.
  useEffect(() => {
    const c = carte.current;
    if (!c || !prete) return;
    const zone = ZONES.find((z) => z.id === choisie);
    const point = POINTS_CHAUDS.find((p) => p.id === choisie) ?? LIEUX_STRATEGIQUES.find((l) => l.id === choisie);
    const vise = zone ? { center: zone.centre, zoom: zone.zoom } : point ? { center: point.point, zoom: point.zoom } : VUE_MONDE;
    // Sur grand écran, la fiche de la zone couvre le haut du globe : on décale le cadrage.
    const cible = { ...vise, padding: { top: 0, bottom: 0, left: (zone || point) && grand ? 400 : 0, right: 0 } };
    if (mouvementReduit()) c.jumpTo(cible);
    else c.flyTo({ ...cible, duration: 900, curve: 1.3 });
  }, [prete, choisie, grand]);

  // Téléphone : un choix fait dans la liste remonte au globe, sous lequel s'ouvre la fiche.
  const cadreMobile = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (grand || !choisie) return;
    const cadre = cadreMobile.current;
    if (cadre && cadre.getBoundingClientRect().top < 0) cadre.scrollIntoView({ behavior: mouvementReduit() ? 'auto' : 'smooth', block: 'start' });
  }, [choisie, grand]);

  const ouvrirChronologie = (id: string) => aller(`/grands-dossiers/${id}/chronologie`);
  const ouvrirArticles = (id: string) => {
    choisirCatalogue([id]);
    aller('/catalogue');
  };

  const ligneChoisie = lignes.find((l) => l.zone.id === choisie) ?? null;
  const pointChoisi = lignesPoints.find((l) => l.point.id === choisie) ?? null;
  const lieuChoisi = lignesLieux.find((l) => l.lieu.id === choisie) ?? null;
  const articles = useArticlesDe(ligneChoisie?.front.mots ?? pointChoisi?.point.mots ?? lieuChoisi?.lieu.mots);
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
      <span className="relative inline-grid place-items-center">
        {z.niveau && <Etincelle niveau={z.niveau} taille={taille} />}
        <button
        type="button"
        onClick={() => setChoisie(z.id)}
        aria-label={`${l.front.libelle} : ${l.jour ?? '…'} articles en 24 h`}
        aria-pressed={choisie === z.id}
        style={{ minWidth: taille, height: taille }}
        className={`pastille-zone ${accelere ? 'pastille-zone-accelere' : ''}`}
      >
        {l.jour ?? '·'}
        </button>
      </span>,
      noeuds[z.id]!,
      z.id,
    );
  });

  const etincelles = lignesPoints.map((l) => {
    const p = l.point;
    const eteint = l.semaine !== null && l.semaine < SEUIL_ACTIF;
    return createPortal(
      <button
        type="button"
        onClick={() => setChoisie(p.id)}
        aria-label={`${p.libelle} (${LIBELLE_NIVEAU[p.niveau].toLowerCase()}) : ${l.jour ?? '…'} articles en 24 h`}
        aria-pressed={choisie === p.id}
        title={p.libelle}
        className={`point-chaud point-chaud-${p.niveau} ${eteint ? 'point-chaud-eteint' : ''}`}
      >
        {!eteint && <Etincelle niveau={p.niveau} taille={8} />}
        <span className="point-chaud-coeur" aria-hidden />
      </button>,
      noeuds[p.id]!,
      p.id,
    );
  });

  const losanges = lignesLieux.map((l) =>
    createPortal(
      <button
        type="button"
        onClick={() => setChoisie(l.lieu.id)}
        aria-label={`${l.lieu.libelle} (${LIBELLE_GENRE[l.lieu.genre].toLowerCase()}) : ${l.jour ?? '…'} articles en 24 h`}
        aria-pressed={choisie === l.lieu.id}
        title={l.lieu.libelle}
        className="lieu-strategique"
      >
        <span className="lieu-strategique-coeur" aria-hidden />
      </button>,
      noeuds[l.lieu.id]!,
      l.lieu.id,
    ),
  );

  const liste = (
    <ol className="divide-y divide-trait" aria-label="Grands dossiers">
      {lignes.map((l, i) => (
        <li key={l.zone.id}>
          <button
            type="button"
            onClick={() => setChoisie(l.zone.id)}
            aria-current={choisie === l.zone.id ? 'true' : undefined}
            className="grid w-full grid-cols-[1.25rem_minmax(0,1fr)_auto] items-baseline gap-x-3 px-4 py-2.5 text-left hover:bg-surface-2 aria-[current=true]:bg-surface-2"
          >
            <span className="font-mono text-[0.75rem] text-encre-3 tabular-nums">{i + 1}</span>
            <span className="min-w-0">
              <span className="flex items-center gap-1.5">
                {l.zone.niveau && <PuceNiveau niveau={l.zone.niveau} />}
                <span className="truncate text-[0.92rem] font-medium text-encre">{l.front.libelle}</span>
              </span>
              <span className="block text-[0.75rem] text-encre-3">depuis {l.front.depuis}</span>
            </span>
            <Volumes ligne={l} />
          </button>
        </li>
      ))}
    </ol>
  );

  const listePoints = (
    <>
      <h2 className="border-y border-trait bg-surface-2/60 px-4 py-1.5 font-mono text-[0.7rem] font-semibold tracking-wider text-encre-3 uppercase">Autres points chauds</h2>
      <ol className="divide-y divide-trait" aria-label="Autres points chauds">
        {lignesPoints.map((l) => {
          const eteint = l.semaine !== null && l.semaine < SEUIL_ACTIF;
          return (
            <li key={l.point.id}>
              <button
                type="button"
                onClick={() => setChoisie(l.point.id)}
                aria-current={choisie === l.point.id ? 'true' : undefined}
                className={`grid w-full grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2.5 text-left hover:bg-surface-2 aria-[current=true]:bg-surface-2 ${eteint ? 'opacity-55' : ''}`}
              >
                <PuceNiveau niveau={l.point.niveau} eteinte={eteint} />
                <span className="min-w-0">
                  <span className="block truncate text-[0.92rem] font-medium text-encre">{l.point.libelle}</span>
                  <span className="block text-[0.75rem] text-encre-3">{eteint ? 'calme dans la presse cette semaine' : LIBELLE_NIVEAU[l.point.niveau].toLowerCase()}</span>
                </span>
                <Volumes ligne={l} />
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );

  const listeLieux = (
    <>
      <h2 className="border-y border-trait bg-surface-2/60 px-4 py-1.5 font-mono text-[0.7rem] font-semibold tracking-wider text-encre-3 uppercase">Lieux stratégiques</h2>
      <ol className="divide-y divide-trait" aria-label="Lieux stratégiques">
        {lignesLieux.map((l) => (
          <li key={l.lieu.id}>
            <button
              type="button"
              onClick={() => setChoisie(l.lieu.id)}
              aria-current={choisie === l.lieu.id ? 'true' : undefined}
              className="grid w-full grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2.5 text-left hover:bg-surface-2 aria-[current=true]:bg-surface-2"
            >
              <PuceLieu />
              <span className="min-w-0">
                <span className="block truncate text-[0.92rem] font-medium text-encre">{l.lieu.libelle}</span>
                <span className="block truncate text-[0.75rem] text-encre-3">{LIBELLE_GENRE[l.lieu.genre].toLowerCase()} · {l.lieu.enjeu}</span>
              </span>
              <Volumes ligne={l} />
            </button>
          </li>
        ))}
      </ol>
    </>
  );

  const fermer = (
    <button type="button" className="bouton bouton-discret" onClick={() => setChoisie(null)}>
      <Globe size={16} /> Monde entier
    </button>
  );

  const croix = (
    <button type="button" className="bouton-icone absolute top-2 right-2 z-10" onClick={() => setChoisie(null)} aria-label="Fermer" title="Fermer">
      <X size={18} />
    </button>
  );

  const listeArticles = (ligneChoisie || pointChoisi || lieuChoisi) && <ArticlesDuPoint etat={articles} cle={choisie ?? ''} />;

  const detail = ligneChoisie ? (
    <div className="space-y-2.5">
      <div>
        {ligneChoisie.zone.niveau && <EtiquetteNiveau niveau={ligneChoisie.zone.niveau} />}
        <h2 className="pr-8 font-texte text-[1.05rem] leading-snug font-semibold text-encre">{ligneChoisie.front.libelle}</h2>
        <p className="text-[0.8rem] text-encre-3">
          depuis {ligneChoisie.front.depuis} · {ligneChoisie.jour ?? '…'} en 24 h · {ligneChoisie.semaine ?? '…'} en 7 j
          {ligneChoisie.accel !== null && <> · rythme {formaterAccel(ligneChoisie.accel)} sur 7 j</>}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="bouton bouton-plein" onClick={() => ouvrirChronologie(ligneChoisie.zone.id)}>
          Chronologie <ArrowRight size={16} />
        </button>
        <button type="button" className="bouton bouton-discret" onClick={() => ouvrirArticles(ligneChoisie.zone.id)}>
          <Newspaper size={16} /> Catalogue
        </button>
        {fermer}
      </div>
      {listeArticles}
    </div>
  ) : pointChoisi ? (
    <div className="space-y-2.5">
      <div>
        <EtiquetteNiveau niveau={pointChoisi.point.niveau} />
        <h2 className="pr-8 font-texte text-[1.05rem] leading-snug font-semibold text-encre">{pointChoisi.point.libelle}</h2>
        <p className="text-[0.8rem] text-encre-3">
          {pointChoisi.jour ?? '…'} en 24 h · {pointChoisi.semaine ?? '…'} en 7 j
          {pointChoisi.accel !== null && <> · rythme {formaterAccel(pointChoisi.accel)} sur 7 j</>}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">{fermer}</div>
      {listeArticles}
    </div>
  ) : lieuChoisi ? (
    <div className="space-y-2.5">
      <div>
        <span className="mb-0.5 block font-mono text-[0.68rem] font-semibold tracking-wider text-encre-2 uppercase">{LIBELLE_GENRE[lieuChoisi.lieu.genre]}</span>
        <h2 className="pr-8 font-texte text-[1.05rem] leading-snug font-semibold text-encre">{lieuChoisi.lieu.libelle}</h2>
        <p className="text-[0.85rem] text-encre-2">{lieuChoisi.lieu.enjeu}</p>
        <p className="text-[0.8rem] text-encre-3">
          {lieuChoisi.jour ?? '…'} en 24 h · {lieuChoisi.semaine ?? '…'} en 7 j
          {lieuChoisi.accel !== null && <> · rythme {formaterAccel(lieuChoisi.accel)} sur 7 j</>}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">{fermer}</div>
      {listeArticles}
    </div>
  ) : null;

  const alerte = erreur && <Erreur message={erreur} reessayer={recharger} />;

  if (grand)
    return (
      <div className="grid h-[calc(100dvh-2rem)] grid-cols-[minmax(19rem,23rem)_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] overflow-hidden">
        <aside className="flex min-h-0 flex-col border-r border-trait" aria-label="Grands dossiers sur la carte">
          <header className="border-b border-trait px-4 py-3">
            <h1 className="font-texte text-lg font-semibold">Carte</h1>
            <p className="text-[0.8rem] text-encre-3">Pastille : articles en 24 h. Teinte : volume sur 7 jours. Liseré : accélération.</p>
            <Legende />
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {alerte}
            {liste}
            {listePoints}
            {listeLieux}
          </div>
        </aside>
        <section className="relative min-h-0 min-w-0 bg-fond" aria-label="Globe">
          {globe}
          {detail && <div className="absolute top-4 bottom-4 left-4 z-10 flex w-[min(24rem,calc(100%-2rem))] flex-col"><div className="relative flex max-h-full min-h-0 flex-col">{croix}<div className="max-h-full overflow-y-auto overscroll-contain rounded-xl border border-trait bg-surface p-4 shadow-[var(--ombre)]">{detail}</div></div></div>}
          {losanges}
          {etincelles}
          {pastilles}
        </section>
      </div>
    );

  return (
    <>
      <EnTete titre="Carte" sousTitre="Les grands dossiers, là où ils se jouent" />
      {alerte}
      <div ref={cadreMobile} className="relative mb-3 h-[52dvh] scroll-mt-20 overflow-hidden rounded-xl border border-trait bg-fond">
        {globe}
        {losanges}
        {etincelles}
        {pastilles}
      </div>
      {detail && <div className="relative mb-3 rounded-xl border border-trait bg-surface p-4">{croix}{detail}</div>}
      <p className="text-[0.8rem] text-encre-3">Pastille : articles en 24 h. Teinte : volume sur 7 jours. Liseré : accélération.</p>
      <div className="mb-2">
        <Legende />
      </div>
      <div className="overflow-hidden rounded-xl border border-trait bg-surface">
        {liste}
        {listePoints}
        {listeLieux}
      </div>
    </>
  );
}

function formaterAccel(a: number): string {
  return `×${a.toLocaleString('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}`;
}

function Volumes({ ligne }: { ligne: Pick<Ligne, 'jour' | 'semaine' | 'accel'> }) {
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

/** Une petite étoile fixe en haut à droite du point : guerre (rouge) ou forte tension (ambre). */
function Etincelle({ niveau, taille }: { niveau: Niveau; taille: number }) {
  return (
    <span aria-hidden className={`etincelle etincelle-${niveau}`} style={{ '--t': `${taille}px` } as React.CSSProperties}>
      <svg className="etincelle-eclat" viewBox="-1 -1 2 2">
        <path d="M0-1C.08-.08.08-.08 1 0 .08.08.08.08 0 1-.08.08-.08.08-1 0-.08-.08-.08-.08 0-1Z" />
      </svg>
    </span>
  );
}

function PuceNiveau({ niveau, eteinte = false }: { niveau: Niveau; eteinte?: boolean }) {
  return <span aria-label={LIBELLE_NIVEAU[niveau]} className={`inline-block size-2 shrink-0 rounded-full ${eteinte ? 'bg-encre-3' : niveau === 'guerre' ? 'bg-panne' : 'bg-attention'}`} />;
}

function PuceLieu() {
  return <span aria-label="Lieu stratégique" className="inline-block size-[7px] shrink-0 rotate-45 bg-encre-2" />;
}

function EtiquetteNiveau({ niveau }: { niveau: Niveau }) {
  return <span className={`mb-0.5 block font-mono text-[0.68rem] font-semibold tracking-wider uppercase ${niveau === 'guerre' ? 'text-panne' : 'text-attention'}`}>{LIBELLE_NIVEAU[niveau]}</span>;
}

function Legende() {
  return (
    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[0.75rem] text-encre-3">
      <span className="inline-flex items-center gap-1.5">
        <PuceNiveau niveau="guerre" /> guerre
      </span>
      <span className="inline-flex items-center gap-1.5">
        <PuceNiveau niveau="tension" /> forte tension
      </span>
      <span className="inline-flex items-center gap-1.5">
        <PuceLieu /> lieu stratégique
      </span>
    </p>
  );
}

/** Derniers articles d'une zone ou d'un point chaud, les plus récents d'abord. */
function ArticlesDuPoint({ etat, cle }: { etat: { articles: Article[] | null; erreur: string | null }; cle: string }) {
  const [tout, setTout] = useState<string | null>(null);
  if (etat.erreur) return <Erreur message={etat.erreur} />;
  if (!etat.articles) return <Squelettes nombre={2} />;
  if (etat.articles.length === 0) return <p className="text-[0.85rem] text-encre-3">Aucun article dans la base pour l’instant.</p>;
  const visibles = tout === cle ? etat.articles : etat.articles.slice(0, ARTICLES_VISIBLES);
  return (
    <section aria-label="Derniers articles" className="space-y-2 border-t border-trait pt-3">
      <h3 className="font-mono text-[0.7rem] font-semibold tracking-wider text-encre-3 uppercase">Derniers articles</h3>
      {visibles.map((a) => (
        <CarteArticle key={a.id} article={a} compacte />
      ))}
      {etat.articles.length > visibles.length && (
        <button type="button" className="bouton bouton-discret w-full justify-center" onClick={() => setTout(cle)}>
          {etat.articles.length - visibles.length} de plus
        </button>
      )}
    </section>
  );
}
