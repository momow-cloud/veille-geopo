import { LIBELLES_MOTIFS, LIBELLES_TYPES_AVIS, type MotifAvis, type TypeAvis } from '@veille/shared/constantes';
import type { FicheRisque } from '@veille/shared/constantes';
import { Download, LogOut, Monitor, Moon, Sun, ThumbsDown } from 'lucide-react';
import { useState } from 'react';
import { RisquesPays } from '@/components/RisquesPays';
import { EnTete, Erreur, Pastille, Squelettes } from '@/components/ui';
import { depuis } from '@/lib/dates';
import { useChargement } from '@/lib/hooks';
import { api } from '@/services/api';
import type { Source } from '@/services/types';
import { signalerErreur, useSession, useTheme, type Theme } from '@/stores';

const LIBELLE_ETAT: Record<Source['etat'], string> = {
  ok: 'OK',
  vide: 'Rien depuis 7 jours',
  limite: 'Limitée par Google News, réessai à la prochaine collecte',
  panne: 'En panne',
  inconnu: 'Jamais collectée',
};

export function Sources() {
  const { donnees, chargement, erreur, recharger } = useChargement(() => api.sources(), []);
  const sources = (donnees?.sources ?? []).filter((s) => s.actif);
  const compte = (...etats: Source['etat'][]) => sources.filter((s) => etats.includes(s.etat)).length;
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
                ['ok', 'en forme', ['ok']],
                ['vide', 'silencieuses ou limitées', ['vide', 'limite']],
                ['panne', 'en panne', ['panne']],
              ] as const
            ).map(([etat, libelle, etats]) => (
              <div key={etat} className="rounded-2xl border border-trait/70 bg-surface p-3">
                <div className="flex items-center gap-2">
                  <Pastille etat={etat} />
                  <span className="font-texte text-2xl font-semibold tabular-nums">{compte(...etats)}</span>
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
                {(s.etat === 'panne' || s.etat === 'limite') && s.derniereErreur && (
                  <div className={`mt-1 pl-5 text-xs ${s.etat === 'panne' ? 'text-panne' : 'text-attention'}`}>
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

      <Risques />
      <BilanIa />
      <Reglages />
    </>
  );
}

/** Toutes les fiches de risque pays : ici, on dépose celles des pays qui ne relèvent d'aucun grand dossier. */
function Risques() {
  const { donnees, erreur, recharger } = useChargement(() => api.risques(), []);
  const [fiches, setFiches] = useState<FicheRisque[] | null>(null);
  return (
    <section className="mt-10 border-t border-trait pt-6" aria-labelledby="titre-risques">
      <h2 id="titre-risques" className="etiquette">
        Risque pays : tes fiches
      </h2>
      <p className="mt-1 mb-3 text-xs leading-relaxed text-encre-3">
        Des PDF que tu télécharges toi-même (Bpifrance Assurance Export…), rien n’est récupéré automatiquement. Le briefing, « L’essentiel »
        des grands dossiers et l’atelier s’en servent comme point de comparaison.
      </p>
      {erreur && !donnees ? (
        <Erreur message={erreur} reessayer={recharger} />
      ) : !donnees ? (
        <Squelettes nombre={1} />
      ) : (
        <RisquesPays fiches={fiches ?? donnees.risques} changer={setFiches} vide="Aucune fiche déposée pour l’instant." />
      )}
    </section>
  );
}

/**
 * Ce que valent les sorties de l'IA, d'après tes avis : de quoi régler `shared/src/prompts.ts`
 * sur des preuves. Les derniers avis négatifs disent quoi corriger d'abord.
 */
function BilanIa() {
  const { donnees } = useChargement(() => api.bilanAvis(), []);
  if (!donnees) return null;
  const libelleType = (t: string) => LIBELLES_TYPES_AVIS[t as TypeAvis] ?? t;
  const libelleMotif = (m: string) => LIBELLES_MOTIFS[m as MotifAvis] ?? m;

  return (
    <section className="mt-10 border-t border-trait pt-6" aria-labelledby="titre-bilan-ia">
      <h2 id="titre-bilan-ia" className="etiquette">
        Sorties de l’IA : tes avis
      </h2>
      {donnees.types.length === 0 ? (
        <p className="mt-2 text-sm leading-relaxed text-encre-3">
          Aucun avis encore. Sous chaque briefing, fiche, lecture de la semaine ou réponse de l’atelier, « Utile ? » 👍 / 👎 et un motif : c’est
          ce qui permettra de régler les consignes données à Gemini sur des preuves.
        </p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-trait overflow-hidden rounded-2xl border border-trait/70 bg-surface">
            {[...donnees.types]
              .sort((a, b) => b.utiles + b.inutiles - (a.utiles + a.inutiles))
              .map((t) => {
                const total = t.utiles + t.inutiles;
                return (
                  <li key={t.type} className="px-4 py-3">
                    <div className="flex items-baseline gap-2">
                      <span className="font-semibold">{libelleType(t.type)}</span>
                      <span className="ml-auto text-xs text-encre-3 tabular-nums">
                        {t.utiles} utile{t.utiles > 1 ? 's' : ''} · {t.inutiles} inutile{t.inutiles > 1 ? 's' : ''}
                      </span>
                    </div>
                    <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                      <span className="bg-ok" style={{ width: `${(100 * t.utiles) / total}%` }} />
                      <span className="bg-panne/70" style={{ width: `${(100 * t.inutiles) / total}%` }} />
                    </div>
                    {t.motifs.length > 0 && (
                      <p className="mt-1.5 text-xs text-encre-3">
                        {t.motifs
                          .slice(0, 4)
                          .map((m) => `${libelleMotif(m.motif)} ×${m.n}`)
                          .join(' · ')}
                      </p>
                    )}
                  </li>
                );
              })}
          </ul>
          {donnees.derniersInutiles.length > 0 && (
            <>
              <h3 className="mt-5 mb-2 flex items-center gap-1.5 text-sm font-semibold text-encre-2">
                <ThumbsDown size={14} /> À corriger d’abord
              </h3>
              <ul className="space-y-2">
                {donnees.derniersInutiles.map((a) => (
                  <li key={a.cle} className="rounded-xl border border-trait/70 bg-surface px-3.5 py-2.5 text-sm">
                    <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-encre-3">
                      <span className="font-semibold text-encre-2">{libelleType(a.type)}</span>
                      {a.detail && <span>{a.detail}</span>}
                      <span className="ml-auto">{depuis(a.majLe)}</span>
                    </div>
                    {a.motifs.length > 0 && <p className="mt-1 text-encre-2">{a.motifs.map(libelleMotif).join(', ')}</p>}
                    {a.commentaire && <p className="mt-1 font-texte text-encre">« {a.commentaire} »</p>}
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="mt-3 text-xs leading-relaxed text-encre-3">
            Chaque avis garde une copie de la sortie jugée (dans l’export JSON) : de quoi relire avec Claude ce qui ne va pas et corriger{' '}
            <code>shared/src/prompts.ts</code>.
          </p>
        </>
      )}
    </section>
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
