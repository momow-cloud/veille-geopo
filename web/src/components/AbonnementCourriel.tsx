/** « Recevoir chaque matin par mail » : en bas de la page Briefing, pour tous les comptes. */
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

  const agir = async (action: () => Promise<Abonnement>, message: string) => {
    setEnvoi(true);
    try {
      setEtat(await action());
      signaler(message);
    } catch (e) {
      signalerErreur(e);
    } finally {
      setEnvoi(false);
    }
  };

  const abonner = (e: FormEvent) => {
    e.preventDefault();
    void agir(() => api.abonner(email.trim()), 'Mail de confirmation envoyé.');
  };

  return (
    <section className="mt-8 rounded-2xl border border-trait/70 bg-surface p-4">
      <h2 className="etiquette mb-1 flex items-center gap-2">
        <Mail size={14} aria-hidden /> Par mail
      </h2>
      {a.email && a.confirme ? (
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
          <p className="min-w-0 flex-1 text-sm text-encre-2">
            Le briefing arrive chaque matin à <strong className="break-all text-encre">{a.email}</strong>.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              className="bouton bouton-discret"
              disabled={envoi}
              onClick={() =>
                void agir(async () => {
                  await api.recevoirMaintenant();
                  return a;
                }, 'Briefing envoyé : regarde ta boîte.')
              }
            >
              Recevoir celui d’aujourd’hui
            </button>
            <button className="bouton bouton-discret" disabled={envoi} onClick={() => void agir(api.desabonner, 'Désinscription faite.')}>
              Ne plus recevoir
            </button>
          </div>
        </div>
      ) : a.email ? (
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
          <p className="min-w-0 flex-1 text-sm text-encre-2">
            En attente : ouvre le lien envoyé à <strong className="break-all text-encre">{a.email}</strong> (regarde aussi dans les indésirables).
          </p>
          <button className="bouton bouton-discret" disabled={envoi} onClick={() => void agir(api.desabonner, 'Demande annulée.')}>
            Annuler
          </button>
        </div>
      ) : (
        <form onSubmit={abonner} className="space-y-3">
          <p className="text-sm text-encre-2">Recevoir ce briefing chaque matin, vers 6 h 30. Un clic suffit pour arrêter.</p>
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
        </form>
      )}
    </section>
  );
}
