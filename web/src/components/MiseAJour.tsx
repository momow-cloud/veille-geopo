/**
 * Avis « Nouvelle version » : une page restée ouverte (onglet du téléphone, app sur l'écran
 * d'accueil) ne se recharge jamais seule et garde l'ancien code après un déploiement.
 * Au retour sur la page (et toutes les 30 min), on relit `/` et on compare le script principal
 * (nom haché par Vite) à celui qui tourne. S'il diffère : un bouton pour recharger.
 * Pas de rechargement automatique : un texte en cours d'écriture serait perdu.
 */
import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';

const MOTIF = /\/assets\/index-[\w-]+\.js/;

function scriptCourant(): string | null {
  const s = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/index-"]');
  return s ? (new URL(s.src).pathname.match(MOTIF)?.[0] ?? null) : null;
}

async function scriptEnLigne(): Promise<string | null> {
  const r = await fetch('/', { cache: 'no-store' });
  if (!r.ok) return null;
  return (await r.text()).match(MOTIF)?.[0] ?? null;
}

export function MiseAJour() {
  const [nouvelle, setNouvelle] = useState(false);

  useEffect(() => {
    const courant = scriptCourant();
    if (!courant) return; // serveur de dev de Vite : rien à comparer
    const verifier = () => {
      if (document.visibilityState !== 'visible') return;
      scriptEnLigne().then((enLigne) => enLigne && enLigne !== courant && setNouvelle(true), () => {});
    };
    verifier();
    document.addEventListener('visibilitychange', verifier);
    const minuterie = setInterval(verifier, 30 * 60 * 1000);
    return () => {
      document.removeEventListener('visibilitychange', verifier);
      clearInterval(minuterie);
    };
  }, []);

  if (!nouvelle) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+4.75rem)] z-40 mx-auto flex max-w-md items-center gap-3 rounded-xl border border-trait bg-surface p-3 shadow-[var(--ombre)] lg:inset-x-auto lg:right-6 lg:bottom-6"
    >
      <p className="min-w-0 flex-1 text-sm text-encre">Une nouvelle version de l’app est en ligne.</p>
      <button type="button" className="bouton bouton-plein shrink-0 text-[0.88rem]" onClick={() => window.location.reload()}>
        <RefreshCw size={16} /> Mettre à jour
      </button>
    </div>
  );
}
