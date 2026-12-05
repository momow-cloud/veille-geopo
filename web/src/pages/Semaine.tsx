/**
 * Lecture de la semaine : ce qui relie les affaires des sept derniers jours, les signaux faibles,
 * le delta pour ses dossiers et ses analyses en cours, et trois angles à écrire. Un angle devient
 * une idée de l'atelier en un geste. Écrite à la demande (un appel Gemini), gardée par semaine.
 */
import { ArrowRight, CalendarRange, Lightbulb, Loader2, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { AvisIa, cleAvis } from '@/components/AvisIa';
import { EnTete, Erreur, EtatVide, Markdown, Squelettes } from '@/components/ui';
import { depuis } from '@/lib/dates';
import { useChargement } from '@/lib/hooks';
import { api } from '@/services/api';
import type { AngleHebdo } from '@/services/types';
import { signaler, signalerErreur, useDroits } from '@/stores';

const formatCourt = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const formatLong = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
const jour = (j: string) => new Date(`${j}T12:00:00Z`);
const periode = (debut: string, fin: string) => `Du ${formatCourt.format(jour(debut))} au ${formatLong.format(jour(fin))}`;
const formatAnnee = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
/** « Synthèse de l’actualité internationale du 29 novembre au 5 décembre 2026 » (le 1er en toutes lettres). */
function titreSynthese(debut: string, fin: string) {
  const j = (s: string, annee: boolean) => (annee ? formatAnnee : formatLong).format(jour(s)).replace(/^1 /, '1er ');
  return `Synthèse de l’actualité internationale du ${j(debut, debut.slice(0, 4) !== fin.slice(0, 4))} au ${j(fin, true)}`;
}

export function Semaine({ semaine }: { semaine?: string | undefined }) {
  const { donnees, chargement, erreur, recharger, setDonnees } = useChargement(() => api.hebdo(semaine), [semaine]);
  const [ecriture, setEcriture] = useState(false);
  const [creation, setCreation] = useState<number | null>(null);
  const [, aller] = useLocation();
  // Visiteurs : une lecture commune, sans dossiers ; le premier la fait, personne ne la refait.
  const { visiteur } = useDroits();

  const lecture = donnees?.lecture ?? null;
  const courante = donnees ? (semaine ?? donnees.courante) === donnees.courante : true;

  async function ecrire() {
    if (ecriture || !courante) return;
    setEcriture(true);
    try {
      const { lecture: neuve } = await api.genererHebdo();
      setDonnees((d) =>
        d
          ? {
              ...d,
              lecture: neuve,
              semaines: d.semaines.includes(neuve.semaine) ? d.semaines : [neuve.semaine, ...d.semaines],
            }
          : d,
      );
    } catch (e) {
      signalerErreur(e);
    } finally {
      setEcriture(false);
    }
  }

  async function versIdee(n: number) {
    if (!lecture || creation !== null || !lecture.angles[n]) return;
    setCreation(n);
    try {
      const { piece, existante } = await api.angleEnIdee(lecture.semaine, n);
      if (!existante) signaler('Idée ajoutée à l’atelier');
      aller(`/atelier/${piece.id}`);
    } catch (e) {
      signalerErreur(e);
      setCreation(null);
    }
  }

  const precedentes = (donnees?.semaines ?? []).filter((s) => s !== (lecture?.semaine ?? donnees?.courante));

  return (
    <>
      <EnTete
        titre="La semaine"
        {...(courante ? {} : { retour: '/semaine' })}
        sousTitre={
          lecture
            ? `${periode(lecture.debut, lecture.fin)} · ${lecture.nbArticles} articles lus · écrite ${depuis(lecture.creeLe)}`
            : visiteur
              ? 'La synthèse de l’actualité internationale des sept derniers jours'
              : 'Ce qui relie les sept derniers jours, et trois angles à écrire'
        }
        actions={
          courante && lecture && !visiteur ? (
            <button className="bouton bouton-discret" onClick={() => void ecrire()} disabled={ecriture} title="Refaire la lecture (un appel Gemini)">
              {ecriture ? <Loader2 size={17} className="animate-spin" /> : <RefreshCw size={17} />}
              <span className="hidden sm:inline">Refaire</span>
            </button>
          ) : undefined
        }
      />

      {chargement && !donnees ? (
        <Squelettes nombre={3} />
      ) : erreur ? (
        <Erreur message={erreur} reessayer={recharger} />
      ) : !lecture ? (
        <EtatVide
          icone={<CalendarRange size={36} strokeWidth={1.5} />}
          titre={`Pas ${courante ? 'encore ' : ''}de ${visiteur ? 'synthèse' : 'lecture'} ${courante ? 'cette' : 'pour cette'} semaine`}
        >
          {courante ? (
            <>
              {visiteur
                ? 'Gemini relit les affaires les plus couvertes des sept derniers jours et les analyses de fond, puis écrit la synthèse de l’actualité internationale de la semaine, thème par thème, jusqu’aux bonnes nouvelles.'
                : 'Gemini relit les affaires les plus couvertes des sept derniers jours et les analyses de fond, face à tes dossiers et à tes analyses en cours : ce qui relie la semaine, les signaux faibles, ce que les sources ne disent pas, puis trois angles à écrire.'}
              <span className="mt-5 flex justify-center">
                <button className="bouton bouton-plein" onClick={() => void ecrire()} disabled={ecriture}>
                  {ecriture ? <Loader2 size={17} className="animate-spin" /> : <CalendarRange size={17} />}
                  {ecriture ? `${visiteur ? 'Écriture' : 'Lecture'} en cours (30 s environ)…` : visiteur ? 'Écrire la synthèse' : 'Faire la lecture'}
                </button>
              </span>
            </>
          ) : (
            <Link href="/semaine" className="font-semibold text-accent">
              Revenir à la semaine en cours
            </Link>
          )}
        </EtatVide>
      ) : (
        <div className={`grid gap-8 pt-2 pb-6 ${visiteur ? '' : 'lg:grid-cols-[minmax(0,1fr)_360px]'} ${ecriture ? 'opacity-60 transition-opacity' : ''}`} aria-busy={ecriture}>
          <article className={`min-w-0 ${visiteur ? 'mx-auto w-full max-w-[46rem]' : ''}`}>
            {visiteur && <h2 className="mb-5 font-texte text-[1.45rem] leading-tight font-semibold text-balance">{titreSynthese(lecture.debut, lecture.fin)}</h2>}
            <Markdown source={lecture.contenu} />
            <p className="mt-10 border-t border-trait pt-4 text-xs text-encre-3">
              {visiteur
                ? `Écrite par ${lecture.modele} à partir des titres et chapôs de la semaine, à la manière des synthèses mensuelles de Diploweb. Vérifiez à la source avant de citer.`
                : `Écrite par ${lecture.modele} à partir de titres et chapôs. Vérifie à la source avant de citer.`}
            </p>
            <AvisIa
              type="hebdo"
              cle={cleAvis('hebdo', lecture.semaine, lecture.creeLe)}
              detail={lecture.semaine}
              modele={lecture.modele}
              contenu={`${lecture.contenu}\n\n## Angles\n${lecture.angles.map((a) => `- ${a.titre} : ${a.these} (contre-pied : ${a.contrePied})`).join('\n')}`}
            />
          </article>

          {!visiteur && (
          <aside aria-labelledby="titre-angles" className="space-y-3">
            <h2 id="titre-angles" className="etiquette flex items-center gap-1.5">
              <Lightbulb size={14} /> Angles à écrire
            </h2>
            {lecture.angles.length === 0 ? (
              <p className="text-sm text-encre-3">
                {courante ? 'Aucun angle exploitable dans la réponse : refais la lecture.' : 'Aucun angle retenu cette semaine-là.'}
              </p>
            ) : (
              lecture.angles.map((a, n) => (
                <CarteAngle key={n} angle={a} enCours={creation === n} desactive={creation !== null} versIdee={visiteur ? undefined : () => void versIdee(n)} />
              ))
            )}
          </aside>
          )}
        </div>
      )}

      {precedentes.length > 0 && (
        <nav aria-label="Autres semaines" className="mt-8 border-t border-trait pt-4">
          <h2 className="etiquette mb-2">Autres semaines</h2>
          <ul className="flex flex-wrap gap-2">
            {precedentes.map((s) => (
              <li key={s}>
                <Link href={s === donnees?.courante ? '/semaine' : `/semaine/${s}`} className="puce">
                  {s === donnees?.courante ? 'Cette semaine' : `Semaine du ${formatCourt.format(jour(s))}`}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  );
}

function CarteAngle({ angle, enCours, desactive, versIdee }: { angle: AngleHebdo; enCours: boolean; desactive: boolean; versIdee?: (() => void) | undefined }) {
  return (
    <section className="rounded-2xl border border-trait/70 bg-surface p-4 shadow-carte">
      <h3 className="font-texte text-[1.06rem] leading-snug font-semibold">{angle.titre}</h3>
      <p className="mt-2 border-l-2 border-accent pl-3 font-texte text-[0.95rem] leading-relaxed text-encre">{angle.these}</p>
      {angle.pourquoi && <Markdown source={`**Pourquoi maintenant.** ${angle.pourquoi}`} className="mt-3 text-[0.88rem] text-encre-2" />}
      {angle.contrePied && (
        <p className="mt-2 text-[0.88rem] leading-relaxed text-encre-2">
          <strong className="font-semibold text-encre">À contre-pied de :</strong> {angle.contrePied}
        </p>
      )}
      <div className="mt-3 flex items-center gap-2">
        <span className="text-xs text-encre-3 tabular-nums">{angle.articleIds.length} article(s) d’appui</span>
        {angle.pieceId ? (
          <Link href={`/atelier/${angle.pieceId}`} className="bouton bouton-discret ml-auto">
            Ouvrir l’idée <ArrowRight size={16} />
          </Link>
        ) : (
          versIdee && (
            <button className="bouton bouton-plein ml-auto" onClick={versIdee} disabled={desactive}>
              {enCours ? <Loader2 size={16} className="animate-spin" /> : <Lightbulb size={16} />}
              Créer l’idée
            </button>
          )
        )}
      </div>
    </section>
  );
}
