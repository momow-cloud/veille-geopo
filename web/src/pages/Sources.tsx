import { Download, LogOut, Monitor, Moon, Sun } from 'lucide-react';
import { EnTete, Erreur, Pastille, Squelettes } from '@/components/ui';
import { depuis } from '@/lib/dates';
import { useChargement } from '@/lib/hooks';
import { api } from '@/services/api';
import type { Source } from '@/services/types';
import { signalerErreur, useSession, useTheme, type Theme } from '@/stores';

const LIBELLE_ETAT: Record<Source['etat'], string> = {
  ok: 'OK',
  vide: 'Rien depuis 7 jours',
  panne: 'En panne',
  inconnu: 'Jamais collectée',
};

export function Sources() {
  const { donnees, chargement, erreur, recharger } = useChargement(() => api.sources(), []);
  const sources = (donnees?.sources ?? []).filter((s) => s.actif);
  const compte = (etat: Source['etat']) => sources.filter((s) => s.etat === etat).length;
  const derniere = sources.map((s) => s.derniereTentative).filter(Boolean).sort().at(-1);

  return (
    <>
      <EnTete titre="Sources" sousTitre={derniere ? `Dernière collecte ${depuis(derniere)}` : 'Aucune collecte pour l’instant'} />

      {chargement && !donnees ? (
        <Squelettes nombre={4} />
      ) : erreur ? (
        <Erreur message={erreur} reessayer={recharger} />
      ) : (
        <>
          <div className="mb-5 grid grid-cols-3 gap-2">
            {(
              [
                ['ok', 'en forme'],
                ['vide', 'silencieuses'],
                ['panne', 'en panne'],
              ] as const
            ).map(([etat, libelle]) => (
              <div key={etat} className="rounded-2xl border border-trait/70 bg-surface p-3">
                <div className="flex items-center gap-2">
                  <Pastille etat={etat} />
                  <span className="font-texte text-2xl font-semibold tabular-nums">{compte(etat)}</span>
                </div>
                <div className="mt-0.5 text-xs text-encre-3">{libelle}</div>
              </div>
            ))}
          </div>

          <ul className="divide-y divide-trait overflow-hidden rounded-2xl border border-trait/70 bg-surface">
            {sources.map((s) => (
              <li key={s.id} className="px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <Pastille etat={s.etat} />
                  <a href={s.site ?? s.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate font-semibold">
                    {s.nom}
                  </a>
                  <span className="shrink-0 text-xs text-encre-3 tabular-nums">{s.articles7j} / 7 j</span>
                </div>
                <div className="mt-0.5 pl-5 text-xs text-encre-3">
                  {LIBELLE_ETAT[s.etat]} · dernier succès {depuis(s.dernierSucces)}
                  {s.payant && ' · payant (extraits)'}
                </div>
                {s.etat === 'panne' && s.derniereErreur && (
                  <div className="mt-1 pl-5 text-xs text-panne">
                    {s.derniereErreur} — {s.echecsConsecutifs} échec(s) d’affilée
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs leading-relaxed text-encre-3">
            Les sources se configurent dans <code>config/sources.yaml</code> du dépôt. Une source en panne n’empêche pas la collecte des autres.
          </p>
        </>
      )}

      <Reglages />
    </>
  );
}

function Reglages() {
  const { theme, choisir } = useTheme();
  const definir = useSession((s) => s.definir);
  const themes: [Theme, string, typeof Sun][] = [
    ['auto', 'Auto', Monitor],
    ['clair', 'Clair', Sun],
    ['sombre', 'Sombre', Moon],
  ];

  async function seDeconnecter() {
    try {
      await api.deconnexion();
      navigator.serviceWorker?.controller?.postMessage('vider-donnees');
      definir(false);
    } catch (e) {
      signalerErreur(e);
    }
  }

  return (
    <section className="mt-10 space-y-4 border-t border-trait pt-6">
      <h2 className="etiquette">Réglages</h2>
      <div className="flex gap-1 rounded-xl bg-surface-2 p-1" role="radiogroup" aria-label="Thème">
        {themes.map(([valeur, libelle, Icone]) => (
          <button
            key={valeur}
            role="radio"
            aria-checked={theme === valeur}
            onClick={() => choisir(valeur)}
            className="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-semibold text-encre-2 aria-checked:bg-surface aria-checked:text-encre aria-checked:shadow-carte"
          >
            <Icone size={16} /> {libelle}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <a className="bouton bouton-discret" href="/api/export" download>
          <Download size={17} /> Exporter mes notes et analyses (JSON)
        </a>
        <button className="bouton bouton-discret" onClick={seDeconnecter}>
          <LogOut size={17} /> Se déconnecter
        </button>
      </div>
    </section>
  );
}
