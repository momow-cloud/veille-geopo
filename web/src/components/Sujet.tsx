/**
 * Un sujet : le même événement suivi à travers plusieurs articles.
 * Chaque article ne montre que ce qu'il apporte de neuf ; les reprises sont repliées.
 */
import { lienArchive } from '@veille/shared/constantes';
import { ArrowLeft, ChevronRight, ExternalLink, History, Link2, RotateCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'wouter';
import { depuis } from '@/lib/dates';
import { useTraduits } from '@/lib/traduction';
import { api } from '@/services/api';
import type { Article, DetailSujet, Precedents, SujetLie } from '@/services/types';
import { signalerErreur } from '@/stores';
import { AvisIa, cleAvis } from './AvisIa';
import { Markdown } from './ui';

/** Touche `h` du terminal : demande « Ça rappelle… » pour le sujet affiché à droite. */
export const EVENEMENT_PRECEDENTS = 'veille:precedents';

/** Titre à afficher pour une ligne du fil : celui du sujet s'il existe. */
export const titreLigne = (a: Article) => a.sujet?.titre ?? a.titre;

export function useSujet(id: string | null | undefined): DetailSujet | null | 'chargement' {
  const [detail, setDetail] = useState<DetailSujet | null | 'chargement'>(null);
  useEffect(() => {
    if (!id) {
      setDetail(null);
      return;
    }
    let actif = true;
    setDetail('chargement');
    api.sujet(id).then(
      (d) => actif && setDetail(d),
      () => actif && setDetail(null),
    );
    return () => {
      actif = false;
    };
  }, [id]);
  return detail;
}

export function ChronologieSujet({ detail, courant }: { detail: DetailSujet; courant?: string }) {
  const [reprisesOuvertes, setReprisesOuvertes] = useState(false);
  const fondateur = detail.articles.at(-1);
  const utiles = detail.articles.filter((a) => !a.redondant);
  const reprises = detail.articles.filter((a) => a.redondant);
  const traduits = useTraduits(detail.articles.map((a) => a.id));
  const titre = (a: Article) => traduits.de(a.id)?.titre ?? a.titre;

  return (
    <div>
      <ol className="relative space-y-4 border-l border-trait pl-4">
        {utiles.map((a) => (
          <li key={a.id} className="group relative">
            <span
              aria-hidden
              className={`absolute top-[0.45rem] -left-[1.32rem] h-2 w-2 rounded-full ${a.apport ? 'bg-accent' : 'bg-trait'} ${a.id === courant ? 'ring-2 ring-accent/30' : ''}`}
            />
            <div className="flex items-baseline gap-2 font-mono text-[0.68rem] tracking-wide text-encre-3 uppercase">
              <span className="min-w-0 flex-1">
                <span className="font-semibold text-encre-2">{a.sourceNom}</span> · {depuis(a.publieLe)}
                {a.id === fondateur?.id && ' · premier article'}
              </span>
              <LienOriginal url={a.url} payant={a.payant} />
            </div>
            <a href={a.url} target="_blank" rel="noopener noreferrer" className="mt-0.5 block text-[0.9rem] leading-snug text-encre hover:underline" title={traduits.de(a.id) ? a.titre : undefined}>
              {titre(a)}
            </a>
            {a.apport ? (
              <p className="mt-1 text-[0.86rem] leading-relaxed text-encre-2">
                <span className="font-mono text-[0.66rem] font-semibold tracking-wider text-accent uppercase">Neuf </span>
                {a.apport}
              </p>
            ) : (
              a.id !== fondateur?.id && <p className="mt-1 text-xs text-encre-3">Pas encore comparé aux précédents.</p>
            )}
          </li>
        ))}
      </ol>
      {reprises.length > 0 && (
        <div className="mt-4">
          <button
            onClick={() => setReprisesOuvertes((o) => !o)}
            aria-expanded={reprisesOuvertes}
            className="flex w-full min-w-0 items-baseline gap-1 text-left text-[0.8rem] text-encre-3 hover:text-encre"
          >
            <ChevronRight size={14} className={`shrink-0 self-center transition-transform ${reprisesOuvertes ? 'rotate-90' : ''}`} />
            <span className="shrink-0">
              {reprises.length} reprise{reprises.length > 1 ? 's' : ''} sans rien de neuf
            </span>
            {!reprisesOuvertes && <span className="min-w-0 truncate"> · {[...new Set(reprises.map((a) => a.sourceNom))].join(', ')}</span>}
          </button>
          {reprisesOuvertes && (
            <ul className="mt-2 space-y-1.5 pl-5">
              {reprises.map((a) => (
                <li key={a.id} className="group flex items-baseline gap-2 text-[0.84rem] leading-snug">
                  <a href={a.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 text-encre-2 hover:underline">
                    <span className="font-mono text-[0.66rem] text-encre-3 uppercase">{a.sourceNom} · </span>
                    {titre(a)}
                  </a>
                  <LienOriginal url={a.url} payant={a.payant} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * « Voir l'original » : apparaît au survol de l'article (toujours visible sur écran tactile).
 */
function LienOriginal({ url, payant }: { url: string; payant: boolean }) {
  const classe =
    'flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[0.64rem] font-semibold tracking-wider text-accent uppercase normal-nums hover:bg-accent-doux';
  const archive = payant ? lienArchive(url) : undefined;
  return (
    <span className="flex shrink-0 items-center">
      {/* Payant : la version archivée reste visible, c'est elle qu'on lit. */}
      {archive && (
        <a href={archive} target="_blank" rel="noopener noreferrer" className={classe} title="Lire la version archivée (archive.ph)">
          Archivé <ExternalLink size={11} aria-hidden />
        </a>
      )}
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className={`${classe} focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100`}
      >
        Voir l’original <ExternalLink size={11} aria-hidden />
      </a>
    </span>
  );
}

/**
 * Le suivi complet d'un sujet : chronologie, puis les sujets liés, qu'on ouvre sur place
 * (avec retour). Sert au panneau de droite du terminal et à la feuille du téléphone.
 */
export function SuiviSujet({ id, courant }: { id: string; courant?: string }) {
  const [pile, setPile] = useState<{ id: string; titre: string }[]>([]);
  useEffect(() => setPile([]), [id]);
  const affiche = pile.at(-1);
  const detail = useSujet(affiche?.id ?? id);

  return (
    <div>
      {affiche && (
        <div className="mb-4 border-b border-trait pb-3">
          <button
            onClick={() => setPile((p) => p.slice(0, -1))}
            className="flex items-center gap-1 font-mono text-[0.68rem] tracking-wide text-encre-3 uppercase hover:text-encre"
          >
            <ArrowLeft size={12} /> Retour
          </button>
          <h3 className="mt-1.5 font-texte text-[1.1rem] leading-snug font-semibold">{affiche.titre}</h3>
          {detail && detail !== 'chargement' && (
            <p className="mt-0.5 font-mono text-[0.68rem] tracking-wide text-encre-3 uppercase">
              {detail.sujet.nbSources} sources · {detail.sujet.nbArticles} articles · depuis {depuis(detail.sujet.debut)}
            </p>
          )}
        </div>
      )}
      {detail === 'chargement' || detail === null ? (
        <p className="font-mono text-xs text-encre-3">…</p>
      ) : (
        <>
          <ChronologieSujet detail={detail} {...(affiche ? {} : { courant })} />
          <SujetsLies lies={detail.lies} ouvrir={(l) => setPile((p) => [...p, { id: l.id, titre: l.titre }])} />
          <GrandsDossiersDuSujet fronts={detail.fronts} />
          <CaRappelle id={affiche?.id ?? id} />
        </>
      )}
    </div>
  );
}

function SujetsLies({ lies, ouvrir }: { lies: SujetLie[]; ouvrir: (l: SujetLie) => void }) {
  if (!lies?.length) return null;
  return (
    <section className="mt-6">
      <h3 className="flex items-center gap-1.5 font-mono text-[0.68rem] font-semibold tracking-wider text-encre-3 uppercase">
        <Link2 size={12} aria-hidden /> Sujets liés
      </h3>
      <ul className="mt-2 divide-y divide-trait/60 border-y border-trait/60">
        {lies.map((l) => (
          <li key={l.id}>
            <button onClick={() => ouvrir(l)} className="flex w-full items-baseline gap-2 py-2 text-left hover:bg-surface-2/60">
              <span className="min-w-0 flex-1 text-[0.88rem] leading-snug text-encre">{l.titre}</span>
              <span className="shrink-0 font-mono text-[0.66rem] text-encre-3 uppercase tabular-nums">
                {l.nbArticles} art · {depuis(l.fin)}
              </span>
              <ChevronRight size={14} className="shrink-0 self-center text-encre-3" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Les grands dossiers dont relève le sujet : un appui ouvre leur chronologie. */
function GrandsDossiersDuSujet({ fronts }: { fronts: DetailSujet['fronts'] }) {
  if (!fronts?.length) return null;
  return (
    <section className="mt-6">
      <h3 className="flex items-center gap-1.5 font-mono text-[0.68rem] font-semibold tracking-wider text-encre-3 uppercase">
        <History size={12} aria-hidden /> Dans la chronologie de
      </h3>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {fronts.map((f) => (
          <li key={f.id}>
            <Link href={`/grands-dossiers/${f.id}`} className="puce hover:text-encre">
              {f.libelle} <ChevronRight size={13} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * « Ça rappelle… » : précédents historiques et place dans la chronologie, à la demande
 * (un appel Gemini, gardé en cache ; « Refaire » en relance un).
 */
function CaRappelle({ id }: { id: string }) {
  const [precedents, setPrecedents] = useState<Precedents | null | 'chargement'>('chargement');
  const [generation, setGeneration] = useState(false);
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    let actif = true;
    setPrecedents('chargement');
    api.precedents(id).then(
      (r) => actif && setPrecedents(r.precedents),
      () => actif && setPrecedents(null),
    );
    return () => {
      actif = false;
    };
  }, [id]);

  const generer = useCallback(async () => {
    setGeneration(true);
    section.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    try {
      setPrecedents((await api.genererPrecedents(id)).precedents);
    } catch (e) {
      signalerErreur(e);
    } finally {
      setGeneration(false);
    }
  }, [id]);

  useEffect(() => {
    const surTouche = () => {
      if (generation) return;
      if (precedents && precedents !== 'chargement') section.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      else void generer();
    };
    window.addEventListener(EVENEMENT_PRECEDENTS, surTouche);
    return () => window.removeEventListener(EVENEMENT_PRECEDENTS, surTouche);
  }, [precedents, generation, generer]);

  const pret = precedents && precedents !== 'chargement';
  return (
    <section ref={section} className="mt-6 scroll-mt-4">
      <h3 className="flex items-center gap-1.5 font-mono text-[0.68rem] font-semibold tracking-wider text-encre-3 uppercase">
        <History size={12} aria-hidden /> Ça rappelle…
      </h3>
      {generation ? (
        <p className="mt-2 animate-pulse text-[0.86rem] text-encre-3">Gemini cherche des précédents (jusqu’à une minute)…</p>
      ) : pret ? (
        <>
          <Markdown source={precedents.contenu} className="mt-2 text-[0.9rem]" />
          <p className="mt-3 flex flex-wrap items-center gap-x-2 text-[0.72rem] text-encre-3">
            <span>De mémoire, sans accès au web : à vérifier · {precedents.modele} · {depuis(precedents.creeLe)}</span>
            <button className="flex items-center gap-1 hover:text-encre" onClick={generer}>
              <RotateCw size={11} /> Refaire
            </button>
          </p>
          <AvisIa type="precedents" cle={cleAvis('precedents', id, precedents.creeLe)} detail={id} modele={precedents.modele} contenu={precedents.contenu} />
        </>
      ) : (
        precedents !== 'chargement' && (
          <button onClick={generer} className="mt-2 flex w-full items-center gap-2 rounded-lg border border-dashed border-trait px-3 py-2.5 text-left text-[0.86rem] text-encre-2 hover:border-encre-3/50 hover:text-encre">
            <span className="min-w-0 flex-1">Précédents historiques, où l’analogie casse, place dans la chronologie</span>
            <kbd className="touche hidden lg:inline-block">h</kbd>
          </button>
        )
      )}
    </section>
  );
}
