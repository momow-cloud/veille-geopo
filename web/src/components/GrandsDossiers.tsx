/** Liste des grands dossiers, classés par activité sur 7 jours (accueil et page « Grands dossiers »). */
import { FRONTS } from '@veille/shared/catalogue';
import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { api } from '@/services/api';

export function ListeGrandsDossiers() {
  const [, aller] = useLocation();
  const [comptes, setComptes] = useState<Record<string, number> | null>(null);
  const [jalons, setJalons] = useState<Record<string, number>>({});

  useEffect(() => {
    api.comptesCatalogue(FRONTS.map((c) => ({ id: c.id, mots: c.mots }))).then((r) => setComptes(r.comptes), () => setComptes({}));
    api.comptesJalons().then((r) => setJalons(r.comptes), () => {});
  }, []);

  // Les plus actifs cette semaine d'abord ; ordre du catalogue tant que les comptes manquent.
  const fronts = [...FRONTS].sort((a, b) => (comptes?.[b.id] ?? 0) - (comptes?.[a.id] ?? 0));

  return (
    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
      {fronts.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => aller(`/grands-dossiers/${c.id}`)}
          className="flex min-h-16 items-center justify-between gap-3 rounded-xl border border-trait/70 bg-surface px-4 py-3 text-left transition-colors hover:border-encre-3/40 hover:bg-surface-2/40 focus-visible:outline-2 focus-visible:outline-accent"
        >
          <span className="min-w-0">
            <span className="block text-[0.92rem] leading-snug font-medium text-encre">{c.libelle}</span>
            <span className="mt-0.5 block text-[0.78rem] text-encre-3">
              depuis {c.depuis}
              {jalons[c.id] ? ` · ${jalons[c.id]} jalon${(jalons[c.id] ?? 0) > 1 ? 's' : ''}` : ''}
            </span>
          </span>
          {comptes && (
            <span className={`shrink-0 text-right text-[0.8rem] tabular-nums ${comptes[c.id] ? 'text-encre-2' : 'text-encre-3/60'}`} title="Articles des 7 derniers jours">
              {comptes[c.id] ?? 0}
              <span className="block text-[0.68rem] text-encre-3">7 j</span>
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
