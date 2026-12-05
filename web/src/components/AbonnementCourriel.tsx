/**
 * « Recevoir chaque matin par mail » : en bas de la page Briefing. Le compte visiteur est partagé :
 * il ne voit que le formulaire, jamais les adresses inscrites. Un compte personnel voit les siennes.
 */
import { Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useChargement } from '@/lib/hooks';
import { api } from '@/services/api';
import type { Abonnement } from '@/services/types';
import { signaler, signalerErreur } from '@/stores';

export function AbonnementCourriel() {
  const { donnees } = useChargement(() => api.abonnement(), []);
  const [etat, setEtat] = useState<Abonnement | null>(null);
  const [email, setEmail] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const a = etat ?? donnees ?? null;

  if (!a?.disponible) return null;

  const agir = async (action: () => Promise<{ message?: string } & Partial<Abonnement>>, message?: string) => {
    setEnvoi(true);
    try {
      const r = await action();
      if (r.adresses) setEtat({ ...a, ...r, adresses: r.adresses });
      signaler(r.message ?? message ?? 'C’est fait.');
      return true;
    } catch (e) {
      signalerErreur(e);
      return false;
    } finally {
      setEnvoi(false);
    }
  };

  const abonner = async (e: FormEvent) => {
    e.preventDefault();
    if (await agir(() => api.abonner(email.trim()))) setEmail('');
  };

  const formulaire = (
    <form onSubmit={abonner} className="space-y-3">
      <p className="text-sm text-encre-2">
        Recevoir ce briefing chaque matin, vers 6 h 30.
        {a.partage
          ? ' Ce compte est partagé : ton adresse n’est visible par aucun autre visiteur. Pour arrêter, lien en bas de chaque mail.'
          : ' Un clic suffit pour arrêter.'}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="email"
          className="champ min-w-0 flex-1"
          placeholder="ton@adresse.fr"
          autoComplete="email"
          required
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-label="Adresse mail"
        />
        <button className="bouton bouton-plein" disabled={envoi || !email.trim()}>
          M’abonner
        </button>
      </div>
      {a.partage && (
        <button
          type="button"
          className="text-sm text-encre-3 underline underline-offset-2 hover:text-encre disabled:opacity-40"
          disabled={envoi || !email.trim()}
          onClick={() => void agir(() => api.recevoirMaintenant(email.trim()))}
        >
          Déjà inscrit ? Recevoir celui d’aujourd’hui à cette adresse
        </button>
      )}
    </form>
  );

  return (
    <section className="mt-8 rounded-2xl border border-trait/70 bg-surface p-4">
      <h2 className="etiquette mb-2 flex items-center gap-2">
        <Mail size={14} aria-hidden /> Par mail
      </h2>
      {a.adresses.length > 0 ? (
        <ul className="space-y-3">
          {a.adresses.map((adr) => (
            <li key={adr.email} className="flex flex-col items-start gap-2 sm:flex-row sm:items-center">
              <p className="min-w-0 flex-1 text-sm text-encre-2">
                {adr.confirme ? 'Chaque matin à ' : 'En attente : ouvre le lien envoyé à '}
                <strong className="break-all text-encre">{adr.email}</strong>
                {adr.confirme ? '.' : ' (regarde aussi dans les indésirables).'}
              </p>
              <div className="flex flex-wrap gap-2">
                {adr.confirme && (
                  <button className="bouton bouton-discret" disabled={envoi} onClick={() => void agir(() => api.recevoirMaintenant(adr.email))}>
                    Recevoir celui d’aujourd’hui
                  </button>
                )}
                <button
                  className="bouton bouton-discret"
                  disabled={envoi}
                  onClick={() => void agir(() => api.desabonner(adr.email), adr.confirme ? 'Désinscription faite.' : 'Demande annulée.')}
                >
                  {adr.confirme ? 'Ne plus recevoir' : 'Annuler'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        formulaire
      )}
    </section>
  );
}
