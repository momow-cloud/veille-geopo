/** Composants génériques de l'interface. */
import { X } from 'lucide-react';
import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'wouter';
import { rendreMarkdown } from '@/lib/markdown';
import { useMessages } from '@/stores';

/**
 * `onglets` : rangée sous le titre ; l'en-tête reste alors collé en haut aussi sur grand écran
 * (sous la barre d'état), pour changer d'onglet sans remonter.
 */
export function EnTete({ titre, sousTitre, retour, actions, onglets }: { titre: string; sousTitre?: ReactNode; retour?: string; actions?: ReactNode; onglets?: ReactNode }) {
  const grandEcran = onglets
    ? 'lg:top-8 lg:mx-0 lg:px-0 lg:pt-6 lg:pb-0'
    : 'lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:px-0 lg:pt-8 lg:backdrop-blur-none';
  return (
    <header className={`sticky top-0 z-20 -mx-4 mb-3 border-b border-trait/70 bg-fond/90 px-4 pt-[max(env(safe-area-inset-top),0.75rem)] backdrop-blur-md ${onglets ? 'pb-0' : 'pb-3'} ${grandEcran}`}>
      <div className="flex items-center gap-2">
        {retour && (
          <Link href={retour} className="bouton-icone -ml-3 shrink-0" aria-label="Retour">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m15 18-6-6 6-6" />
            </svg>
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="line-clamp-2 font-texte text-[1.55rem] leading-tight font-semibold tracking-[-0.01em] lg:text-[1.9rem]">{titre}</h1>
          {sousTitre && <div className="mt-0.5 text-sm text-encre-3">{sousTitre}</div>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>
      {onglets && <div className="mt-2.5">{onglets}</div>}
    </header>
  );
}

export function Markdown({ source, className = '', sourcesEnFin = false }: { source: string; className?: string; sourcesEnFin?: boolean }) {
  // « +N » d'une suite de citations (compacterCitations) : ouvre les sources cachées, à la place du bouton.
  const ouvrirCitations = (e: MouseEvent<HTMLDivElement>) => {
    const bouton = (e.target as HTMLElement).closest<HTMLButtonElement>('button.cites-plus');
    const suite = bouton?.nextElementSibling as HTMLElement | null;
    if (!bouton || !suite) return;
    suite.hidden = false;
    bouton.remove();
  };
  return (
    <div
      className={`prose-veille ${className}`}
      onClick={ouvrirCitations}
      dangerouslySetInnerHTML={{ __html: rendreMarkdown(source, { sourcesEnFin }) }}
    />
  );
}

export function EtatVide({ icone, titre, children }: { icone?: ReactNode; titre: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center px-6 py-16 text-center">
      {icone && <div className="mb-4 text-encre-3">{icone}</div>}
      <p className="font-texte text-lg font-semibold">{titre}</p>
      {children && <div className="mt-2 text-[0.94rem] leading-relaxed text-encre-2">{children}</div>}
    </div>
  );
}

export function Squelettes({ nombre = 5 }: { nombre?: number }) {
  return (
    <div aria-busy="true" aria-label="Chargement" className="space-y-3">
      {Array.from({ length: nombre }, (_, i) => (
        <div key={i} className="animate-pulse rounded-2xl border border-trait/60 bg-surface p-4">
          <div className="mb-3 h-3 w-24 rounded bg-surface-2" />
          <div className="mb-2 h-4 w-11/12 rounded bg-surface-2" />
          <div className="h-4 w-2/3 rounded bg-surface-2" />
        </div>
      ))}
    </div>
  );
}

export function Erreur({ message, reessayer }: { message: string; reessayer?: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border border-panne/30 bg-surface p-4 text-sm">
      <p className="font-semibold text-panne">Impossible de charger.</p>
      <p className="mt-1 text-encre-2">{message}</p>
      {reessayer && (
        <button className="bouton bouton-discret mt-3" onClick={reessayer}>
          Réessayer
        </button>
      )}
    </div>
  );
}

/**
 * Feuille modale : glisse depuis le bas sur téléphone (utilisable au pouce),
 * fenêtre centrée sur grand écran.
 */
export function Feuille({ ouverte, fermer, titre, children, pied }: { ouverte: boolean; fermer: () => void; titre: string; children: ReactNode; pied?: ReactNode }) {
  const id = useId();
  const panneau = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ouverte) return;
    const precedent = document.activeElement as HTMLElement | null;
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && fermer();
    document.addEventListener('keydown', touche);
    document.body.style.overflow = 'hidden';
    const premier = panneau.current?.querySelector<HTMLElement>('input, textarea, select, button:not([data-fermer])');
    (premier ?? panneau.current)?.focus();
    return () => {
      document.removeEventListener('keydown', touche);
      document.body.style.overflow = '';
      precedent?.focus();
    };
  }, [ouverte, fermer]);
  if (!ouverte) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center lg:items-center" role="presentation">
      <div className="absolute inset-0 animate-[apparaitre_0.15s_ease-out] bg-black/40" onClick={fermer} />
      <div
        ref={panneau}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        className="relative flex max-h-[88dvh] w-full animate-[monter_0.22s_cubic-bezier(0.2,0.8,0.2,1)] flex-col rounded-t-3xl bg-surface shadow-2xl outline-none lg:max-w-lg lg:animate-[apparaitre_0.15s_ease-out] lg:rounded-3xl"
      >
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-trait lg:hidden" aria-hidden />
        <div className="flex items-center justify-between px-5 pt-3 pb-2">
          <h2 id={id} className="font-texte text-lg font-semibold">
            {titre}
          </h2>
          <button className="bouton-icone -mr-2" onClick={fermer} aria-label="Fermer" data-fermer>
            <X size={20} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">{children}</div>
        {pied && <div className="border-t border-trait px-5 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">{pied}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Messages() {
  const { messages, retirer } = useMessages();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6" aria-live="polite">
      {messages.map((m) => (
        <button
          key={m.id}
          onClick={() => retirer(m.id)}
          className={`pointer-events-auto max-w-md animate-[apparaitre_0.15s_ease-out] rounded-xl px-4 py-2.5 text-sm font-medium shadow-lg ${
            m.type === 'erreur' ? 'bg-panne text-white' : 'bg-encre text-fond'
          }`}
        >
          {m.texte}
        </button>
      ))}
    </div>
  );
}

export function Pastille({ etat }: { etat: 'ok' | 'vide' | 'limite' | 'panne' | 'inconnu' }) {
  const couleur = { ok: 'bg-ok', vide: 'bg-attention', limite: 'bg-attention', panne: 'bg-panne', inconnu: 'bg-encre-3' }[etat];
  return <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${couleur}`} aria-hidden />;
}

export function IndicateurEnregistrement({ etat }: { etat: 'propre' | 'modifie' | 'enregistrement' | 'erreur' }) {
  const texte = { propre: 'Enregistré', modifie: 'Modifié…', enregistrement: 'Enregistrement…', erreur: 'Non enregistré' }[etat];
  return <span className={`text-xs ${etat === 'erreur' ? 'text-panne' : 'text-encre-3'}`}>{texte}</span>;
}
