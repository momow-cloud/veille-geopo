/**
 * Catalogue : viser des sujets précis (pays, géoéconomie, énergie, climat…) et lire ce qui en parle.
 *
 * On coche des cibles : OU dans une même famille, ET entre familles
 * (« Chine » ou « Taïwan », et « Semi-conducteurs »). Les cibles personnelles
 * (libellé + mots-clés) restent sur l'appareil ; « Suivre en dossier » en fait un dossier.
 */
import { CATALOGUE, FAMILLES, filtresSelection, type Cible, type Famille } from '@veille/shared/catalogue';
import { MODELE_ETAT } from '@veille/shared/constantes';
import { Crosshair, FolderPlus, Plus, RotateCw, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { ListeArticles } from '@/components/ListeArticles';
import { EVENEMENT_RECHERCHE } from '@/components/Terminal';
import { EnTete, EtatVide, Feuille } from '@/components/ui';
import { scoreFlou, useGrandEcran, useRaccourcis } from '@/lib/clavier';
import { api } from '@/services/api';
import { signalerErreur, useCatalogue, useInterface, type PeriodeCatalogue } from '@/stores';

const PERIODES: { valeur: PeriodeCatalogue; libelle: string; aide: string }[] = [
  { valeur: 'jour', libelle: '24 h', aide: 'Paru ces dernières 24 h' },
  { valeur: 'tout', libelle: 'Tout', aide: 'Tout le fil conservé' },
];

/** Toutes les cibles : le catalogue puis celles de l'utilisateur. */
function useCibles() {
  const perso = useCatalogue((s) => s.perso);
  return useMemo(() => [...CATALOGUE, ...perso], [perso]);
}

/** Volume de chaque cible sur 7 jours (un seul appel). */
function useComptes(cibles: Cible[], generation: number) {
  const [comptes, setComptes] = useState<Record<string, number> | null>(null);
  const cle = cibles.map((c) => c.id).join(',');
  useEffect(() => {
    let actif = true;
    api
      .comptesCatalogue(cibles.map((c) => ({ id: c.id, mots: c.mots, regions: c.region ? [c.region] : undefined, themes: c.theme ? [c.theme] : undefined })))
      .then((r) => actif && setComptes(r.comptes), () => {});
    return () => {
      actif = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle, generation]);
  return comptes;
}

export function Catalogue() {
  const grand = useGrandEcran();
  const cibles = useCibles();
  const { selection, periode, basculer, vider, definirPeriode } = useCatalogue();
  const [generation, setGeneration] = useState(0);
  const comptes = useComptes(cibles, generation);
  const [recherche, setRecherche] = useState('');
  const [creation, setCreation] = useState(false);
  const [vueMobile, setVueMobile] = useState<'catalogue' | 'articles'>('catalogue');
  const champ = useRef<HTMLInputElement>(null);
  const libre = useInterface((s) => s.panneau === null) && !creation;

  const choisies = useMemo(() => cibles.filter((c) => selection.includes(c.id)), [cibles, selection]);
  const filtres = useMemo(() => {
    const f = filtresSelection(choisies);
    return { vue: periode, regions: f.regions, themes: f.themes, mots: f.mots };
  }, [choisies, periode]);

  useEffect(() => {
    const focaliser = () => champ.current?.focus();
    window.addEventListener(EVENEMENT_RECHERCHE, focaliser);
    return () => window.removeEventListener(EVENEMENT_RECHERCHE, focaliser);
  }, []);

  useRaccourcis([
    { touches: 'x', actif: libre, action: vider },
    { touches: 'r', actif: libre, action: () => setGeneration((g) => g + 1) },
    { touches: 't', actif: libre, action: () => definirPeriode(periode === 'jour' ? 'tout' : 'jour') },
    { touches: '+', actif: libre, action: () => setCreation(true) },
  ]);

  const panneauCibles = (
    <PanneauCibles
      cibles={cibles}
      comptes={comptes}
      recherche={recherche}
      setRecherche={setRecherche}
      refChamp={champ}
      creer={() => setCreation(true)}
      dense={grand}
    />
  );

  const resultats =
    choisies.length === 0 ? (
      <EtatVide icone={<Crosshair size={36} strokeWidth={1.5} />} titre="Choisis une ou plusieurs cibles">
        Pays, organisations, géoéconomie, énergie, climat… Dans une même famille, les cibles s’additionnent ; entre familles, elles se croisent
        (« Chine » ou « Taïwan », et « Semi-conducteurs »).
      </EtatVide>
    ) : (
      <ListeArticles
        key={`${periode}-${generation}`}
        filtres={filtres}
        defilementPropre={grand}
        vide={
          <EtatVide icone={<Crosshair size={36} strokeWidth={1.5} />} titre="Rien sur cette cible">
            {periode === 'jour' ? 'Rien ces dernières 24 h. Passe sur « Tout ».' : 'Aucun article conservé ne croise ces cibles. Retire-en une.'}
          </EtatVide>
        }
      />
    );

  const barreSelection = (
    <BarreSelection choisies={choisies} periode={periode} definirPeriode={definirPeriode} retirer={basculer} vider={vider} recharger={() => setGeneration((g) => g + 1)} />
  );

  const feuille = creation && <FeuilleCible fermer={() => setCreation(false)} />;

  if (grand)
    return (
      <div className="grid h-[calc(100dvh-2rem)] grid-rows-[minmax(0,1fr)] grid-cols-[minmax(20rem,26rem)_minmax(0,1fr)] overflow-hidden">
        <aside className="flex min-h-0 flex-col border-r border-trait" aria-label="Cibles">
          {panneauCibles}
        </aside>
        <section className="flex min-h-0 min-w-0 flex-col" aria-label="Articles des cibles">
          <div className="border-b border-trait px-5 py-2.5">{barreSelection}</div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
            <div className="mx-auto max-w-3xl pt-2">{resultats}</div>
          </div>
        </section>
        {feuille}
      </div>
    );

  return (
    <>
      <EnTete
        titre="Catalogue"
        sousTitre="Viser un pays, une ressource, un enjeu"
        actions={
          <button className="bouton-icone" onClick={() => setCreation(true)} aria-label="Nouvelle cible">
            <Plus size={20} />
          </button>
        }
      />
      <div role="tablist" aria-label="Catalogue ou articles" className="mb-3 flex rounded-lg bg-surface-2 p-0.5">
        {(['catalogue', 'articles'] as const).map((v) => (
          <button
            key={v}
            role="tab"
            aria-selected={vueMobile === v}
            onClick={() => setVueMobile(v)}
            className="h-9 flex-1 rounded-md px-2 text-[0.88rem] font-medium text-encre-3 aria-selected:bg-surface aria-selected:text-encre aria-selected:shadow-sm"
          >
            {v === 'catalogue' ? `Cibles${selection.length ? ` · ${selection.length}` : ''}` : 'Articles'}
          </button>
        ))}
      </div>
      {vueMobile === 'catalogue' ? (
        <>
          {panneauCibles}
          {choisies.length > 0 && (
            <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-20 px-4">
              <button className="bouton bouton-plein mx-auto flex w-full max-w-md justify-center shadow-lg" onClick={() => setVueMobile('articles')}>
                Voir les articles · {choisies.length} cible{choisies.length > 1 ? 's' : ''}
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="mb-4">{barreSelection}</div>
          {resultats}
        </>
      )}
      {feuille}
    </>
  );
}

function BarreSelection({
  choisies,
  periode,
  definirPeriode,
  retirer,
  vider,
  recharger,
}: {
  choisies: Cible[];
  periode: PeriodeCatalogue;
  definirPeriode: (p: PeriodeCatalogue) => void;
  retirer: (id: string) => void;
  vider: () => void;
  recharger: () => void;
}) {
  const [, aller] = useLocation();
  const [creation, setCreation] = useState(false);
  // Un dossier se crée à partir de mots-clés : régions et thèmes du classement n'en ont pas.
  const mots = [...new Set(choisies.flatMap((c) => c.mots ?? []))];
  const croise = new Set(choisies.filter((c) => c.mots?.length).map((c) => c.famille)).size > 1;

  async function suivreEnDossier() {
    if (croise && !window.confirm('Un dossier cherche « au moins un » de ses mots-clés : le croisement entre familles sera perdu. Continuer ?')) return;
    setCreation(true);
    try {
      const titre = choisies.map((c) => c.libelle).join(' · ').slice(0, 120);
      // Un seul grand dossier choisi : le nouveau dossier lui est rattaché (sa thèse nourrira « L'essentiel »).
      const fronts = choisies.filter((c) => c.famille === 'fronts');
      const { dossier } = await api.creerDossier({
        titre,
        motsCles: mots.map((m) => m.slice(0, 60)).filter((m) => m.replace(/"/g, '').length >= 2).slice(0, 30),
        etat: MODELE_ETAT,
        actif: true,
        frontId: fronts.length === 1 ? fronts[0]!.id : null,
      });
      aller(`/dossiers/${dossier.id}`);
    } catch (e) {
      signalerErreur(e);
    } finally {
      setCreation(false);
    }
  }

  const familles = FAMILLES.filter((f) => choisies.some((c) => c.famille === f.id));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="tablist" aria-label="Période" className="flex rounded-lg bg-surface-2 p-0.5">
        {PERIODES.map((p) => (
          <button
            key={p.valeur}
            role="tab"
            aria-selected={periode === p.valeur}
            title={`${p.aide} (t)`}
            onClick={() => definirPeriode(p.valeur)}
            className="h-7 rounded-md px-3 text-[0.78rem] font-medium text-encre-3 hover:text-encre aria-selected:bg-surface aria-selected:text-encre aria-selected:shadow-sm"
          >
            {p.libelle}
          </button>
        ))}
      </div>
      {familles.map((f, i) => (
        <span key={f.id} className="flex flex-wrap items-center gap-1.5">
          {i > 0 && <span className="font-mono text-[0.68rem] font-semibold text-accent">ET</span>}
          {choisies
            .filter((c) => c.famille === f.id)
            .map((c, j) => (
              <span key={c.id} className="flex items-center gap-1.5">
                {j > 0 && <span className="font-mono text-[0.68rem] text-encre-3">ou</span>}
                <button onClick={() => retirer(c.id)} className="flex h-7 items-center gap-1 rounded-md bg-encre px-2 text-xs font-medium text-fond" title="Retirer">
                  <span className="max-w-44 truncate">{c.libelle}</span> <X size={12} />
                </button>
              </span>
            ))}
        </span>
      ))}
      {choisies.length > 0 && (
        <span className="ml-auto flex items-center gap-1">
          {mots.length > 0 && (
            <button className="bouton-icone h-8 w-8" onClick={() => void suivreEnDossier()} disabled={creation} aria-label="Suivre en dossier" title="Suivre en dossier (le briefing en tiendra compte)">
              <FolderPlus size={16} />
            </button>
          )}
          <button className="bouton-icone h-8 w-8" onClick={recharger} aria-label="Actualiser (r)" title="Actualiser (r)">
            <RotateCw size={15} />
          </button>
          <button onClick={vider} className="px-1 font-mono text-[0.7rem] text-encre-3 hover:text-encre" title="Tout décocher (x)">
            EFFACER
          </button>
        </span>
      )}
    </div>
  );
}

function PanneauCibles({
  cibles,
  comptes,
  recherche,
  setRecherche,
  refChamp,
  creer,
  dense,
}: {
  cibles: Cible[];
  comptes: Record<string, number> | null;
  recherche: string;
  setRecherche: (s: string) => void;
  refChamp: React.RefObject<HTMLInputElement | null>;
  creer: () => void;
  dense: boolean;
}) {
  const { selection, basculer, retirerPerso } = useCatalogue();
  const q = recherche.trim();
  // La recherche porte sur le libellé et les mots-clés (« lithium » trouve « Terres rares & minerais critiques »).
  const visibles = q
    ? cibles
        .map((c) => ({ c, s: Math.max(scoreFlou(q, c.libelle), ...(c.mots ?? []).map((m) => (scoreFlou(q, m.replace(/"/g, '')) >= 80 ? 60 : 0))) }))
        .filter((x) => x.s > 0)
        .map((x) => x.c)
    : cibles;

  const familles = FAMILLES.filter((f) => f.id !== 'perso' || cibles.some((c) => c.famille === 'perso'));

  return (
    <>
      <div className={`flex items-center gap-2 ${dense ? 'border-b border-trait px-3 py-2' : 'mb-4'}`}>
        <div className="relative flex-1">
          <Search size={dense ? 15 : 18} className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-encre-3 ${dense ? 'left-2.5' : 'left-3.5'}`} aria-hidden />
          <input
            ref={refChamp}
            type="search"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                if (recherche) setRecherche('');
                else (e.target as HTMLInputElement).blur();
              }
              // Entrée : coche la première cible trouvée.
              if (e.key === 'Enter' && q && visibles[0]) {
                e.preventDefault();
                basculer(visibles[0].id);
                setRecherche('');
              }
            }}
            placeholder="Une cible : lithium, Sahel, OTAN…"
            aria-label="Chercher une cible"
            className={dense ? 'h-9 w-full rounded-lg border border-trait bg-surface pr-8 pl-8 text-sm outline-none focus:border-accent' : 'champ pl-10'}
          />
          {dense && <kbd className="touche absolute top-1/2 right-2 -translate-y-1/2">/</kbd>}
        </div>
        {dense && (
          <button className="bouton-icone h-9 w-9" onClick={creer} aria-label="Nouvelle cible (+)" title="Nouvelle cible (+)">
            <Plus size={17} />
          </button>
        )}
      </div>

      <div className={dense ? 'min-h-0 flex-1 overflow-y-auto px-3 py-3' : 'pb-16'}>
        {visibles.length === 0 && (
          <p className="px-1 text-sm text-encre-3">
            Aucune cible ne correspond.{' '}
            <button className="text-accent underline" onClick={creer}>
              En créer une
            </button>
            .
          </p>
        )}
        {familles.map((f) => {
          const liste = visibles.filter((c) => c.famille === f.id);
          if (liste.length === 0) return null;
          return (
            <section key={f.id} className="mb-4">
              <h2 className="mb-1.5 flex items-baseline justify-between px-1 font-mono text-[0.66rem] font-semibold tracking-wider text-encre-3 uppercase">
                {f.libelle}
                {comptes && f.id === FAMILLES[0].id && <span className="font-normal normal-case">articles · 7 j</span>}
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {liste.map((c) => (
                  <PuceCible
                    key={c.id}
                    cible={c}
                    compte={comptes?.[c.id]}
                    actif={selection.includes(c.id)}
                    basculer={() => basculer(c.id)}
                    retirer={c.famille === 'perso' ? () => retirerPerso(c.id) : undefined}
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}

function PuceCible({ cible, compte, actif, basculer, retirer }: { cible: Cible; compte: number | undefined; actif: boolean; basculer: () => void; retirer?: (() => void) | undefined }) {
  const aide = cible.mots?.length ? `Mots-clés : ${cible.mots.map((m) => m.replace(/"/g, '')).join(', ')}` : 'Classement par région ou thème';
  return (
    <span className="group flex items-stretch">
      <button
        onClick={basculer}
        aria-pressed={actif}
        title={aide}
        className={`flex h-8 items-center gap-1.5 border border-trait px-2.5 text-[0.82rem] text-encre-2 hover:border-encre-3 hover:text-encre aria-pressed:border-encre aria-pressed:bg-encre aria-pressed:text-fond ${retirer ? 'rounded-l-md' : 'rounded-md'} ${compte === 0 && !actif ? 'opacity-50' : ''}`}
      >
        {cible.libelle}
        {compte !== undefined && <span className="font-mono text-[0.68rem] tabular-nums opacity-70">{compte}</span>}
      </button>
      {retirer && (
        <button
          onClick={() => window.confirm(`Supprimer la cible « ${cible.libelle} » ?`) && retirer()}
          className="flex h-8 items-center rounded-r-md border border-l-0 border-trait px-1.5 text-encre-3 hover:text-panne"
          aria-label={`Supprimer la cible ${cible.libelle}`}
          title="Supprimer cette cible"
        >
          <Trash2 size={13} />
        </button>
      )}
    </span>
  );
}

/** Nouvelle cible : un libellé et des mots-clés (FR et EN), séparés par des virgules. */
function FeuilleCible({ fermer }: { fermer: () => void }) {
  const ajouter = useCatalogue((s) => s.ajouterPerso);
  const [libelle, setLibelle] = useState('');
  const [mots, setMots] = useState('');
  const liste = mots
    .split(',')
    .map((m) => m.trim().toLowerCase())
    .filter((m) => m.replace(/"/g, '').length >= 2);
  const valide = libelle.trim().length > 0 && liste.length > 0;

  function enregistrer() {
    if (!valide) return;
    ajouter({ id: `perso-${Date.now().toString(36)}`, famille: 'perso' as Famille, libelle: libelle.trim().slice(0, 60), mots: liste.slice(0, 40) });
    fermer();
  }

  return (
    <Feuille
      ouverte
      fermer={fermer}
      titre="Nouvelle cible"
      pied={
        <button className="bouton bouton-plein w-full" disabled={!valide} onClick={enregistrer}>
          Ajouter et cocher
        </button>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          enregistrer();
        }}
      >
        <label className="block">
          <span className="etiquette mb-1.5 block">Libellé</span>
          <input className="champ" value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="Corridor IMEC" autoFocus />
        </label>
        <label className="block">
          <span className="etiquette mb-1.5 block">Mots-clés, séparés par des virgules</span>
          <textarea
            className="champ min-h-24"
            value={mots}
            onChange={(e) => setMots(e.target.value)}
            placeholder={'imec, corridor inde-moyen-orient, india-middle east, "port de haïfa"'}
          />
        </label>
        <p className="text-[0.8rem] leading-relaxed text-encre-3">
          Au moins un des mots, dans le titre ou l’extrait. Un mot seul vaut pour ses dérivés (« sanction » → sanctions) ; entre guillemets, le mot exact ;
          plusieurs mots, l’expression. Pense à l’anglais : la moitié des sources l’est. La cible reste sur cet appareil ; « Suivre en dossier » la rend
          visible au briefing.
        </p>
        <button type="submit" hidden />
      </form>
    </Feuille>
  );
}
