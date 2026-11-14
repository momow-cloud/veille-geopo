/**
 * Un sujet : le même événement suivi à travers plusieurs articles.
 * Chaque article ne montre que ce qu'il apporte de neuf ; les reprises sont repliées.
 */
import { ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { depuis } from '@/lib/dates';
import { api } from '@/services/api';
import type { Article, DetailSujet } from '@/services/types';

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

  return (
    <div>
      <ol className="relative space-y-4 border-l border-trait pl-4">
        {utiles.map((a) => (
          <li key={a.id} className="relative">
            <span
              aria-hidden
              className={`absolute top-[0.45rem] -left-[1.32rem] h-2 w-2 rounded-full ${a.apport ? 'bg-accent' : 'bg-trait'} ${a.id === courant ? 'ring-2 ring-accent/30' : ''}`}
            />
            <div className="font-mono text-[0.68rem] tracking-wide text-encre-3 uppercase">
              <span className="font-semibold text-encre-2">{a.sourceNom}</span> · {depuis(a.publieLe)}
              {a.id === fondateur?.id && ' · premier article'}
            </div>
            <a href={a.url} target="_blank" rel="noopener noreferrer" className="mt-0.5 block text-[0.9rem] leading-snug text-encre hover:underline">
              {a.titre}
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
                <li key={a.id} className="text-[0.84rem] leading-snug">
                  <a href={a.url} target="_blank" rel="noopener noreferrer" className="text-encre-2 hover:underline">
                    <span className="font-mono text-[0.66rem] text-encre-3 uppercase">{a.sourceNom} · </span>
                    {a.titre}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
