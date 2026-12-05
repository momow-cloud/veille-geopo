import { ChevronLeft, ChevronRight, FileText } from 'lucide-react';
import { Link } from 'wouter';
import { AbonnementCourriel } from '@/components/AbonnementCourriel';
import { AvisIa, cleAvis } from '@/components/AvisIa';
import { EnTete, Erreur, EtatVide, Markdown, Squelettes } from '@/components/ui';
import { depuis, libelleDate } from '@/lib/dates';
import { useChargement } from '@/lib/hooks';
import { api } from '@/services/api';

export function Briefing({ date }: { date?: string | undefined }) {
  const { donnees, chargement, erreur, recharger } = useChargement(
    async () => {
      const [{ briefing }, { dates }] = await Promise.all([api.briefing(date), api.datesBriefings()]);
      return { briefing, dates };
    },
    [date],
  );

  const briefing = donnees?.briefing;
  const dates = donnees?.dates ?? [];
  const index = briefing ? dates.indexOf(briefing.date) : -1;
  const plusAncien = index >= 0 ? dates[index + 1] : undefined;
  const plusRecent = index > 0 ? dates[index - 1] : undefined;

  return (
    <>
      <EnTete
        titre={briefing ? libelleDate(briefing.date) : 'Briefing'}
        sousTitre={briefing && `${briefing.nbArticles} articles lus · généré ${depuis(briefing.creeLe)}`}
        actions={
          <>
            <Link
              href={plusAncien ? `/briefing/${plusAncien}` : '#'}
              aria-disabled={!plusAncien}
              className={`bouton-icone ${plusAncien ? '' : 'pointer-events-none opacity-30'}`}
              aria-label="Briefing précédent"
            >
              <ChevronLeft size={22} />
            </Link>
            <Link
              href={plusRecent ? `/briefing/${plusRecent}` : '#'}
              aria-disabled={!plusRecent}
              className={`bouton-icone ${plusRecent ? '' : 'pointer-events-none opacity-30'}`}
              aria-label="Briefing suivant"
            >
              <ChevronRight size={22} />
            </Link>
          </>
        }
      />
      {chargement && !donnees ? (
        <Squelettes nombre={3} />
      ) : erreur ? (
        <Erreur message={erreur} reessayer={recharger} />
      ) : !briefing ? (
        <EtatVide icone={<FileText size={36} strokeWidth={1.5} />} titre="Pas encore de briefing">
          Il est généré chaque matin vers 6 h 30 (heure de Paris) par GitHub Actions, à partir des articles des dernières 24 heures et de tes
          dossiers. Tu peux aussi le lancer à la main depuis l’onglet Actions du dépôt.
        </EtatVide>
      ) : (
        <article className="pt-2 pb-6">
          <Markdown source={briefing.contenu} />
          <div className="mt-8">
            <AvisIa type="briefing" cle={cleAvis('briefing', briefing.date, briefing.creeLe)} detail={briefing.date} modele={briefing.modele} contenu={briefing.contenu} />
          </div>
          <p className="mt-10 border-t border-trait pt-4 text-xs text-encre-3">
            Rédigé à partir de titres et chapôs. Vérifie à la source avant de citer.
          </p>
          <AbonnementCourriel />
        </article>
      )}
    </>
  );
}
