/**
 * Fil en mode terminal (grand écran) : trois colonnes, tout au clavier.
 *   gauche  : dossiers, régions, thèmes avec le volume des dernières 24 h
 *   centre  : une ligne par sujet (j/k pour naviguer), avec ce qu'il y a de neuf
 *   droite  : le sujet sélectionné, ses articles (seul le neuf est montré), tes notes
 */
import { LIBELLES_REGIONS, LIBELLES_THEMES, REGIONS, THEMES, lienArchive, type Region, type Theme } from '@veille/shared/constantes';
import { Archive, Bookmark, ChevronRight, ExternalLink, Languages, Maximize2, Minimize2, PanelRightClose, PanelRightOpen, FilePlus2, Lock, NotebookPen, RotateCw, Search, X } from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { useRaccourcis } from '@/lib/clavier';
import { cleDuJour, depuis, heureDe, joursDepuis, libelleJour } from '@/lib/dates';
import { useDiffere, useVisible } from '@/lib/hooks';
import { basculerTraduction, useTraduits } from '@/lib/traduction';
import { useFil } from '@/lib/useFil';
import { api, type EtatGeneral } from '@/services/api';
import type { Article, Note } from '@/services/types';
import { signalerErreur, useFiltres, useInterface, useMiseEnPage } from '@/stores';
import { FeuilleAjoutPiece, FeuilleNote } from './articles';
import { EVENEMENT_PRECEDENTS, SuiviSujet, titreLigne } from './Sujet';
import { EVENEMENT_RECHERCHE } from './Terminal';
import { OngletsVue, vueSuivante } from './VuesFil';

export function FilTerminal() {
  const filtres = useFiltres();
  const q = useDiffere(filtres.q, 300);
  const fil = useFil({ vue: filtres.vue, ecartes: filtres.ecartes, q, regions: filtres.regions, themes: filtres.themes, sources: filtres.sources, favoris: filtres.favoris, ...(filtres.dossier ? { dossier: filtres.dossier } : {}) });
  const [selection, setSelection] = useState(0);
  const [feuille, setFeuille] = useState<'note' | 'piece' | null>(null);
  const [etat, setEtat] = useState<EtatGeneral | null>(null);
  const recherche = useRef<HTMLInputElement>(null);
  const liste = useRef<HTMLDivElement>(null);
  const panneauOuvert = useInterface((s) => s.panneau !== null) || feuille !== null;
  const article = fil.articles[selection];
  const { detailReplie, basculerDetail, detailAgrandi, montrerDetail, reduireDetail } = useMiseEnPage();

  useEffect(() => {
    api.etat().then(setEtat, () => {});
  }, [fil.articles.length === 0]);

  useEffect(() => setSelection(0), [filtres.vue, filtres.ecartes, q, filtres.regions, filtres.themes, filtres.sources, filtres.favoris, filtres.dossier]);

  useEffect(() => {
    const focaliser = () => recherche.current?.focus();
    window.addEventListener(EVENEMENT_RECHERCHE, focaliser);
    return () => window.removeEventListener(EVENEMENT_RECHERCHE, focaliser);
  }, []);

  useEffect(() => {
    liste.current?.querySelector(`[data-index="${selection}"]`)?.scrollIntoView({ block: 'nearest' });
    if (selection >= fil.articles.length - 5) fil.chargerSuite();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection]);

  async function basculerFavori(a: Article) {
    const maj = { ...a, favori: !a.favori };
    fil.mettreAJour(maj);
    try {
      await api.favori(a.id, maj.favori);
    } catch (e) {
      fil.mettreAJour(a);
      signalerErreur(e);
    }
  }

  const deplacer = (pas: number) => setSelection((i) => Math.max(0, Math.min(i + pas, fil.articles.length - 1)));
  const ouvrir = () => article && window.open(article.url, '_blank', 'noopener,noreferrer');
  const archive = article?.payant ? lienArchive(article.url) : undefined;
  const actif = !panneauOuvert;

  useRaccourcis([
    { touches: 'j', actif, action: () => deplacer(1) },
    { touches: 'arrowdown', actif, action: () => deplacer(1) },
    { touches: 'k', actif, action: () => deplacer(-1) },
    { touches: 'arrowup', actif, action: () => deplacer(-1) },
    { touches: 'o', actif, action: ouvrir },
    { touches: 'l', actif: actif && !!archive, action: () => archive && window.open(archive, '_blank', 'noopener,noreferrer') },
    { touches: 'enter', actif, action: () => (detailAgrandi ? reduireDetail() : montrerDetail(true)) },
    { touches: 'escape', actif: actif && detailAgrandi, action: reduireDetail },
    { touches: 'f', actif, action: () => article && void basculerFavori(article) },
    { touches: 'n', actif, action: () => article && setFeuille('note') },
    { touches: 'a', actif, action: () => article && setFeuille('piece') },
    { touches: 'r', actif, action: fil.recharger },
    { touches: 'x', actif, action: filtres.reinitialiser },
    { touches: 'p', actif, action: basculerDetail },
    { touches: 't', actif, action: basculerTraduction },
    {
      touches: 'h',
      actif,
      action: () => {
        if (!article) return;
        // Colonne de droite dépliée d'abord : le sujet doit y être monté pour recevoir la demande.
        montrerDetail(false);
        setTimeout(() => window.dispatchEvent(new Event(EVENEMENT_PRECEDENTS)), detailReplie ? 120 : 0);
      },
    },
    { touches: 'v', actif, action: () => filtres.modifier({ vue: vueSuivante(filtres.vue), favoris: false, ecartes: false }) },
    ...Array.from({ length: 9 }, (_, i) => ({
      touches: String(i + 1),
      actif,
      action: () => {
        const d = etat?.dossiers[i];
        if (d) filtres.modifier({ dossier: filtres.dossier === d.id ? null : d.id });
      },
    })),
  ]);

  return (
    <div
      className={`grid h-[calc(100dvh-2rem)] grid-rows-[minmax(0,1fr)] overflow-hidden ${detailAgrandi ? 'grid-cols-[12.5rem_minmax(0,1fr)]' : detailReplie ? 'grid-cols-[12.5rem_minmax(0,1fr)_2.75rem]' : 'grid-cols-[12.5rem_minmax(0,1fr)_minmax(24rem,34vw)]'}`}
    >
      <PanneauFiltresTerminal etat={etat} />

      <section className={`min-w-0 flex-col border-r border-trait ${detailAgrandi ? 'hidden' : 'flex'}`} aria-label="Fil d’articles">
        <div className="flex items-center gap-2 border-b border-trait px-3 py-2">
          <OngletsVue dense />
          <kbd className="touche" title="Changer de vue (v)">v</kbd>
        </div>
        <div className="flex items-center gap-2 border-b border-trait px-3 py-2">
          <div className="relative flex-1">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-encre-3" aria-hidden />
            <input
              ref={recherche}
              type="search"
              value={filtres.q}
              onChange={(e) => filtres.modifier({ q: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'Escape') {
                  e.preventDefault();
                  if (e.key === 'Escape' && filtres.q) filtres.modifier({ q: '' });
                  else (e.target as HTMLInputElement).blur();
                }
              }}
              placeholder="Rechercher   « expression »   -exclure"
              aria-label="Rechercher dans les articles"
              className="h-9 w-full rounded-lg border border-trait bg-surface pr-12 pl-8 text-sm outline-none focus:border-accent"
            />
            <kbd className="touche absolute top-1/2 right-2 -translate-y-1/2">/</kbd>
          </div>
          <FiltresActifs etat={etat} />
          <button className="bouton-icone h-9 w-9" onClick={fil.recharger} aria-label="Actualiser (r)" title="Actualiser (r)">
            <RotateCw size={16} />
          </button>
        </div>

        <ListeDense
          moment={filtres.vue === 'moment' && !filtres.favoris && !filtres.ecartes}
          fil={fil}
          selection={selection}
          choisir={(i, grand) => {
            setSelection(i);
            montrerDetail(grand);
          }}
          refListe={liste}
        />
      </section>

      {detailReplie ? (
        <aside className="flex flex-col items-center bg-surface py-2" aria-label="Détail replié">
          <button className="bouton-icone h-9 w-9" onClick={basculerDetail} aria-label="Déplier le détail (p)" title="Déplier le détail (p)">
            <PanelRightOpen size={17} />
          </button>
        </aside>
      ) : (
        <Detail
          article={article}
          basculerFavori={basculerFavori}
          actionFeuille={setFeuille}
          replier={basculerDetail}
          agrandi={detailAgrandi}
          basculerGrand={() => (detailAgrandi ? reduireDetail() : montrerDetail(true))}
        />
      )}

      {feuille === 'note' && article && <FeuilleNote articles={[article]} fermer={() => setFeuille(null)} />}
      {feuille === 'piece' && article && <FeuilleAjoutPiece article={article} fermer={() => setFeuille(null)} />}
    </div>
  );
}

function FiltresActifs({ etat }: { etat: EtatGeneral | null }) {
  const f = useFiltres();
  const dossier = etat?.dossiers.find((d) => d.id === f.dossier);
  const puces = [
    ...(dossier ? [{ cle: 'd', libelle: `Dossier : ${dossier.titre}`, retirer: () => f.modifier({ dossier: null }) }] : []),
    ...(f.favoris ? [{ cle: 'fav', libelle: 'Favoris', retirer: () => f.modifier({ favoris: false }) }] : []),
    ...(f.ecartes ? [{ cle: 'ecartes', libelle: 'Écartés par le tri', retirer: () => f.modifier({ ecartes: false }) }] : []),
    ...f.regions.map((r) => ({ cle: r, libelle: LIBELLES_REGIONS[r as Region], retirer: () => f.basculer('regions', r) })),
    ...f.themes.map((t) => ({ cle: t, libelle: LIBELLES_THEMES[t as Theme], retirer: () => f.basculer('themes', t) })),
  ];
  if (puces.length === 0) return null;
  return (
    <div className="flex max-w-[55%] items-center gap-1.5 overflow-hidden">
      {puces.slice(0, 3).map((p) => (
        <button key={p.cle} onClick={p.retirer} className="flex h-7 shrink-0 items-center gap-1 rounded-md bg-encre px-2 text-xs font-medium text-fond">
          <span className="max-w-40 truncate">{p.libelle}</span> <X size={12} />
        </button>
      ))}
      {puces.length > 3 && <span className="font-mono text-xs text-encre-3">+{puces.length - 3}</span>}
      <button onClick={f.reinitialiser} className="shrink-0 text-[0.75rem] text-encre-3 hover:text-encre" title="Effacer les filtres (x)">
        Effacer
      </button>
    </div>
  );
}

function ListeDense({
  moment,
  fil,
  selection,
  choisir,
  refListe,
}: {
  moment: boolean;
  fil: ReturnType<typeof useFil>;
  selection: number;
  /** Clic : montre le sujet à droite ; double-clic (grand) : l'affiche en grand. */
  choisir: (i: number, grand?: boolean) => void;
  refListe: React.RefObject<HTMLDivElement | null>;
}) {
  const sentinelle = useVisible(fil.chargerSuite, Boolean(fil.suivant) && !fil.chargement);
  // Mode traduction : seuls les articles hors sujet (le titre d'un sujet est déjà rédigé en français).
  const traduits = useTraduits(fil.articles.filter((a) => !a.sujet).map((a) => a.id));
  let jourPrecedent = '';

  if (fil.erreur && fil.articles.length === 0) return <p className="p-6 text-sm text-panne">{fil.erreur}</p>;
  if (fil.chargement && fil.articles.length === 0) return <p className="p-6 text-sm text-encre-3">Chargement…</p>;
  if (fil.articles.length === 0)
    return (
      <p className="p-6 text-sm text-encre-3">
        {moment ? 'Aucune affaire en cours ne correspond (3 articles de 2 sources au moins, actifs ces 7 jours).' : 'Aucun article ne correspond.'} Élargis les filtres (x) ou change de vue (v).
      </p>
    );

  return (
    <div
      ref={refListe}
      role="listbox"
      aria-label="Articles"
      className="min-h-0 flex-1 overflow-y-auto"
      // Filet de sécurité de la sentinelle : à 600 px du bas, on charge la suite.
      onScroll={(e) => {
        const el = e.currentTarget;
        if (el.scrollHeight - el.scrollTop - el.clientHeight < 600) fil.chargerSuite();
      }}
    >
      {fil.articles.map((a, i) => {
        const jour = cleDuJour(a.publieLe);
        // Du moment : classé par activité, pas par date.
        const separateur = !moment && jour !== jourPrecedent;
        jourPrecedent = jour;
        const duree = a.sujet ? joursDepuis(a.sujet.debut) : 0;
        return (
          <Fragment key={a.id}>
            {moment && i === 0 && (
              <div className="sticky top-0 z-10 border-b border-trait bg-surface-2/95 px-3 py-1 text-[0.75rem] font-semibold text-encre-3 backdrop-blur">
                Affaires en cours, les plus actives sur 72 h
              </div>
            )}
            {separateur && (
              <div className="sticky top-0 z-10 border-b border-trait bg-surface-2/95 px-3 py-1 text-[0.75rem] font-semibold text-encre-3 backdrop-blur">
                {libelleJour(a.publieLe)}
              </div>
            )}
            <div
              role="option"
              data-index={i}
              aria-selected={i === selection}
              onClick={() => choisir(i)}
              onDoubleClick={() => choisir(i, true)}
              title="Clic : détail à droite · double-clic : en grand"

              className="grid cursor-default grid-cols-[2.6rem_minmax(0,1fr)_auto] items-baseline gap-x-3 border-b border-l-2 border-b-trait/50 border-l-transparent px-3 py-[0.45rem] hover:bg-surface-2/60 aria-selected:border-l-accent aria-selected:bg-accent-doux"
            >
              {moment ? (
                <span className="font-mono text-[0.72rem] text-encre-3 tabular-nums" title={`Suivi depuis ${duree} jour${duree > 1 ? 's' : ''} ; ${a.sujet?.recents ?? 0} articles en 72 h`}>
                  J+{duree}
                </span>
              ) : (
                <time className="font-mono text-[0.72rem] text-encre-3 tabular-nums">{heureDe(a.publieLe)}</time>
              )}
              <span className="truncate text-[0.88rem] text-encre" title={traduits.de(a.id) ? a.titre : undefined}>
                {a.sujet ? titreLigne(a) : (traduits.de(a.id)?.titre ?? a.titre)}
              </span>
              <span className="flex items-center gap-1.5 text-[0.74rem] text-encre-3">
                {a.favori && <Bookmark size={11} className="text-accent" fill="currentColor" aria-label="favori" />}
                {!moment && duree > 0 && (
                  <span className="text-accent" title={`Affaire suivie depuis ${duree} jour${duree > 1 ? 's' : ''} (voir « Du moment »)`}>
                    ↺ {duree} j
                  </span>
                )}
                {moment && a.sujet?.recents ? <span title="Articles des dernières 72 h">+{a.sujet.recents}</span> : null}
                {a.sujet ? (
                  <span className="rounded bg-surface-2 px-1.5 py-px font-semibold text-encre-2 tabular-nums" title={`${a.sujet.nbArticles} articles, ${a.sujet.nbSources} sources`}>
                    {a.sujet.nbSources > 1 ? `${a.sujet.nbSources} src` : `${a.sujet.nbArticles} art`}
                  </span>
                ) : (
                  <span className="max-w-32 truncate">{a.sourceNom}</span>
                )}
              </span>
              {a.sujet?.dernierApport && (
                <span className="col-start-2 col-end-4 truncate text-[0.78rem] text-encre-3">
                  <span className="text-accent">↳ </span>
                  {a.sujet.dernierApport}
                </span>
              )}
            </div>
          </Fragment>
        );
      })}
      <div ref={sentinelle} className="h-px" />
      {fil.chargement && <p className="p-3 text-sm text-encre-3">Chargement…</p>}
    </div>
  );
}

function Detail({
  article,
  basculerFavori,
  actionFeuille,
  replier,
  agrandi,
  basculerGrand,
}: {
  article: Article | undefined;
  basculerFavori: (a: Article) => Promise<void>;
  actionFeuille: (f: 'note' | 'piece') => void;
  replier: () => void;
  agrandi: boolean;
  basculerGrand: () => void;
}) {
  const id = useDiffere(article?.id, 180);
  const sujetId = useDiffere(article?.sujet?.id, 180);
  const [notes, setNotes] = useState<Note[]>([]);
  const traduits = useTraduits([article && !article.sujet ? id : undefined]);
  const traduction = article && !article.sujet ? traduits.de(article.id) : undefined;

  useEffect(() => {
    if (!id) return;
    let actif = true;
    api.notes({ article: id }).then((r) => actif && setNotes(r.notes), () => {});
    return () => {
      actif = false;
    };
  }, [id]);

  const boutonReplier = (
    <div className="absolute top-2 right-2 flex gap-0.5">
      <button
        className="bouton-icone h-8 w-8"
        onClick={basculerGrand}
        aria-label={agrandi ? 'Revenir au fil (Échap)' : 'Afficher en grand (Entrée)'}
        title={agrandi ? 'Revenir au fil (Échap)' : 'Afficher en grand (Entrée, ou double-clic sur la ligne)'}
      >
        {agrandi ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
      </button>
      {!agrandi && (
        <button className="bouton-icone h-8 w-8" onClick={replier} aria-label="Replier le détail (p)" title="Replier le détail (p)">
          <PanelRightClose size={16} />
        </button>
      )}
    </div>
  );

  if (!article)
    return (
      <aside className="relative p-8 text-sm text-encre-3">
        {boutonReplier}
        Sélectionne une ligne (j / k).
      </aside>
    );

  const date = new Date(article.publieLe).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
  const bouton = (touche: string, libelle: string, Icone: typeof Bookmark, action: () => void, actifEtat = false) => (
    <button
      onClick={action}
      title={`${libelle} (${touche})`}
      className={`flex h-8 items-center gap-1.5 rounded-md px-2 text-[0.8rem] hover:bg-surface-2 ${actifEtat ? 'text-accent' : 'text-encre-2'}`}
    >
      <Icone size={15} fill={actifEtat ? 'currentColor' : 'none'} /> {libelle}
    </button>
  );

  return (
    <aside className="relative min-w-0 overflow-y-auto bg-surface px-7 py-6" aria-label="Sujet sélectionné">
      {boutonReplier}
      <div className={agrandi ? 'mx-auto max-w-3xl' : ''}>
      <div className="pr-16 text-[0.8rem] text-encre-3">
        {article.sujet ? (
          <>
            <span className="font-semibold text-encre-2">{article.sujet.nbSources} sources</span> · {article.sujet.nbArticles} articles · depuis {depuis(article.sujet.debut)}
          </>
        ) : (
          <>
            <span className="font-semibold text-encre-2">{article.sourceNom}</span> · {date}
            {article.payant && (
              <>
                {' · '}
                <Lock size={10} className="inline" aria-hidden /> abonné
              </>
            )}
          </>
        )}
      </div>
      <h2 className="mt-2.5 font-texte text-[1.4rem] leading-snug font-semibold tracking-[-0.01em]">{traduction?.titre ?? titreLigne(article)}</h2>
      {!article.sujet &&
        (article.resume ? (
          <p className="mt-3 font-texte text-[1rem] leading-relaxed text-encre-2">{traduction?.resume || article.resume}</p>
        ) : (
          <p className="mt-3 text-sm text-encre-3">Pas de chapô dans le flux.</p>
        ))}
      {traduction && (
        <p className="mt-2 text-[0.8rem] leading-snug text-encre-3">
          <span className="font-mono text-[0.66rem] font-semibold tracking-wider text-accent uppercase">Traduit · original </span>
          {article.titre}
        </p>
      )}
      {!article.sujet && traduits.attente && <p className="mt-2 font-mono text-[0.68rem] text-encre-3">TRADUCTION…</p>}
      <div className="-ml-2 mt-3 flex flex-wrap gap-0.5">
        {bouton('o', 'Voir l’original', ExternalLink, () => window.open(article.url, '_blank', 'noopener,noreferrer'))}
        {article.payant && lienArchive(article.url) && bouton('l', 'Lire archivé', Archive, () => window.open(lienArchive(article.url), '_blank', 'noopener,noreferrer'))}
        {bouton('f', 'Favori', Bookmark, () => void basculerFavori(article), article.favori)}
        {bouton('n', 'Note', NotebookPen, () => actionFeuille('note'))}
        {bouton('a', 'Analyse', FilePlus2, () => actionFeuille('piece'))}
        {bouton('t', 'Traduire', Languages, basculerTraduction, traduits.actif)}
      </div>

      {article.sujet && (
        <section className="mt-6">{sujetId ? <SuiviSujet id={sujetId} courant={article.id} /> : <p className="font-mono text-xs text-encre-3">…</p>}</section>
      )}

      {notes.length > 0 && (
        <section className="mt-8">
          <h3 className="text-[0.8rem] font-semibold text-encre-3">Tes notes · {notes.length}</h3>
          <ul className="mt-2 space-y-2">
            {notes.map((n) => (
              <li key={n.id} className="border-l-2 border-accent pl-3 font-texte text-[0.95rem] leading-relaxed">
                {n.texte}
                <span className="ml-2 font-mono text-[0.68rem] text-encre-3">{depuis(n.creeLe)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      </div>
    </aside>
  );
}

function PanneauFiltresTerminal({ etat }: { etat: EtatGeneral | null }) {
  const f = useFiltres();
  const [ouverts, setOuverts] = useState({ regions: false, themes: false });
  const ligne = (cle: string, libelle: string, compte: number | undefined, actif: boolean, action: () => void, touche?: string) => (
    <button
      key={cle}
      onClick={action}
      aria-pressed={actif}
      className="flex w-full items-center gap-2 rounded-md px-2 py-[0.3rem] text-left text-[0.82rem] text-encre-2 hover:bg-surface-2 aria-pressed:bg-encre aria-pressed:text-fond"
    >
      {touche && <span className="w-3 font-mono text-[0.68rem] text-encre-3">{touche}</span>}
      <span className="min-w-0 flex-1 truncate">{libelle}</span>
      {compte !== undefined && <span className={`font-mono text-[0.72rem] tabular-nums ${compte === 0 ? 'opacity-40' : ''}`}>{compte}</span>}
    </button>
  );

  const titre = (t: string, aide?: string) => (
    <h2 className="mt-4 mb-1 flex items-baseline justify-between px-2 text-[0.74rem] font-semibold text-encre-3 first:mt-0">
      {t} {aide && <span className="font-normal normal-case">{aide}</span>}
    </h2>
  );

  // Régions et thèmes : repliés par défaut, et seulement ce qui a bougé en 24 h (ou ce qui est coché).
  const repliable = (cle: 'regions' | 'themes', t: string, valeurs: readonly string[], libelles: Record<string, string>, comptes: Record<string, number> | undefined) => {
    const actifs = f[cle];
    const visibles = valeurs.filter((v) => (comptes?.[v] ?? 0) > 0 || actifs.includes(v));
    const ouvert = ouverts[cle] || actifs.length > 0;
    return (
      <div className="mt-4">
        <button
          onClick={() => setOuverts((o) => ({ ...o, [cle]: !o[cle] }))}
          aria-expanded={ouvert}
          className="flex w-full items-center gap-1 px-2 text-[0.74rem] font-semibold text-encre-3 hover:text-encre"
        >
          <ChevronRight size={12} className={`transition-transform ${ouvert ? 'rotate-90' : ''}`} />
          {t}
          {actifs.length > 0 && <span className="ml-auto font-normal text-accent normal-case">{actifs.length} actif{actifs.length > 1 ? 's' : ''}</span>}
        </button>
        {ouvert && <div className="mt-1">{visibles.map((v) => ligne(v, libelles[v] ?? v, comptes?.[v], actifs.includes(v), () => f.basculer(cle, v)))}</div>}
      </div>
    );
  };

  return (
    <nav aria-label="Filtres du fil" className="overflow-y-auto border-r border-trait px-2 py-3">
      {titre('Dossiers', '24 h')}
      {etat?.dossiers.length ? (
        etat.dossiers.map((d, i) =>
          ligne(d.id, d.titre, d.nouveaux24h, f.dossier === d.id, () => f.modifier({ dossier: f.dossier === d.id ? null : d.id }), i < 9 ? String(i + 1) : undefined),
        )
      ) : (
        <p className="px-2 text-xs text-encre-3">Aucun dossier suivi.</p>
      )}
      <div className="mt-2">
        {ligne('favoris', 'Favoris', undefined, f.favoris, () => f.modifier({ favoris: !f.favoris, ecartes: false }))}
        <span title="Faits divers, sport, culture… écartés du fil par le tri géopolitique (24 h). Pour vérifier le tri.">
          {ligne('ecartes', 'Écartés', etat?.ecartes24h, f.ecartes, () => f.modifier({ ecartes: !f.ecartes, favoris: false }))}
        </span>
      </div>
      {repliable('regions', 'Régions', REGIONS, LIBELLES_REGIONS, etat?.regions24h)}
      {repliable('themes', 'Thèmes', THEMES, LIBELLES_THEMES, etat?.themes24h)}
    </nav>
  );
}
