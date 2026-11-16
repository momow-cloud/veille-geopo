import { useState } from 'react';
import { api } from '@/services/api';
import { useSession } from '@/stores';

export function Connexion() {
  const [phrase, setPhrase] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const definir = useSession((s) => s.definir);

  async function seConnecter(e: React.FormEvent) {
    e.preventDefault();
    setEnvoi(true);
    setErreur(null);
    try {
      await api.connexion(phrase);
      // La phrase désigne le compte : on demande lequel (membre, visiteur…).
      const etat = await api.etatSession();
      definir(etat.connecte, etat.compte ?? null);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'Erreur');
      setEnvoi(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-6">
      <form onSubmit={seConnecter} className="w-full max-w-sm">
        <img src="/icone.svg" alt="" className="mb-6 h-14 w-14 rounded-2xl shadow-carte" />
        <h1 className="font-texte text-3xl font-semibold tracking-tight">Veille</h1>
        <p className="mt-1 mb-8 text-encre-2">Espace privé. Saisis la phrase de passe qu’on t’a donnée.</p>
        <label className="block">
          <span className="sr-only">Phrase de passe</span>
          <input
            className="champ text-lg"
            type="password"
            autoComplete="current-password"
            autoFocus
            placeholder="Phrase de passe"
            value={phrase}
            onChange={(e) => setPhrase(e.target.value)}
          />
        </label>
        {erreur && (
          <p role="alert" className="mt-3 text-sm text-panne">
            {erreur}
          </p>
        )}
        <button className="bouton bouton-plein mt-4 w-full" disabled={!phrase || envoi}>
          {envoi ? 'Connexion…' : 'Entrer'}
        </button>
      </form>
    </main>
  );
}
