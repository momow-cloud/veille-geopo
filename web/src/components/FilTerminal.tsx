/**
 * Fil en mode terminal (grand écran) : trois colonnes, tout au clavier.
 *   gauche  : dossiers, régions, thèmes avec le volume des dernières 24 h
 *   centre  : liste dense des articles (j/k pour naviguer)
 *   droite  : l'article sélectionné, tes notes dessus, les articles proches
 */
import { LIBELLES_REGIONS, LIBELLES_THEMES, REGIONS, THEMES, type Region, type Theme } from '@veille/shared/constantes';
import { Bookmark, ExternalLink, FilePlus2, Lock, NotebookPen, RotateCw, Search, X } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useRaccourcis } from '@/lib/clavier';
import { cleDuJour, depuis, heureDe, libelleJour } from '@/lib/dates';
import { useDiffere, useVisible } from '@/lib/hooks';
import { useFil } from '@/lib/useFil';
import { api, type EtatGeneral } from '@/services/api';
import type { Article, Note } from '@/services/types';
import { signalerErreur, useFiltres, useInterface } from '@/stores';
import { FeuilleAjoutPiece, FeuilleNote } from './articles';
import { EVENEMENT_RECHERCHE } from './Terminal';

const MOTS_VIDES = new Set(
  'dans avec pour sans sous entre apres avant contre selon leurs leur cette ces mais plus moins comment pourquoi quand where which while their there about after before against under over into from with this that what will would could should have been being were'.split(
    ' ',
  ),
);

/** Deux mots les plus porteurs du titre, pour retrouver les articles proches. */
export function motsPorteurs(titre: string): string {
  return titre
    .replace(/[«»"“”‘’'(),.:;!?]/g, ' ')
    .split(/\s+/)
    .filter((m) => m.length >= 5 && !MOTS_VIDES.has(m.toLowerCase()))
    .sort((a, b) => Number(/^[A-ZÀ-Ý]/.test(b)) - Number(/^[A-ZÀ-Ý]/.test(a)) || b.length - a.length)
    .slice(0, 2)
    .join(' ');
}

export function FilTerminal() {
  const filtres = useFiltres();
  const q = useDiffere(filtres.q, 300);
  const fil = useFil({ q, regions: filtres.regions, themes: filtres.themes, sources: filtres.sources, favoris: filtres.favoris, ...(filtres.dossier ? { dossier: filtres.dossier } : {}) });
  const [selection, setSelection] = useState(0);
  const [feuille, setFeuille] = useState<'note' | 'piece' | null>(null);
  const [etat, setEtat] = useState<EtatGeneral | null>(null);
  const recherche = useRef<HTMLInputElement>(null);
  const liste = useRef<HTMLDivElement>(null);
  const panneauOuvert = useInterface((s) => s.panneau !== null) || feuille !== null;
  const article = fil.articles[selection];

  useEffect(() => {
    api.etat().then(setEtat, () => {});
  }, [fil.articles.length === 0]);

  useEffect(() => setSelection(0), [q, filtres.regions, filtres.themes, filtres.sources, filtres.favoris, filtres.dossier]);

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
  const actif = !panneauOuvert;

  useRaccourcis([
    { touches: 'j', actif, action: () => deplacer(1) },
    { touches: 'arrowdown', actif, action: () => deplacer(1) },
    { touches: 'k', actif, action: () => deplacer(-1) },
    { touches: 'arrowup', actif, action: () => deplacer(-1) },
    { touches: 'o', actif, action: ouvrir },
    { touches: 'enter', actif, action: ouvrir },
    { touches: 'f', actif, action: () => article && void basculerFavori(article) },
    { touches: 'n', actif, action: () => article && setFeuille('note') },
    { touches: 'a', actif, action: () => article && setFeuille('piece') },
    { touches: 'r', actif, action: fil.recharger },
    { touches: 'x', actif, action: filtres.reinitialiser },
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
    <div className="grid h-[calc(100dvh-2rem)] grid-cols-[13.5rem_minmax(0,1fr)_minmax(22rem,30vw)] overflow-hidden">
      <PanneauFiltresTerminal etat={etat} />

      <section className="flex min-w-0 flex-col border-r border-trait" aria-label="Fil d’articles">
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
          fil={fil}
          selection={selection}
          choisir={setSelection}
          refListe={liste}
        />
      </section>

      <Detail article={article} basculerFavori={basculerFavori} actionFeuille={setFeuille} />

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
      <button onClick={f.reinitialiser} className="shrink-0 font-mono text-[0.7rem] text-encre-3 hover:text-encre" title="Effacer les filtres (x)">
        EFFACER
      </button>
    </div>
  );
}

function ListeDense({
  fil,
  selection,
  choisir,
  refListe,
}: {
  fil: ReturnType<typeof useFil>;
  selection: number;
  choisir: (i: number) => void;
  refListe: React.RefObject<HTMLDivElement | null>;
}) {
  const sentinelle = useVisible(fil.chargerSuite, Boolean(fil.suivant) && !fil.chargement);
  let jourPrecedent = '';

  if (fil.erreur && fil.articles.length === 0) return <p className="p-6 text-sm text-panne">{fil.erreur}</p>;
  if (fil.chargement && fil.articles.length === 0) return <p className="p-6 font-mono text-xs text-encre-3">CHARGEMENT…</p>;
  if (fil.articles.length === 0) return <p className="p-6 text-sm text-encre-3">Aucun article ne correspond. Élargis les filtres (x pour tout effacer).</p>;

  return (
    <div ref={refListe} role="listbox" aria-label="Articles" className="min-h-0 flex-1 overflow-y-auto">
      {fil.articles.map((a, i) => {
        const jour = cleDuJour(a.publieLe);
        const separateur = jour !== jourPrecedent;
        jourPrecedent = jour;
        return (
          <Fragment key={a.id}>
            {separateur && (
              <div className="sticky top-0 z-10 border-b border-trait bg-surface-2/95 px-3 py-1 font-mono text-[0.68rem] font-semibold tracking-wider text-encre-3 uppercase backdrop-blur">
                {libelleJour(a.publieLe)}
              </div>
            )}
            <div
              role="option"
              data-index={i}
              aria-selected={i === selection}
              onClick={() => choisir(i)}
              onDoubleClick={() => window.open(a.url, '_blank', 'noopener,noreferrer')}
              className="grid cursor-default grid-cols-[2.8rem_7.5rem_minmax(0,1fr)_auto] items-baseline gap-3 border-b border-l-2 border-b-trait/60 border-l-transparent px-3 py-[0.42rem] text-[0.86rem] hover:bg-surface-2/60 aria-selected:border-l-accent aria-selected:bg-accent-doux"
            >
              <time className="font-mono text-[0.75rem] text-encre-3 tabular-nums">{heureDe(a.publieLe)}</time>
              <span className="truncate font-mono text-[0.72rem] font-semibold text-encre-2 uppercase">{a.sourceNom}</span>
              <span className="truncate text-encre">{a.titre}</span>
              <span className="flex items-center gap-1.5 text-encre-3">
                {a.payant && <Lock size={11} aria-label="payant" />}
                {a.favori && <Bookmark size={12} className="text-accent" fill="currentColor" aria-label="favori" />}
              </span>
            </div>
          </Fragment>
        );
      })}
      <div ref={sentinelle} className="h-px" />
      {fil.chargement && <p className="p-3 font-mono text-xs text-encre-3">CHARGEMENT…</p>}
    </div>
  );
}

function Detail({
  article,
  basculerFavori,
  actionFeuille,
}: {
  article: Article | undefined;
  basculerFavori: (a: Article) => Promise<void>;
  actionFeuille: (f: 'note' | 'piece') => void;
}) {
  const id = useDiffere(article?.id, 180);
  const [notes, setNotes] = useState<Note[]>([]);
  const [proches, setProches] = useState<Article[] | null>(null);
  const titre = article?.titre;
  const mots = useMemo(() => (titre ? motsPorteurs(titre) : ''), [titre]);

  useEffect(() => {
    if (!id) return;
    let actif = true;
    setProches(null);
    api.notes({ article: id }).then((r) => actif && setNotes(r.notes), () => {});
    if (mots)
      api.articles({ q: mots }).then(
        (r) => actif && setProches(r.articles.filter((a) => a.id !== id && a.titre !== titre).slice(0, 6)),
        () => actif && setProches([]),
      );
    else setProches([]);
    return () => {
      actif = false;
    };
  }, [id, mots, titre]);

  if (!article) return <aside className="p-8 text-sm text-encre-3">Sélectionne un article (j / k).</aside>;

  const date = new Date(article.publieLe).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
  const bouton = (touche: string, libelle: string, Icone: typeof Bookmark, action: () => void, actifEtat = false) => (
    <button onClick={action} className={`flex h-9 items-center gap-2 rounded-lg border border-trait px-2.5 text-[0.82rem] font-medium hover:bg-surface-2 ${actifEtat ? 'text-accent' : 'text-encre-2'}`}>
      <Icone size={15} fill={actifEtat ? 'currentColor' : 'none'} /> {libelle} <kbd className="touche">{touche}</kbd>
    </button>
  );

  return (
    <aside className="min-w-0 overflow-y-auto bg-surface px-7 py-6" aria-label="Article sélectionné">
      <div className="font-mono text-[0.72rem] tracking-wide text-encre-3 uppercase">
        <span className="font-semibold text-encre-2">{article.sourceNom}</span> · {date}
        {article.payant && ' · abonné'}
      </div>
      <h2 className="mt-3 font-texte text-[1.45rem] leading-snug font-semibold tracking-[-0.01em]">{article.titre}</h2>
      {article.resume ? (
        <p className="mt-3 font-texte text-[1.02rem] leading-relaxed text-encre-2">{article.resume}</p>
      ) : (
        <p className="mt-3 text-sm text-encre-3">Pas de chapô dans le flux.</p>
      )}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {article.regions.map((r) => (
          <span key={r} className="rounded-md bg-surface-2 px-2 py-0.5 text-xs text-encre-2">
            {LIBELLES_REGIONS[r as Region] ?? r}
          </span>
        ))}
        {article.themes.map((t) => (
          <span key={t} className="rounded-md border border-trait px-2 py-0.5 text-xs text-encre-3">
            {LIBELLES_THEMES[t as Theme] ?? t}
          </span>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        {bouton('o', 'Ouvrir', ExternalLink, () => window.open(article.url, '_blank', 'noopener,noreferrer'))}
        {bouton('f', article.favori ? 'Favori' : 'Favori', Bookmark, () => void basculerFavori(article), article.favori)}
        {bouton('n', 'Note', NotebookPen, () => actionFeuille('note'))}
        {bouton('a', 'Analyse', FilePlus2, () => actionFeuille('piece'))}
      </div>

      <section className="mt-8">
        <h3 className="font-mono text-[0.7rem] font-semibold tracking-wider text-encre-3 uppercase">Tes notes · {notes.length}</h3>
        {notes.length === 0 ? (
          <p className="mt-2 text-sm text-encre-3">Aucune. « n » pour en ajouter une.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {notes.map((n) => (
              <li key={n.id} className="border-l-2 border-accent pl-3 font-texte text-[0.95rem] leading-relaxed">
                {n.texte}
                <span className="ml-2 font-mono text-[0.68rem] text-encre-3">{depuis(n.creeLe)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h3 className="font-mono text-[0.7rem] font-semibold tracking-wider text-encre-3 uppercase">
          Même sujet{mots && <span className="font-normal normal-case"> · « {mots} »</span>}
        </h3>
        {proches === null ? (
          <p className="mt-2 font-mono text-xs text-encre-3">…</p>
        ) : proches.length === 0 ? (
          <p className="mt-2 text-sm text-encre-3">Rien de proche dans la base.</p>
        ) : (
          <ul className="mt-2 divide-y divide-trait/70">
            {proches.map((p) => (
              <li key={p.id} className="py-2">
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="group block">
                  <span className="font-mono text-[0.68rem] text-encre-3 uppercase">
                    {p.sourceNom} · {depuis(p.publieLe)}
                  </span>
                  <span className="block text-[0.9rem] leading-snug group-hover:underline">{p.titre}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-encre-3">Compare les cadrages : c’est souvent là que se trouvent les désaccords.</p>
      </section>
    </aside>
  );
}

function PanneauFiltresTerminal({ etat }: { etat: EtatGeneral | null }) {
  const f = useFiltres();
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
    <h2 className="mt-4 mb-1 flex items-baseline justify-between px-2 font-mono text-[0.66rem] font-semibold tracking-wider text-encre-3 uppercase first:mt-0">
      {t} {aide && <span className="font-normal normal-case">{aide}</span>}
    </h2>
  );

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
      {titre('Mes favoris')}
      {ligne('favoris', 'Favoris', undefined, f.favoris, () => f.modifier({ favoris: !f.favoris }))}
      {titre('Régions', '24 h')}
      {REGIONS.map((r) => ligne(r, LIBELLES_REGIONS[r], etat?.regions24h[r], f.regions.includes(r), () => f.basculer('regions', r)))}
      {titre('Thèmes', '24 h')}
      {THEMES.map((t) => ligne(t, LIBELLES_THEMES[t], etat?.themes24h[t], f.themes.includes(t), () => f.basculer('themes', t)))}
    </nav>
  );
}
