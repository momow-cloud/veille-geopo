/** Compte connecté : déconnexion (partagée par la coquille et l'accueil). */
import { useCallback } from 'react';
import { api } from '@/services/api';
import { signalerErreur, useSession } from '@/stores';

export function useDeconnexion() {
  const definir = useSession((s) => s.definir);
  return useCallback(async () => {
    try {
      await api.deconnexion();
      // Les lectures en cache sont celles de ce compte : on les vide.
      navigator.serviceWorker?.controller?.postMessage('vider-donnees');
      definir(false);
    } catch (e) {
      signalerErreur(e);
    }
  }, [definir]);
}
