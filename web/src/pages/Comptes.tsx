/**
 * Comptes (MOH seul). La phrase de passe seule désigne le compte :
 *   membre   : ses dossiers, notes, pièces, favoris ; voit les pièces publiées des autres ;
 *   visiteur : fil, briefing sans dossiers, catalogue, carte, semaine, grands dossiers en lecture.
 * La phrase de MOH reste le secret APP_PASSPHRASE du Worker.
 */
import { KeyRound, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { EnTete, Erreur, Feuille, Squelettes } from '@/components/ui';
import { depuis } from '@/lib/dates';
import { useChargement } from '@/lib/hooks';
import { api } from '@/services/api';
import type { CompteVue } from '@/services/types';
import { signalerErreur } from '@/stores';

const LIBELLES_ROLES: Record<CompteVue['role'], string> = {
  admin: 'Administrateur',
  membre: 'Membres',
  visiteur: 'Visiteurs',
};

const AIDE_ROLES: Record<CompteVue['role'], string> = {
  admin: 'Toi. Ta phrase se change par « wrangler secret put APP_PASSPHRASE ».',
  membre: 'Leurs propres dossiers, notes, analyses et favoris. Ils voient les analyses publiées des autres.',
  visiteur: 'Accueil, fil, briefing (sans tes dossiers), catalogue, carte, semaine, grands dossiers. Rien des dossiers ni de l’atelier.',
};

const MIN_PHRASE = 12;

export function Comptes() {
  const { donnees, chargement, erreur, recharger } = useChargement(() => api.comptes(), []);
  const [feuille, setFeuille] = useState<{ type: 'nouveau' } | { type: 'phrase'; compte: CompteVue } | null>(null);
  const comptes = donnees?.comptes ?? [];

  async function supprimer(c: CompteVue) {
    const quoi =
      c.role === 'membre' && c.dossiers + c.pieces > 0
        ? ` Ses ${c.dossiers} dossier(s) et ${c.pieces} analyse(s) seront supprimés aussi, sans retour possible.`
        : ' Sa phrase cessera de fonctionner aussitôt.';
    if (!window.confirm(`Supprimer le compte « ${c.nom} » ?${quoi}`)) return;
    try {
      await api.supprimerCompte(c.id);
      void recharger();
    } catch (e) {
      signalerErreur(e);
    }
  }

  return (
    <>
      <EnTete
        titre="Comptes"
        sousTitre="Qui entre, et ce qu’il voit : la phrase de passe décide."
        actions={
          <button className="bouton-icone text-accent" onClick={() => setFeuille({ type: 'nouveau' })} aria-label="Nouveau compte">
            <Plus size={24} />
          </button>
        }
      />
      {chargement && !donnees ? (
        <Squelettes nombre={3} />
      ) : erreur ? (
        <Erreur message={erreur} reessayer={recharger} />
      ) : (
        <div className="space-y-8">
          {(['admin', 'membre', 'visiteur'] as const).map((role) => {
            const liste = comptes.filter((c) => c.role === role);
            return (
              <section key={role}>
                <h2 className="etiquette mb-1">
                  {LIBELLES_ROLES[role]} · {liste.length}
                </h2>
                <p className="mb-2 text-sm text-encre-3">{AIDE_ROLES[role]}</p>
                {liste.length === 0 ? (
                  <button className="bouton bouton-discret" onClick={() => setFeuille({ type: 'nouveau' })}>
                    <Plus size={16} /> Ajouter
                  </button>
                ) : (
                  <ul className="divide-y divide-trait rounded-2xl border border-trait/70 bg-surface">
                    {liste.map((c) => (
                      <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{c.nom}</p>
                          <p className="text-xs text-encre-3">
                            {c.role === 'visiteur'
                              ? `créé ${depuis(c.creeLe)}`
                              : `${c.dossiers} dossier(s) · ${c.pieces} analyse(s), dont ${c.publiees} publiée(s)`}
                            {c.abonnes > 0 && ` · ${c.abonnes} abonné(s) par mail`}
                          </p>
                        </div>
                        {c.role !== 'admin' && (
                          <>
                            <button
                              className="bouton-icone text-encre-2"
                              onClick={() => setFeuille({ type: 'phrase', compte: c })}
                              aria-label={`Changer la phrase de ${c.nom}`}
                              title="Changer la phrase"
                            >
                              <KeyRound size={18} />
                            </button>
                            <button
                              className="bouton-icone text-encre-2 hover:text-panne"
                              onClick={() => void supprimer(c)}
                              aria-label={`Supprimer ${c.nom}`}
                              title="Supprimer"
                            >
                              <Trash2 size={18} />
                            </button>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
      {feuille?.type === 'nouveau' && (
        <FeuilleCompte
          fermer={() => setFeuille(null)}
          fait={() => {
            setFeuille(null);
            void recharger();
          }}
        />
      )}
      {feuille?.type === 'phrase' && (
        <FeuilleCompte
          compte={feuille.compte}
          fermer={() => setFeuille(null)}
          fait={() => {
            setFeuille(null);
            void recharger();
          }}
        />
      )}
    </>
  );
}

/** Création d'un compte, ou nouvelle phrase pour un compte existant. */
function FeuilleCompte({ compte, fermer, fait }: { compte?: CompteVue; fermer: () => void; fait: () => void }) {
  const [nom, setNom] = useState(compte?.nom ?? '');
  const [role, setRole] = useState<'membre' | 'visiteur'>('membre');
  const [phrase, setPhrase] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const valide = nom.trim().length > 0 && phrase.length >= MIN_PHRASE;

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    if (!valide) return;
    setEnvoi(true);
    setErreur(null);
    try {
      if (compte) await api.modifierCompte(compte.id, { nom: nom.trim(), phrase });
      else await api.creerCompte({ nom: nom.trim(), role, phrase });
      fait();
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'Erreur');
      setEnvoi(false);
    }
  }

  return (
    <Feuille
      ouverte
      fermer={fermer}
      titre={compte ? `Nouvelle phrase pour ${compte.nom}` : 'Nouveau compte'}
      pied={
        <button form="feuille-compte" className="bouton bouton-plein w-full" disabled={!valide || envoi}>
          {envoi ? 'Enregistrement…' : compte ? 'Changer la phrase' : 'Créer le compte'}
        </button>
      }
    >
      <form id="feuille-compte" onSubmit={envoyer} className="space-y-4">
        <label className="block">
          <span className="etiquette mb-1 block">Nom</span>
          <input className="champ" value={nom} maxLength={60} onChange={(e) => setNom(e.target.value)} placeholder="Prénom, ou « Visiteurs »" />
        </label>
        {!compte && (
          <fieldset>
            <legend className="etiquette mb-1">Accès</legend>
            <div className="space-y-2">
              {(['membre', 'visiteur'] as const).map((r) => (
                <label key={r} className="flex cursor-pointer items-start gap-3 rounded-xl border border-trait p-3 has-[:checked]:border-accent">
                  <input type="radio" name="role" className="mt-1" checked={role === r} onChange={() => setRole(r)} />
                  <span>
                    <span className="font-medium">{r === 'membre' ? 'Membre' : 'Visiteur'}</span>
                    <span className="block text-sm text-encre-3">{AIDE_ROLES[r]}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <label className="block">
          <span className="etiquette mb-1 block">Phrase de passe</span>
          <input
            className="champ"
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={phrase}
            onChange={(e) => setPhrase(e.target.value)}
            placeholder={`${MIN_PHRASE} caractères au moins`}
          />
          <span className="mt-1 block text-xs text-encre-3">
            À transmettre toi-même. Elle n’est gardée que sous forme d’empreinte : impossible de la relire ensuite.
            {compte ? ' L’ancienne cesse de marcher, mais les sessions déjà ouvertes restent.' : ''}
          </span>
        </label>
        {erreur && (
          <p role="alert" className="text-sm text-panne">
            {erreur}
          </p>
        )}
      </form>
    </Feuille>
  );
}
