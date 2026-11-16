/**
 * « Utile ? » sous une sortie de l'IA : un pouce, puis les motifs (et un mot si on veut).
 * Ces avis servent à régler les prompts sur des preuves (bilan dans Sources). Une version
 * refaite d'une fiche est une autre clé, donc un autre avis.
 */
import { LIBELLES_MOTIFS, MOTIFS_INUTILE, MOTIFS_UTILE, type MotifAvis, type TypeAvis } from '@veille/shared/constantes';
import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '@/services/api';
import type { Avis } from '@/services/types';
import { signalerErreur, useDroits } from '@/stores';

/** Clé d'avis : type, puis ce qui distingue la sortie et sa version (caractères sûrs seulement). */
export const cleAvis = (type: TypeAvis, ...parties: (string | number)[]) => `${type}:${parties.map((p) => String(p).replace(/[^\w:.-]/g, '-')).join(':')}`;

type ProprietesAvis = {
  type: TypeAvis;
  cle: string;
  detail?: string;
  modele?: string;
  contenu: string;
};

/** Les avis règlent les prompts de MOH : affichés pour lui seul. */
export function AvisIa(p: ProprietesAvis) {
  return useDroits().admin ? <AvisIaAdmin {...p} /> : null;
}

function AvisIaAdmin({ type, cle, detail = '', modele = '', contenu }: ProprietesAvis) {
  const [avis, setAvis] = useState<Avis | null | undefined>(undefined);
  const [commentaire, setCommentaire] = useState('');
  const [ouvert, setOuvert] = useState(false);

  useEffect(() => {
    let vivant = true;
    setAvis(undefined);
    api.avis([cle]).then(
      (r) => {
        if (!vivant) return;
        setAvis(r.avis[cle] ?? null);
        setCommentaire(r.avis[cle]?.commentaire ?? '');
      },
      () => vivant && setAvis(null),
    );
    return () => {
      vivant = false;
    };
  }, [cle]);

  async function envoyer(verdict: 1 | -1, motifs: string[], texte = commentaire) {
    const precedent = avis;
    setAvis({
      cle,
      type,
      detail,
      verdict,
      motifs,
      commentaire: texte,
      modele,
      majLe: '',
    });
    try {
      // Le contenu n'est copié qu'au premier avis (ou au changement de verdict) : inutile de le renvoyer à chaque motif.
      const avecContenu = !precedent || precedent.verdict !== verdict;
      const r = await api.donnerAvis({ cle, type, detail, verdict, motifs: motifs as MotifAvis[], commentaire: texte, modele, ...(avecContenu ? { contenu: contenu.slice(0, 40_000) } : {}) });
      setAvis(r.avis);
    } catch (e) {
      setAvis(precedent);
      signalerErreur(e);
    }
  }

  async function juger(verdict: 1 | -1) {
    if (avis?.verdict === verdict) {
      const precedent = avis;
      setAvis(null);
      setOuvert(false);
      try {
        await api.retirerAvis(cle);
      } catch (e) {
        setAvis(precedent);
        signalerErreur(e);
      }
      return;
    }
    setOuvert(true);
    await envoyer(verdict, []);
  }

  const motifs: readonly MotifAvis[] = avis?.verdict === 1 ? MOTIFS_UTILE : MOTIFS_INUTILE;
  const basculer = (m: MotifAvis) => avis && void envoyer(avis.verdict, avis.motifs.includes(m) ? avis.motifs.filter((x) => x !== m) : [...avis.motifs, m]);

  if (avis === undefined) return <div className="mt-2 h-7" aria-hidden />;
  return (
    <div className="mt-2 text-[0.72rem] text-encre-3">
      <div className="flex items-center gap-1" role="group" aria-label="Cette sortie de l’IA t’a-t-elle servi ?">
        <span className="mr-1">Utile ?</span>
        <button
          className={`grid h-7 w-7 place-items-center rounded-md transition-colors hover:bg-surface-2 hover:text-encre ${avis?.verdict === 1 ? 'bg-accent-doux text-accent' : ''}`}
          aria-pressed={avis?.verdict === 1}
          aria-label="Utile"
          title="Utile"
          onClick={() => void juger(1)}
        >
          <ThumbsUp size={14} />
        </button>
        <button
          className={`grid h-7 w-7 place-items-center rounded-md transition-colors hover:bg-surface-2 hover:text-encre ${avis?.verdict === -1 ? 'bg-accent-doux text-accent' : ''}`}
          aria-pressed={avis?.verdict === -1}
          aria-label="Inutile"
          title="Inutile"
          onClick={() => void juger(-1)}
        >
          <ThumbsDown size={14} />
        </button>
        {avis && !ouvert && (
          <button className="ml-1 truncate hover:text-encre" onClick={() => setOuvert(true)}>
            {avis.motifs.length ? avis.motifs.map((m) => LIBELLES_MOTIFS[m as MotifAvis] ?? m).join(', ') : 'Préciser'}
            {avis.commentaire ? ' · …' : ''}
          </button>
        )}
      </div>
      {avis && ouvert && (
        <div className="mt-1.5 space-y-1.5">
          <div className="flex flex-wrap gap-1.5">
            {motifs.map((m) => (
              <button
                key={m}
                className={`rounded-full border px-2.5 py-1 transition-colors ${avis.motifs.includes(m) ? 'border-accent bg-accent-doux text-accent' : 'border-trait hover:border-encre-3/50 hover:text-encre'}`}
                aria-pressed={avis.motifs.includes(m)}
                onClick={() => basculer(m)}
              >
                {LIBELLES_MOTIFS[m]}
              </button>
            ))}
          </div>
          <input
            className="champ h-9 text-[0.8rem]"
            placeholder={avis.verdict === 1 ? 'Ce qui a servi (facultatif)' : 'Ce qui manquait, ce qui était faux (facultatif)'}
            value={commentaire}
            maxLength={1000}
            onChange={(e) => setCommentaire(e.target.value)}
            onBlur={() => commentaire.trim() !== avis.commentaire && void envoyer(avis.verdict, avis.motifs, commentaire)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                (e.target as HTMLInputElement).blur();
                setOuvert(false);
              }
            }}
          />
        </div>
      )}
    </div>
  );
}
