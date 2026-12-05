/**
 * Un grand dossier en cours (Ukraine, Soudan…) : sa page de référence.
 *
 * Dans l'ordre : « L'essentiel » (fiche de situation écrite par Gemini, en cache), « Le fond »
 * (acteurs, enjeux, N.B. historiques ; l'histoire vient de la mémoire de Gemini), les grands
 * moments (jalons marqués majeurs), les affaires de la semaine, les analyses de fond, ses
 * favoris, puis la chronologie complète. Sur grand écran, les articles passent à droite.
 *
 * Quatre origines de jalons : repérés chaque jour par la veille (rattachés à un sujet), saisis
 * à la main, proposés de mémoire par Gemini (sans accès au web), ou tirés des titres de presse
 * pour la période entre la mémoire de Gemini et le début de la veille (« presse », avec un lien).
 * Ces deux dernières origines restent « à vérifier » tant qu'il ne les a pas validées.
 */
import type { JalonEntrant } from '@veille/shared';
import { frontParId } from '@veille/shared/catalogue';
import { zoneParId } from '@veille/shared/geo';
import { lienArchive } from '@veille/shared/constantes';
import { Bookmark, Check, ChevronDown, Compass, Gauge, Crosshair, Flame, History, Landmark, Library, Lock, Pencil, Plus, RotateCw, Sparkles, Star, Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { AvisIa, cleAvis } from '@/components/AvisIa';
import { RisquesPays } from '@/components/RisquesPays';
import { SuiviSujet, titreLigne } from '@/components/Sujet';
import { EnTete, Erreur, EtatVide, Feuille, Markdown, Squelettes } from '@/components/ui';
import { groupesChronologie } from '@/lib/chronologie';
import { cleDuJour, depuis, joursDepuis, libelleDate, libelleDateJalon } from '@/lib/dates';
import { useChargement } from '@/lib/hooks';
import { api } from '@/services/api';
import type { Article, Dossier, Essentiel, Jalon } from '@/services/types';
import type { FicheRisque } from '@veille/shared/constantes';
import { signaler, signalerErreur, useCatalogue, useDroits } from '@/stores';

const VIDE: JalonEntrant = {
  date: '',
  texte: '',
  portee: '',
  aVerifier: false,
  majeur: false,
};
const versEntrant = (j: Jalon): JalonEntrant => ({
  date: j.date,
  texte: j.texte,
  portee: j.portee,
  aVerifier: j.aVerifier,
  majeur: j.majeur,
});
/** Au-delà, la fiche « L'essentiel » est signalée comme à refaire. */
const JOURS_FRAICHEUR = 3;
/** « Le fond » bouge lentement : à refaire au bout d'un mois. */
const JOURS_FRAICHEUR_FOND = 30;

const VUES = ['situation', 'chronologie', 'presse', 'fond'] as const;
type Vue = (typeof VUES)[number];

export function GrandDossier({ id, onglet }: { id: string; onglet?: string | undefined }) {
  const front = frontParId(id);
  const [, aller] = useLocation();
  const droits = useDroits();
  const { donnees, chargement, erreur, recharger } = useChargement(() => api.jalons(id), [id]);
  const page = useChargement(() => api.pageGrandDossier(id), [id]);
  const [jalons, setJalons] = useState<Jalon[] | null>(null);
  const liste = jalons ?? donnees?.jalons ?? null;
  const [essentiel, setEssentiel] = useState<Essentiel | null>(null);
  const fiche = essentiel ?? page.donnees?.essentiel ?? null;
  const [redaction, setRedaction] = useState(false);
  const [fondNeuf, setFondNeuf] = useState<Essentiel | null>(null);
  const fond = fondNeuf ?? page.donnees?.fond ?? null;
  const [redactionFond, setRedactionFond] = useState(false);
  const [ajout, setAjout] = useState(false);
  const [proposition, setProposition] = useState(false);
  const [sujet, setSujet] = useState<string | null>(null);
  const [seulementAVerifier, setSeulementAVerifier] = useState(false);
  const [risques, setRisques] = useState<FicheRisque[] | null>(null);

  function versArticles() {
    const catalogue = useCatalogue.getState();
    catalogue.choisir([id]);
    catalogue.definirPeriode('tout');
    aller('/catalogue');
  }

  async function proposer() {
    setProposition(true);
    try {
      const r = await api.proposerJalons(id);
      setJalons(r.jalons);
      signaler(r.ajoutes ? `${r.ajoutes} jalons proposés, à vérifier` : 'Aucune proposition nouvelle');
    } catch (e) {
      signalerErreur(e);
    } finally {
      setProposition(false);
    }
  }

  async function faireLePoint() {
    if (redaction) return;
    setRedaction(true);
    try {
      setEssentiel((await api.genererEssentiel(id)).essentiel);
    } catch (e) {
      signalerErreur(e);
    } finally {
      setRedaction(false);
    }
  }

  async function faireLeFond() {
    if (redactionFond) return;
    setRedactionFond(true);
    try {
      setFondNeuf((await api.genererFond(id)).fond);
    } catch (e) {
      signalerErreur(e);
    } finally {
      setRedactionFond(false);
    }
  }

  const remplacer = (j: Jalon) => setJalons((liste ?? []).map((x) => (x.id === j.id ? j : x)));
  const retirer = (jid: string) => setJalons((liste ?? []).filter((x) => x.id !== jid));

  const aVerifier = liste?.filter((j) => j.aVerifier).length ?? 0;
  // Les grands moments se lisent dans l'ordre du temps, du plus ancien au plus récent.
  const grandsMoments = useMemo(() => (liste ?? []).filter((j) => j.majeur).reverse(), [liste]);
  const groupes = useMemo(
    () => groupesChronologie((liste ?? []).filter((j) => !seulementAVerifier || j.aVerifier), cleDuJour(new Date())),
    [liste, seulementAVerifier],
  );
  // Le groupe le plus récent est ouvert d'office ; un appui ouvre ou ferme les autres.
  const [basculees, setBasculees] = useState<Set<string>>(new Set());
  const estOuvert = (cle: string) => (cle === groupes[0]?.cle) !== basculees.has(cle);
  const basculerGroupe = (cle: string) =>
    setBasculees((b) => {
      const n = new Set(b);
      if (!n.delete(cle)) n.add(cle);
      return n;
    });

  const vue: Vue = VUES.includes(onglet as Vue) ? (onglet as Vue) : 'situation';
  function changerVue(v: Vue) {
    aller(`/grands-dossiers/${id}${v === 'situation' ? '' : `/${v}`}`, {
      replace: true,
    });
    window.scrollTo({ top: 0 });
  }

  if (!front) return <Erreur message="Grand dossier inconnu." />;

  const affaires = page.donnees?.affaires ?? [];
  const analyses = page.donnees?.analyses ?? [];
  const favoris = page.donnees?.favoris ?? [];
  const lecture = page.donnees?.lecture ?? [];

  const chaudes = (
    <Rubrique icone={<Flame size={13} />} titre="À chaud · 7 jours">
      {page.chargement && !page.donnees ? (
        <Squelettes nombre={3} />
      ) : affaires.length ? (
        <ul className="divide-y divide-trait/70">
          {affaires.map((a) => (
            <LigneAffaire key={a.id} article={a} ouvrir={() => a.sujet && setSujet(a.sujet.id)} />
          ))}
        </ul>
      ) : (
        <p className="text-[0.88rem] text-encre-3">Aucune affaire suivie par plusieurs sources cette semaine.</p>
      )}
    </Rubrique>
  );

  return (
    <div className="mx-auto max-w-3xl pb-10 lg:max-w-6xl">
      <EnTete
        titre={front.libelle}
        retour="/"
        sousTitre={`depuis ${front.depuis}`}
        actions={
          <button className="bouton bouton-discret h-9 px-3 text-sm" onClick={versArticles} title="Tous les articles du dossier">
            <Crosshair size={16} /> Articles
          </button>
        }
        onglets={
          <nav className="-mx-1 flex gap-1 overflow-x-auto [scrollbar-width:none]" aria-label="Parties du dossier">
            <Onglet actif={vue === 'situation'} onClick={() => changerVue('situation')}>
              Situation
            </Onglet>
            <Onglet actif={vue === 'chronologie'} onClick={() => changerVue('chronologie')}>
              Chronologie
              {liste && <span className="text-encre-3 tabular-nums">{liste.length}</span>}
              {aVerifier > 0 && (
                // Masqué sur téléphone pour que les 4 onglets tiennent : la chronologie le rappelle en tête.
                <span className="hidden text-attention tabular-nums sm:inline" title={`${aVerifier} à vérifier`}>
                  · {aVerifier} à vérifier
                </span>
              )}
            </Onglet>
            <Onglet actif={vue === 'presse'} onClick={() => changerVue('presse')}>
              Presse
              {affaires.length > 0 && <span className="text-encre-3 tabular-nums">{affaires.length}</span>}
            </Onglet>
            <Onglet actif={vue === 'fond'} onClick={() => changerVue('fond')}>
              Fond<span className="-ml-1 hidden sm:inline">&nbsp;& risque</span>
            </Onglet>
          </nav>
        }
      />

      {vue === 'situation' && (
        <div className="mt-6 space-y-9 lg:grid lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-start lg:gap-x-10 lg:space-y-0">
          <Rubrique icone={<Compass size={13} />} titre="L’essentiel">
            {redaction ? (
              <p className="animate-pulse text-[0.9rem] text-encre-3">Gemini fait le point sur les trois dernières semaines (jusqu’à une minute)…</p>
            ) : fiche ? (
              <>
                <FicheEnParties contenu={fiche.contenu} />
                <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.72rem] text-encre-3">
                  <span>
                    D’après {fiche.nbArticles} articles · {fiche.modele} · {depuis(fiche.creeLe)}
                  </span>
                  {joursDepuis(fiche.creeLe) >= JOURS_FRAICHEUR && <span className="font-semibold text-attention">à refaire</span>}
                  {droits.ecrire && (
                    <button className="flex items-center gap-1 hover:text-encre" onClick={faireLePoint} title="Refaire le point">
                      <RotateCw size={11} /> Refaire
                    </button>
                  )}
                </p>
                <AvisIa type="essentiel" cle={cleAvis('essentiel', id, fiche.creeLe)} detail={id} modele={fiche.modele} contenu={fiche.contenu} />
              </>
            ) : page.chargement ? (
              <Squelettes nombre={1} />
            ) : !droits.ecrire ? (
              <p className="text-[0.9rem] text-encre-3">Pas encore de point sur ce dossier.</p>
            ) : (
              <button
                onClick={faireLePoint}
                className="flex w-full items-center gap-2 rounded-lg border border-dashed border-trait px-3 py-3 text-left text-[0.9rem] text-encre-2 hover:border-encre-3/50 hover:text-encre"
              >
                <Sparkles size={16} className="shrink-0 text-accent" />
                <span className="min-w-0 flex-1">Faire le point : où on en est, ce qu’il faut avoir en tête, les désaccords, ce qui vient</span>
              </button>
            )}
            {page.donnees && !redaction && droits.admin && <BandeauLecture lecture={lecture} fiche={fiche} />}
          </Rubrique>

          <div className="space-y-9">
            <Rubrique icone={<Star size={13} />} titre="Les grands moments">
              {chargement && !liste ? (
                <Squelettes nombre={2} />
              ) : grandsMoments.length ? (
                <ol className="relative space-y-3.5 border-l-2 border-accent/40 pl-5">
                  {grandsMoments.map((j) => (
                    <li key={j.id} className="relative">
                      <span aria-hidden className={`absolute top-[0.35rem] -left-[1.68rem] h-3 w-3 rounded-full border-2 border-fond ${j.aVerifier ? 'bg-attention' : 'bg-accent'}`} />
                      <span className="font-mono text-[0.72rem] font-semibold text-encre-2">{libelleDateJalon(j.date)}</span>
                      {j.aVerifier && <span className="ml-2 text-[0.68rem] font-semibold text-attention">à vérifier</span>}
                      <p className="font-texte text-[0.96rem] leading-snug text-encre">{j.texte}</p>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-[0.88rem] leading-relaxed text-encre-3">
                  {liste?.length
                    ? 'Marque les tournants décisifs d’une étoile dans la chronologie : ils s’affichent ici, dans l’ordre du temps.'
                    : 'Pas encore de jalon. « Proposer les jalons antérieurs », dans la chronologie, en marque d’office les grands moments (à vérifier).'}
                </p>
              )}
              {liste && liste.length > 0 && (
                <button className="mt-4 text-[0.8rem] font-semibold text-accent hover:underline" onClick={() => changerVue('chronologie')}>
                  Toute la chronologie ({liste.length})
                </button>
              )}
            </Rubrique>
          </div>
        </div>
      )}

      {vue === 'chronologie' && (
        <div className="mx-auto mt-6 max-w-3xl">
          <div className="mb-5 flex flex-wrap items-center gap-2">
            {aVerifier > 0 && (
              <button
                className={`puce ${seulementAVerifier ? '' : 'border-attention/70 text-attention'}`}
                aria-pressed={seulementAVerifier}
                onClick={() => setSeulementAVerifier((v) => !v)}
              >
                {seulementAVerifier ? `${aVerifier} à vérifier · tout afficher` : `Relire les ${aVerifier} à vérifier`}
              </button>
            )}
            {droits.ecrire && (
              <>
                <button className="bouton bouton-plein h-9 px-3 text-sm" onClick={() => setAjout(true)} title="Ajouter un jalon">
                  <Plus size={16} /> Ajouter un jalon
                </button>
                <button className="bouton bouton-discret h-9 px-3 text-sm" onClick={proposer} disabled={proposition}>
                  <Sparkles size={16} /> {proposition ? 'Gemini cherche… (jusqu’à une minute)' : 'Proposer les jalons antérieurs'}
                </button>
              </>
            )}
          </div>

          {chargement && !liste ? (
            <Squelettes nombre={3} />
          ) : erreur && !liste ? (
            <Erreur message={erreur} reessayer={recharger} />
          ) : !liste?.length ? (
            <EtatVide icone={<History size={36} strokeWidth={1.5} />} titre="Pas encore de jalon">
              Chaque jour, la veille repère les tournants du dossier et les ajoute ici. Pour l’avant, ajoute tes propres repères ou demande à Gemini de
              proposer les jalons antérieurs : de mémoire, sans accès au web, ils restent « à vérifier » jusqu’à ce que tu les valides.
            </EtatVide>
          ) : (
            <div className="divide-y divide-trait/70 border-y border-trait/70">
              {groupes.map(({ cle, libelle, jalons: jalonsGroupe }) => {
                const ouvert = seulementAVerifier || estOuvert(cle);
                return (
                  <section key={cle}>
                    <button
                      className="flex w-full items-center gap-3 py-3 text-left hover:text-encre"
                      aria-expanded={ouvert}
                      onClick={() => basculerGroupe(cle)}
                      disabled={seulementAVerifier}
                    >
                      <h3 className="font-mono text-[0.8rem] font-semibold tracking-wider text-encre-2">{libelle}</h3>
                      <span className="text-[0.75rem] text-encre-3 tabular-nums">
                        {jalonsGroupe.length} jalon
                        {jalonsGroupe.length > 1 ? 's' : ''}
                        {!seulementAVerifier && jalonsGroupe.some((j) => j.aVerifier) && (
                          <span className="text-attention"> · {jalonsGroupe.filter((j) => j.aVerifier).length} à vérifier</span>
                        )}
                      </span>
                      {!seulementAVerifier && <ChevronDown size={15} className={`ml-auto text-encre-3 transition-transform ${ouvert ? 'rotate-180' : ''}`} aria-hidden />}
                    </button>
                    {ouvert && (
                      <ol className="relative mb-5 ml-1 space-y-5 border-l border-trait pl-5">
                        {jalonsGroupe.map((j) => (
                          <LigneJalon key={j.id} jalon={j} remplacer={remplacer} retirer={retirer} voirSujet={setSujet} />
                        ))}
                      </ol>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>
      )}

      {vue === 'presse' && (
        <div className="mt-6">
          {page.erreur && !page.donnees ? (
            <Erreur message={page.erreur} reessayer={page.recharger} />
          ) : (
            <div className="space-y-9 lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-start lg:gap-x-10 lg:space-y-0">
              {chaudes}
              <div className="space-y-9">
                <Rubrique icone={<Library size={13} />} titre="Analyses de fond · 90 jours">
                  {page.chargement && !page.donnees ? (
                    <Squelettes nombre={2} />
                  ) : analyses.length ? (
                    <ul className="space-y-3.5">
                      {analyses.map((a) => (
                        <LigneLecture key={a.id} article={a} />
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[0.88rem] text-encre-3">Rien des revues, think tanks et institutions suivis sur ce dossier depuis trois mois.</p>
                  )}
                </Rubrique>
                {favoris.length > 0 && (
                  <Rubrique icone={<Bookmark size={13} />} titre="Tes favoris">
                    <ul className="space-y-3.5">
                      {favoris.map((a) => (
                        <LigneLecture key={a.id} article={a} />
                      ))}
                    </ul>
                  </Rubrique>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {vue === 'fond' && (
        <div className="mt-6 space-y-9 lg:grid lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-start lg:gap-x-10 lg:space-y-0">
          <Rubrique icone={<Landmark size={13} />} titre="Le fond : acteurs, enjeux, histoire">
            {redactionFond ? (
              <p className="animate-pulse text-[0.9rem] text-encre-3">Gemini lit les analyses de fond et rassemble l’histoire du dossier (jusqu’à une minute)…</p>
            ) : fond ? (
              <>
                <FicheEnParties contenu={fond.contenu} toutOuvert />
                <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.72rem] text-encre-3">
                  <span>
                    D’après {fond.nbArticles} articles et la mémoire de Gemini (« mémoire » : à vérifier) · {fond.modele} · {depuis(fond.creeLe)}
                  </span>
                  {joursDepuis(fond.creeLe) >= JOURS_FRAICHEUR_FOND && <span className="font-semibold text-attention">à refaire</span>}
                  {droits.ecrire && (
                    <button className="flex items-center gap-1 hover:text-encre" onClick={faireLeFond} title="Refaire la fiche de fond">
                      <RotateCw size={11} /> Refaire
                    </button>
                  )}
                </p>
                <AvisIa type="fond" cle={cleAvis('fond', id, fond.creeLe)} detail={id} modele={fond.modele} contenu={fond.contenu} />
              </>
            ) : page.chargement ? (
              <Squelettes nombre={1} />
            ) : !droits.ecrire ? (
              <p className="text-[0.9rem] text-encre-3">Pas encore de fiche de fond : elle s’écrit d’office, un grand dossier à chaque collecte.</p>
            ) : (
              <button
                onClick={faireLeFond}
                className="flex w-full items-center gap-2 rounded-lg border border-dashed border-trait px-3 py-3 text-left text-[0.9rem] text-encre-2 hover:border-encre-3/50 hover:text-encre"
              >
                <Landmark size={16} className="shrink-0 text-accent" />
                <span className="min-w-0 flex-1">Construire le fond : acteurs (ce qu’ils veulent, lignes rouges, leviers), enjeux, N.B. historiques</span>
              </button>
            )}
          </Rubrique>

          <Rubrique icone={<Gauge size={13} />} titre="Risque pays">
            {page.erreur && !page.donnees ? (
              <Erreur message={page.erreur} reessayer={page.recharger} />
            ) : page.chargement && !page.donnees ? (
              <Squelettes nombre={1} />
            ) : (
              <RisquesPays
                compact
                enTete={zoneParId(id)?.pays ?? []}
                fiches={risques ?? page.donnees?.risques ?? []}
                changer={setRisques}
                vide="Aucune fiche pour les pays de ce dossier. Dépose la fiche risque pays (Bpifrance…) : « L’essentiel » et l’atelier confronteront l’actualité à cette évaluation."
              />
            )}
          </Rubrique>
        </div>
      )}

      {ajout && (
        <FeuilleJalon
          titre="Nouveau jalon"
          initial={VIDE}
          fermer={() => setAjout(false)}
          enregistrer={async (j) => {
            const r = await api.creerJalon(id, j);
            setJalons([r.jalon, ...(liste ?? [])].sort((a, b) => b.date.localeCompare(a.date)));
          }}
        />
      )}
      <Feuille ouverte={sujet !== null} fermer={() => setSujet(null)} titre="Suivi du sujet">
        {sujet && <SuiviSujet id={sujet} />}
      </Feuille>
    </div>
  );
}

/** Sous la fiche : à quelle lecture elle est confrontée, ou comment en rattacher une. */
function BandeauLecture({ lecture, fiche }: { lecture: Dossier[]; fiche: Essentiel | null }) {
  if (lecture.length === 0)
    return (
      <p className="mt-3 text-[0.78rem] leading-relaxed text-encre-3">
        Aucun de tes dossiers n’éclaire ce grand dossier.{' '}
        <Link href="/dossiers" className="font-semibold text-accent hover:underline">
          Rattaches-en un
        </Link>{' '}
        (thèse et indicateurs) : la fiche dira ce qui conforte, contredit ou fait vieillir ta lecture.
      </p>
    );
  const changee = fiche && lecture.some((d) => d.majLe > fiche.creeLe);
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.78rem] text-encre-3">
      <span>Confrontée à ta lecture :</span>
      {lecture.map((d) => (
        <Link key={d.id} href={`/dossiers/${d.id}`} className="font-semibold text-accent hover:underline">
          {d.titre}
          {d.indicateurs.length ? ` · ${d.indicateurs.length} indicateur${d.indicateurs.length > 1 ? 's' : ''}` : ''}
        </Link>
      ))}
      {lecture.every((d) => !d.these.trim()) && <span className="text-attention">thèse à formuler</span>}
      {changee && <span className="font-semibold text-attention">ta lecture a changé depuis : à refaire</span>}
    </p>
  );
}

function Onglet({ actif, onClick, children }: { actif: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-current={actif ? 'page' : undefined}
      className={`flex shrink-0 items-center gap-1.5 border-b-2 px-1.5 pt-1 sm:px-2.5 pb-2.5 text-[0.88rem] whitespace-nowrap transition-colors ${
        actif ? 'border-accent font-semibold text-encre' : 'border-transparent text-encre-2 hover:text-encre'
      }`}
    >
      {children}
    </button>
  );
}

/** Parties ouvertes d'office dans « L'essentiel » ; les autres se déplient. */
const PARTIES_OUVERTES = /où on en est|à surveiller/i;

/**
 * Une fiche Markdown découpée à ses titres « ## » : chaque partie se replie, les sources sont
 * regroupées en fin de puce. Sans titre, la fiche s'affiche d'un bloc.
 */
function FicheEnParties({ contenu, toutOuvert = false }: { contenu: string; toutOuvert?: boolean }) {
  const parties = contenu.split(/^##\s+/m);
  const avant = parties.shift()?.trim() ?? '';
  if (!parties.length) return <Markdown source={contenu} sourcesEnFin className="text-[0.94rem]" />;
  return (
    <div className="divide-y divide-trait/60">
      {avant && <Markdown source={avant} sourcesEnFin className="pb-3 text-[0.94rem]" />}
      {parties.map((p) => {
        const [titre = '', ...reste] = p.split('\n');
        return (
          <details key={titre} open={toutOuvert || PARTIES_OUVERTES.test(titre)} className="group py-1">
            <summary className="flex cursor-pointer list-none items-center gap-2 py-2.5 font-texte text-[1.04rem] font-semibold text-encre [&::-webkit-details-marker]:hidden">
              {titre.trim()}
              <ChevronDown size={15} className="ml-auto shrink-0 text-encre-3 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <Markdown source={reste.join('\n')} sourcesEnFin className="pb-2 text-[0.94rem]" />
          </details>
        );
      })}
    </div>
  );
}

function Rubrique({ icone, titre, className = '', children }: { icone: ReactNode; titre: string; className?: string; children: ReactNode }) {
  return (
    <section className={className}>
      <h2 className="mb-3 flex items-center gap-1.5 font-mono text-[0.7rem] font-semibold tracking-wider text-encre-3 uppercase">
        <span aria-hidden>{icone}</span> {titre}
      </h2>
      {children}
    </section>
  );
}

/** Une affaire de la semaine : un appui ouvre le suivi du sujet. */
function LigneAffaire({ article, ouvrir }: { article: Article; ouvrir: () => void }) {
  const s = article.sujet;
  return (
    <li>
      <button onClick={ouvrir} className="block w-full py-2.5 text-left hover:bg-surface-2/60 focus-visible:bg-surface-2/60">
        <span className="block font-texte text-[0.96rem] leading-snug text-encre">{titreLigne(article)}</span>
        {s?.dernierApport && <span className="mt-0.5 line-clamp-2 block text-[0.82rem] leading-relaxed text-encre-2">{s.dernierApport}</span>}
        <span className="mt-1 block text-[0.72rem] text-encre-3 tabular-nums">
          {s ? `${s.nbSources} sources · ${s.nbArticles} articles` : article.sourceNom}
          {s?.recents ? ` · ${s.recents} en 72 h` : ''} · {depuis(s?.fin ?? article.publieLe)}
        </span>
      </button>
    </li>
  );
}

/** Une lecture (analyse, favori) : lien vers l'original. */
function LigneLecture({ article }: { article: Article }) {
  return (
    <li>
      <div className="flex items-center gap-1.5 text-[0.72rem] text-encre-3">
        <span className="truncate font-semibold text-encre-2">{article.sourceNom}</span>
        {article.payant && <Lock size={11} aria-label="payant" />}
        <span aria-hidden>·</span>
        <span className="shrink-0">{libelleDate(article.publieLe.slice(0, 10))}</span>
        {article.payant && lienArchive(article.url) && (
          <a href={lienArchive(article.url)} target="_blank" rel="noopener noreferrer" className="ml-auto shrink-0 font-semibold text-accent hover:underline" title="Lire la version archivée (archive.ph)">
            archivé
          </a>
        )}
      </div>
      <a href={article.url} target="_blank" rel="noreferrer noopener" className="mt-0.5 block font-texte text-[0.96rem] leading-snug text-encre hover:underline">
        {article.titre}
      </a>
      {article.resume && <p className="mt-0.5 line-clamp-2 text-[0.82rem] leading-relaxed text-encre-3">{article.resume}</p>}
    </li>
  );
}

function Origine({ jalon }: { jalon: Jalon }) {
  const [texte, classe] =
    jalon.origine === 'veille'
      ? ['veille', 'bg-accent-doux text-accent']
      : jalon.origine === 'moh'
        ? ['toi', 'bg-surface-2 text-encre-2']
        : jalon.aVerifier
          ? [`${jalon.origine === 'presse' ? 'presse' : 'de mémoire'} · à vérifier`, 'border border-attention/60 text-attention']
          : [`${jalon.origine === 'presse' ? 'presse' : 'de mémoire'} · vérifié`, 'bg-surface-2 text-encre-2'];
  return <span className={`rounded px-1.5 py-px font-mono text-[0.62rem] font-semibold tracking-wide uppercase ${classe}`}>{texte}</span>;
}

function LigneJalon({ jalon, remplacer, retirer, voirSujet }: { jalon: Jalon; remplacer: (j: Jalon) => void; retirer: (id: string) => void; voirSujet: (id: string) => void }) {
  const { ecrire } = useDroits();
  const [edition, setEdition] = useState(false);

  async function valider() {
    try {
      remplacer(
        (
          await api.modifierJalon(jalon.id, {
            ...versEntrant(jalon),
            aVerifier: false,
          })
        ).jalon,
      );
    } catch (e) {
      signalerErreur(e);
    }
  }

  async function basculerMajeur() {
    try {
      remplacer(
        (
          await api.modifierJalon(jalon.id, {
            ...versEntrant(jalon),
            majeur: !jalon.majeur,
          })
        ).jalon,
      );
    } catch (e) {
      signalerErreur(e);
    }
  }

  async function supprimer() {
    if (!confirm(`Supprimer le jalon « ${jalon.texte} » ?`)) return;
    try {
      await api.supprimerJalon(jalon.id);
      retirer(jalon.id);
    } catch (e) {
      signalerErreur(e);
    }
  }

  return (
    <li className="group relative">
      <span
        aria-hidden
        className={`absolute top-[0.4rem] -left-[1.57rem] h-2.5 w-2.5 rounded-full border-2 border-fond ${jalon.aVerifier ? 'bg-attention' : jalon.origine === 'veille' ? 'bg-accent' : 'bg-encre-3'}`}
      />
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[0.72rem] font-semibold text-encre-2">{libelleDateJalon(jalon.date)}</span>
        <Origine jalon={jalon} />
        {ecrire ? (
          <button
            className={`cible-tactile ml-auto rounded p-0.5 ${jalon.majeur ? 'text-accent' : 'text-encre-3/60 hover:text-encre-2'}`}
            aria-pressed={jalon.majeur}
            title={jalon.majeur ? 'Grand moment : retirer' : 'Marquer comme grand moment'}
            onClick={basculerMajeur}
          >
            <Star size={15} fill={jalon.majeur ? 'currentColor' : 'none'} />
          </button>
        ) : (
          jalon.majeur && <Star size={15} fill="currentColor" className="ml-auto text-accent" aria-label="Grand moment" />
        )}
      </div>
      <p className={`mt-1 font-texte text-[1rem] leading-snug ${jalon.aVerifier ? 'text-encre-2' : 'text-encre'}`}>{jalon.texte}</p>
      {jalon.portee && <p className="mt-1 text-[0.86rem] leading-relaxed text-encre-3">{jalon.portee}</p>}
      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[0.78rem] text-encre-3 [@media(pointer:coarse)]:mt-0.5 [@media(pointer:coarse)]:gap-x-2 [@media(pointer:coarse)]:gap-y-0 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100">
        {jalon.aVerifier && ecrire && (
          <button className="cible-tactile flex items-center gap-1 font-semibold text-accent hover:underline" onClick={valider}>
            <Check size={14} /> Vérifié
          </button>
        )}
        {jalon.lien && (
          <a className="cible-tactile hover:text-encre hover:underline" href={jalon.lien} target="_blank" rel="noreferrer">
            Lire la source
          </a>
        )}
        {jalon.sujetId && jalon.sujetDisponible && (
          <button className="cible-tactile hover:text-encre hover:underline" onClick={() => voirSujet(jalon.sujetId as string)}>
            Voir le sujet
          </button>
        )}
        {ecrire && (
          <>
            <button className="cible-tactile flex items-center gap-1 hover:text-encre" onClick={() => setEdition(true)}>
              <Pencil size={13} /> Modifier
            </button>
            <button className="cible-tactile flex items-center gap-1 hover:text-panne" onClick={supprimer}>
              <Trash2 size={13} /> Supprimer
            </button>
          </>
        )}
      </div>
      {edition && (
        <FeuilleJalon
          titre="Modifier le jalon"
          initial={versEntrant(jalon)}
          fermer={() => setEdition(false)}
          enregistrer={async (j) => remplacer((await api.modifierJalon(jalon.id, j)).jalon)}
        />
      )}
    </li>
  );
}

const DATE_VALIDE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;

function FeuilleJalon({ titre, initial, fermer, enregistrer }: { titre: string; initial: JalonEntrant; fermer: () => void; enregistrer: (j: JalonEntrant) => Promise<void> }) {
  const [valeur, setValeur] = useState(initial);
  const [envoi, setEnvoi] = useState(false);
  const valide = DATE_VALIDE.test(valeur.date.trim()) && valeur.texte.trim().length >= 3;

  async function soumettre() {
    if (!valide) return;
    setEnvoi(true);
    try {
      await enregistrer({
        ...valeur,
        date: valeur.date.trim(),
        texte: valeur.texte.trim(),
        portee: valeur.portee.trim(),
      });
      fermer();
    } catch (e) {
      signalerErreur(e);
      setEnvoi(false);
    }
  }

  return (
    <Feuille
      ouverte
      fermer={fermer}
      titre={titre}
      pied={
        <button className="bouton bouton-plein w-full" disabled={!valide || envoi} onClick={soumettre}>
          Enregistrer
        </button>
      }
    >
      <div className="space-y-4">
        <label className="block">
          <span className="etiquette">Date</span>
          <input
            className="champ mt-1 font-mono"
            value={valeur.date}
            onChange={(e) => setValeur({ ...valeur, date: e.target.value })}
            placeholder="2022-02-24, 2022-02 ou 2022"
            inputMode="numeric"
            autoFocus
          />
          <span className="mt-1 block text-xs text-encre-3">À la précision connue, pas plus : l’année seule si c’est tout ce qui est sûr.</span>
        </label>
        <label className="block">
          <span className="etiquette">Le fait</span>
          <textarea
            className="champ mt-1 min-h-20 font-texte"
            maxLength={300}
            value={valeur.texte}
            onChange={(e) => setValeur({ ...valeur, texte: e.target.value })}
          />
        </label>
        <label className="block">
          <span className="etiquette">Ce que ça a changé (facultatif)</span>
          <input className="champ mt-1" maxLength={300} value={valeur.portee} onChange={(e) => setValeur({ ...valeur, portee: e.target.value })} />
        </label>
        <label className="flex items-center gap-3 py-1">
          <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={valeur.majeur} onChange={(e) => setValeur({ ...valeur, majeur: e.target.checked })} />
          <span className="text-[0.95rem]">Grand moment du dossier</span>
        </label>
        {initial.aVerifier && (
          <label className="flex items-center gap-3 py-1">
            <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={!valeur.aVerifier} onChange={(e) => setValeur({ ...valeur, aVerifier: !e.target.checked })} />
            <span className="text-[0.95rem]">Vérifié</span>
          </label>
        )}
      </div>
    </Feuille>
  );
}
