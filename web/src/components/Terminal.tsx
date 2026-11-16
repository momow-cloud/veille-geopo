/** Barre d'état du mode terminal (grand écran). */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'wouter';
import { depuis } from '@/lib/dates';
import { api, type EtatGeneral } from '@/services/api';
import { Pastille } from './ui';

/** Barre d'état en haut de l'écran (grand écran) : santé, fraîcheur, volume. Actualisée toutes les 5 min. */
export function BarreEtat() {
  const [etat, setEtat] = useState<EtatGeneral | null>(null);
  const [, forcer] = useState(0);

  useEffect(() => {
    const charger = () => api.etat().then(setEtat, () => {});
    void charger();
    const t = setInterval(charger, 5 * 60_000);
    const horloge = setInterval(() => forcer((n) => n + 1), 30_000);
    return () => {
      clearInterval(t);
      clearInterval(horloge);
    };
  }, []);

  const heure = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date());
  const ancienne = etat?.derniereCollecte ? Date.now() - new Date(etat.derniereCollecte).getTime() > 4 * 3_600_000 : false;

  return createPortal(
    <div className="fixed inset-x-0 top-0 z-40 hidden h-8 items-center gap-5 border-b border-trait bg-surface-2/95 px-4 text-[0.76rem] text-encre-2 backdrop-blur lg:flex">
      <span className="font-semibold text-encre tabular-nums">{heure}</span>
      {etat && (
        <>
          <Link href="/sources" className="flex items-center gap-1.5 hover:text-encre">
            <Pastille etat={etat.sources.panne > 0 ? 'panne' : etat.sources.limite > 0 || etat.sources.vide > 0 ? 'vide' : 'ok'} />
            {etat.sources.ok} sources ok{etat.sources.vide > 0 && ` · ${etat.sources.vide} silencieuse${etat.sources.vide > 1 ? 's' : ''}`}
            {etat.sources.limite > 0 && ` · ${etat.sources.limite} limitée${etat.sources.limite > 1 ? 's' : ''}`}
            {etat.sources.panne > 0 && ` · ${etat.sources.panne} en panne`}
          </Link>
          <span className={ancienne ? 'text-attention' : ''}>Collecte {depuis(etat.derniereCollecte)}</span>
          <span className="tabular-nums">{etat.articles24h} articles en 24 h</span>
          <Link href="/briefing" className={etat.briefingDuJour ? 'text-ok hover:underline' : 'text-encre-3 hover:underline'}>
            Briefing {etat.briefingDuJour ? 'prêt' : 'en attente'}
          </Link>
        </>
      )}
    </div>,
    document.body,
  );
}
