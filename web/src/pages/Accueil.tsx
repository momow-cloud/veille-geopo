/**
 * Écran d'accueil : des blocs calmes pour aller droit à ce qu'on veut.
 * Briefing, affaires chaudes, fil du jour ; puis régions, thèmes, dossiers ; puis le reste.
 * Un bloc de région ou de thème ouvre le fil déjà filtré.
 */
import { FRONTS } from '@veille/shared/catalogue';
import { LIBELLES_REGIONS, LIBELLES_THEMES, REGIONS, THEMES } from '@veille/shared/constantes';
import {
  Activity,
  ArrowRight,
  CalendarRange,
  Crosshair,
  Hourglass,
  FileText,
  Flame,
  FolderKanban,
  Globe,
  KeyRound,
  LogOut,
  Newspaper,
  NotebookPen,
  PenLine,
  Users,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { depuis } from '@/lib/dates';
import { accrocheBriefing } from '@/lib/markdown';
import { api, type EtatGeneral, type VueFil } from '@/services/api';
import type { Article, Briefing } from '@/services/types';
import { useDroits, useFiltres, useSession } from '@/stores';
import { useDeconnexion } from '@/components/Compte';
import { titreLigne } from '@/components/Sujet';

export function Accueil() {
  const [, aller] = useLocation();
  const filtres = useFiltres();
  const [etat, setEtat] = useState<EtatGeneral | null>(null);
  const [briefing, setBriefing] = useState<Briefing | null | undefined>(undefined);
  const [chaudes, setChaudes] = useState<Article[] | null>(null);
  const [comptesFronts, setComptesFronts] = useState<Record<string, number> | null>(null);
  const [jalons, setJalons] = useState<Record<string, number>>({});
  const droits = useDroits();
  const nom = useSession((s) => s.compte?.nom);
  const seDeconnecter = useDeconnexion();

  useEffect(() => {
    api.etat().then(setEtat, () => {});
    api.briefing().then((r) => setBriefing(r.briefing), () => setBriefing(null));
    api.articles({ vue: 'moment' }).then((r) => setChaudes(r.articles.slice(0, 3)), () => setChaudes([]));
    api.comptesCatalogue(FRONTS.map((c) => ({ id: c.id, mots: c.mots }))).then((r) => setComptesFronts(r.comptes), () => setComptesFronts({}));
    api.comptesJalons().then((r) => setJalons(r.comptes), () => {});
  }, []);

  /** Ouvre un grand dossier : sa chronologie, et de là ses articles. */
  const versFront = (id: string) => aller(`/grands-dossiers/${id}`);

  // Les plus actifs cette semaine d'abord ; ordre du catalogue tant que les comptes manquent.
  const fronts = [...FRONTS].sort((a, b) => (comptesFronts?.[b.id] ?? 0) - (comptesFronts?.[a.id] ?? 0));

  /** Ouvre le fil sur une vue, filtres remis à zéro puis ceux demandés. */
  function versFil(vue: VueFil, f: { regions?: string[]; themes?: string[] } = {}) {
    filtres.reinitialiser();
    filtres.modifier({ vue, ...f });
    aller('/fil');
  }

  const aujourdHui = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Europe/Paris',
  });
  const briefingPret = Boolean(etat?.briefingDuJour);

  return (
    <div className="py-6 lg:py-10">
      <header className="mb-6 lg:mb-8">
        <p className="text-sm text-encre-3 first-letter:uppercase">{aujourdHui}</p>
        <h1 className="mt-1 font-texte text-[1.75rem] leading-tight font-semibold tracking-[-0.01em] lg:text-[2.1rem]">Où veux-tu aller ?</h1>
        {etat && (
          <p className="mt-2 text-sm text-encre-2">
            {etat.articles24h} articles en 24 h · dernière collecte {depuis(etat.derniereCollecte)}
          </p>
        )}
      </header>

      {/* Les trois portes principales */}
      <div className="grid gap-3 lg:grid-cols-3 lg:gap-4">
        <Bloc href="/briefing" icone={<FileText size={20} />} titre="Briefing" misEnAvant>
          {briefing === undefined ? (
            <Attente />
          ) : briefing ? (
            <>
              <p className={`text-[0.8rem] font-medium ${briefingPret ? 'text-ok' : 'text-encre-3'}`}>{briefingPret ? 'Prêt pour aujourd’hui' : `Dernier : ${depuis(briefing.creeLe)}`}</p>
              <p className="mt-1.5 line-clamp-4 font-texte text-[0.95rem] leading-relaxed text-encre-2">{accrocheBriefing(briefing.contenu)}</p>
            </>
          ) : (
            <p className="text-sm text-encre-3">Pas encore de briefing.</p>
          )}
        </Bloc>

        <Bloc onClick={() => versFil('moment')} icone={<Flame size={20} />} titre="À chaud">
          {chaudes === null ? (
            <Attente />
          ) : chaudes.length ? (
            <ul className="space-y-2">
              {chaudes.map((a) => (
                <li key={a.id} className="line-clamp-2 text-[0.9rem] leading-snug text-encre-2">
                  {titreLigne(a)}
                  {a.sujet && <span className="ml-1.5 text-[0.75rem] text-encre-3">{a.sujet.nbSources} sources</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-encre-3">Aucune affaire en cours.</p>
          )}
        </Bloc>

        <Bloc onClick={() => versFil('jour')} icone={<Newspaper size={20} />} titre="Le fil du jour">
          <p className="font-texte text-[2rem] leading-none font-semibold tabular-nums">{etat?.articles24h ?? '…'}</p>
          <p className="mt-1.5 text-sm text-encre-3">articles parus ces dernières 24 h</p>
        </Bloc>
      </div>

      <Rubrique
        titre="Grands dossiers en cours"
        aide="classés par activité sur 7 jours"
        icone={<Hourglass size={16} />}
        lien={
          <Link href="/carte" className="bouton bouton-discret ml-auto shrink-0 text-[0.88rem]">
            <Globe size={16} /> Carte
          </Link>
        }
      >
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {fronts.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => versFront(c.id)}
              className="flex min-h-16 items-center justify-between gap-3 rounded-xl border border-trait/70 bg-surface px-4 py-3 text-left transition-colors hover:border-encre-3/40 hover:bg-surface-2/40 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <span className="min-w-0">
                <span className="block text-[0.92rem] leading-snug font-medium text-encre">{c.libelle}</span>
                <span className="mt-0.5 block text-[0.78rem] text-encre-3">
                  depuis {c.depuis}
                  {jalons[c.id] ? ` · ${jalons[c.id]} jalon${(jalons[c.id] ?? 0) > 1 ? 's' : ''}` : ''}
                </span>
              </span>
              {comptesFronts && (
                <span className={`shrink-0 text-right text-[0.8rem] tabular-nums ${comptesFronts[c.id] ? 'text-encre-2' : 'text-encre-3/60'}`} title="Articles des 7 derniers jours">
                  {comptesFronts[c.id] ?? 0}
                  <span className="block text-[0.68rem] text-encre-3">7 j</span>
                </span>
              )}
            </button>
          ))}
        </div>
      </Rubrique>

      <Rubrique titre="Régions du monde">
        <Grille>
          {REGIONS.map((r) => (
            <Tuile key={r} libelle={LIBELLES_REGIONS[r]} compte={etat?.regions24h[r]} onClick={() => versFil('jour', { regions: [r] })} />
          ))}
        </Grille>
      </Rubrique>

      <Rubrique titre="Thèmes">
        <Grille>
          {THEMES.map((t) => (
            <Tuile key={t} libelle={LIBELLES_THEMES[t]} compte={etat?.themes24h[t]} onClick={() => versFil('jour', { themes: [t] })} />
          ))}
        </Grille>
      </Rubrique>

      {etat && etat.dossiers.length > 0 && (
        <Rubrique titre="Mes dossiers">
          <Grille>
            {etat.dossiers.map((d) => (
              <Tuile key={d.id} libelle={d.titre} compte={d.nouveaux24h} href={`/dossiers/${d.id}`} />
            ))}
          </Grille>
        </Rubrique>
      )}

      <Rubrique titre="Aussi">
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-7">
          {droits.ecrire && <Raccourci href="/dossiers" icone={<FolderKanban size={18} />} libelle="Dossiers" />}
          <Raccourci href="/catalogue" icone={<Crosshair size={18} />} libelle="Catalogue" />
          <Raccourci href="/carte" icone={<Globe size={18} />} libelle="Carte" />
          <Raccourci href="/semaine" icone={<CalendarRange size={18} />} libelle="Semaine" />
          {droits.ecrire && (
            <>
              <Raccourci href="/atelier" icone={<PenLine size={18} />} libelle="Atelier" />
              <Raccourci href="/atelier/carnet" icone={<NotebookPen size={18} />} libelle="Carnet" />
              <Raccourci href="/autres" icone={<Users size={18} />} libelle="Les autres" />
              <Raccourci href="/sources" icone={<Activity size={18} />} libelle="Sources" />
            </>
          )}
          {droits.admin && <Raccourci href="/comptes" icone={<KeyRound size={18} />} libelle="Comptes" />}
        </div>
      </Rubrique>

      {/* Sur téléphone, la coquille n'a pas de colonne : la déconnexion est ici. */}
      <p className="flex items-center justify-between gap-3 border-t border-trait pt-4 text-sm text-encre-3 lg:hidden">
        <span className="truncate">{nom ? `Connecté : ${nom}${droits.visiteur ? ' (lecture)' : ''}` : ''}</span>
        <button type="button" className="bouton bouton-discret shrink-0" onClick={seDeconnecter}>
          <LogOut size={16} /> Se déconnecter
        </button>
      </p>
    </div>
  );
}

const CLASSE_BLOC =
  'group flex w-full lg:min-h-40 flex-col rounded-2xl border border-trait/70 bg-surface p-5 text-left shadow-carte transition-colors hover:border-encre-3/40 hover:bg-surface-2/40 focus-visible:outline-2 focus-visible:outline-accent';

function Bloc({
  href,
  onClick,
  icone,
  titre,
  children,
  misEnAvant = false,
}: {
  href?: string;
  onClick?: () => void;
  icone: ReactNode;
  titre: string;
  children: ReactNode;
  misEnAvant?: boolean;
}) {
  const contenu = (
    <>
      <div className="mb-3 flex items-center gap-2.5">
        <span className={`grid h-9 w-9 place-items-center rounded-xl ${misEnAvant ? 'bg-accent-doux text-accent' : 'bg-surface-2 text-encre-2'}`}>{icone}</span>
        <h2 className="text-[1.05rem] font-semibold">{titre}</h2>
        <ArrowRight size={16} className="ml-auto text-encre-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </div>
      <div className="flex-1">{children}</div>
    </>
  );
  return href ? (
    <Link href={href} className={CLASSE_BLOC}>
      {contenu}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={CLASSE_BLOC}>
      {contenu}
    </button>
  );
}

/** `lien` : une action posée à droite du titre (ex. ouvrir la carte des grands dossiers). */
function Rubrique({ titre, aide, icone, lien, children }: { titre: string; aide?: string; icone?: ReactNode; lien?: ReactNode; children: ReactNode }) {
  const entete = (
    <h2 className="flex flex-wrap items-center gap-x-2 text-[0.95rem] font-semibold text-encre-2">
      {icone && <span className="text-accent">{icone}</span>}
      {titre}
      {aide && <span className="text-[0.8rem] font-normal text-encre-3">· {aide}</span>}
    </h2>
  );
  return (
    <section className="mt-8 lg:mt-10">
      {lien ? (
        <div className="mb-3 flex items-center gap-3">
          {entete}
          {lien}
        </div>
      ) : (
        <div className="mb-3">{entete}</div>
      )}
      {children}
    </section>
  );
}

const Grille = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">{children}</div>;

function Tuile({ libelle, compte, href, onClick }: { libelle: string; compte: number | undefined; href?: string; onClick?: () => void }) {
  const classe =
    'flex min-h-16 items-center justify-between gap-2 rounded-xl border border-trait/70 bg-surface px-4 py-3 text-left transition-colors hover:border-encre-3/40 hover:bg-surface-2/40 focus-visible:outline-2 focus-visible:outline-accent';
  const contenu = (
    <>
      <span className="text-[0.92rem] leading-snug font-medium text-encre">{libelle}</span>
      {compte !== undefined && (
        <span className={`shrink-0 text-[0.8rem] tabular-nums ${compte > 0 ? 'text-encre-2' : 'text-encre-3/60'}`} title="Articles des dernières 24 h">
          {compte}
        </span>
      )}
    </>
  );
  return href ? (
    <Link href={href} className={classe}>
      {contenu}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={classe}>
      {contenu}
    </button>
  );
}

function Raccourci({ href, icone, libelle }: { href: string; icone: ReactNode; libelle: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[0.9rem] text-encre-2 transition-colors hover:bg-surface-2 hover:text-encre">
      <span className="text-encre-3">{icone}</span>
      {libelle}
    </Link>
  );
}

const Attente = () => <div className="h-16 animate-pulse rounded-lg bg-surface-2/60" />;
