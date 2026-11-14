/** Fil paginé (défilement infini), groupé par jour : vue téléphone et dossiers. */
import { Newspaper } from 'lucide-react';
import { Fragment } from 'react';
import { cleDuJour, libelleJour } from '@/lib/dates';
import { useVisible } from '@/lib/hooks';
import { useFil } from '@/lib/useFil';
import type { FiltresFil } from '@/services/api';
import { CarteArticle } from './articles';
import { Erreur, EtatVide, Squelettes } from './ui';

/** `defilementPropre` : la liste défile dans son propre conteneur (en-têtes de jour collés en haut). */
export function ListeArticles({ filtres, vide, defilementPropre = false }: { filtres: FiltresFil; vide?: React.ReactNode; defilementPropre?: boolean }) {
  const { articles, suivant, chargement, erreur, chargerSuite, recharger, mettreAJour } = useFil(filtres);
  const sentinelle = useVisible(chargerSuite, Boolean(suivant) && !chargement);

  if (erreur && articles.length === 0) return <Erreur message={erreur} reessayer={recharger} />;
  if (chargement && articles.length === 0) return <Squelettes />;
  const moment = filtres.vue === 'moment' && !filtres.favoris && !filtres.ecartes;
  if (articles.length === 0)
    return (
      vide ?? (
        <EtatVide icone={<Newspaper size={36} strokeWidth={1.5} />} titre="Rien ici">
          {filtres.ecartes
            ? 'Aucun article écarté par le tri.'
            : moment
            ? 'Aucune affaire en cours ne correspond (au moins 3 articles de 2 sources, actifs ces 7 jours).'
            : filtres.vue === 'jour' && !filtres.favoris
              ? 'Rien de paru ces dernières 24 h qui corresponde. Essaie « Tout ».'
              : 'Aucun article ne correspond. Élargis les filtres ou la recherche.'}
        </EtatVide>
      )
    );

  // Du moment : classé par activité, pas par date ; pas de séparateurs de jours.
  if (moment)
    return (
      <div>
        <p className="mb-3 text-[0.8rem] text-encre-3">Les affaires les plus actives ces trois derniers jours, avec le neuf et les sujets liés.</p>
        {articles.map((a) => (
          <div key={a.id} className="mb-3">
            <CarteArticle article={a} surChangement={mettreAJour} />
          </div>
        ))}
      </div>
    );

  let jourPrecedent = '';
  return (
    <div>
      {articles.map((a) => {
        const jour = cleDuJour(a.publieLe);
        const separateur = jour !== jourPrecedent;
        jourPrecedent = jour;
        return (
          <Fragment key={a.id}>
            {separateur && (
              <h2 className={`sticky z-10 -mx-1 mt-5 mb-2 bg-fond/90 px-1 py-1 text-[0.78rem] font-bold tracking-[0.08em] text-encre-3 uppercase backdrop-blur first:mt-0 ${defilementPropre ? 'top-0' : 'top-[calc(env(safe-area-inset-top)+4.6rem)] lg:top-8'}`}>
                {libelleJour(a.publieLe)}
              </h2>
            )}
            <div className="mb-3">
              <CarteArticle article={a} surChangement={mettreAJour} />
            </div>
          </Fragment>
        );
      })}
      <div ref={sentinelle} className="h-px" />
      {chargement && <Squelettes nombre={2} />}
      {!suivant && articles.length > 10 && <p className="py-8 text-center text-sm text-encre-3">Fin du fil.</p>}
    </div>
  );
}
