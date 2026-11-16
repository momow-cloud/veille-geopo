import type { PieceEntrante } from '@veille/shared';
import { ACTIONS_ATELIER, LIBELLES_ACTIONS, STATUTS_PIECE, lienArchive, type ActionAtelier, type StatutPiece } from '@veille/shared/constantes';
import { Archive, Check, ClipboardCopy, Download, ExternalLink, Loader2, Lock, PenLine, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { AvisIa, cleAvis } from '@/components/AvisIa';
import { FeuilleNote } from '@/components/articles';
import { EnTete, Erreur, EtatVide, Feuille, IndicateurEnregistrement, Markdown, Squelettes } from '@/components/ui';
import { cleDuJour, depuis } from '@/lib/dates';
import { nomFichier, pieceEnMarkdown, telecharger } from '@/lib/exportMarkdown';
import { useAutoEnregistrement, useChargement } from '@/lib/hooks';
import { calculerRythme } from '@/lib/rythme';
import { api } from '@/services/api';
import type { DetailPiece, Piece, SortieIa } from '@/services/types';
import { signaler, signalerErreur } from '@/stores';
import { ListeNotes } from './Dossiers';

const LIBELLES_STATUTS: Record<StatutPiece, string> = { idee: 'Idée', plan: 'Plan', redaction: 'Rédaction', publie: 'Publié' };

function Segments({ actif }: { actif: 'analyses' | 'carnet' }) {
  return (
    <div className="mb-4 flex gap-1 rounded-xl bg-surface-2 p-1">
      {(
        [
          ['analyses', 'Analyses', '/atelier'],
          ['carnet', 'Carnet de notes', '/atelier/carnet'],
        ] as const
      ).map(([cle, libelle, href]) => (
        <Link
          key={cle}
          href={href}
          aria-current={actif === cle ? 'page' : undefined}
          className="flex h-10 flex-1 items-center justify-center rounded-lg text-sm font-semibold text-encre-2 aria-[current=page]:bg-surface aria-[current=page]:text-encre aria-[current=page]:shadow-carte"
        >
          {libelle}
        </Link>
      ))}
    </div>
  );
}

export function Atelier() {
  const { donnees, chargement, erreur, recharger } = useChargement(() => api.pieces(), []);
  const [creation, setCreation] = useState(false);
  const pieces = donnees?.pieces ?? [];

  return (
    <>
      <EnTete
        titre="Atelier"
        actions={
          <button className="bouton-icone text-accent" onClick={() => setCreation(true)} aria-label="Nouvelle analyse">
            <Plus size={24} />
          </button>
        }
      />
      <Segments actif="analyses" />
      {chargement && !donnees ? (
        <Squelettes nombre={3} />
      ) : erreur ? (
        <Erreur message={erreur} reessayer={recharger} />
      ) : pieces.length === 0 ? (
        <EtatVide icone={<PenLine size={36} strokeWidth={1.5} />} titre="Aucune analyse en cours">
          Depuis le fil, ajoute un article à une analyse (icône ⊕), ou crée-en une ici. Tu y rassembles articles, notes, thèse et brouillon ; l’IA
          t’aide à éprouver le raisonnement, pas à l’écrire.
        </EtatVide>
      ) : (
        <div className="space-y-6">
          <Rythme pieces={pieces} />
          {STATUTS_PIECE.map((statut) => {
            const liste = pieces.filter((p) => p.statut === statut);
            if (statut === 'publie') liste.sort((a, b) => (b.publieLe ?? '').localeCompare(a.publieLe ?? ''));
            if (liste.length === 0) return null;
            return (
              <section key={statut}>
                <h2 className="etiquette mb-2">
                  {LIBELLES_STATUTS[statut]} · {liste.length}
                </h2>
                <ul className="space-y-2">
                  {liste.map((p) => (
                    <li key={p.id} className="relative">
                      <Link href={`/atelier/${p.id}`} className="block rounded-2xl border border-trait/70 bg-surface p-4 shadow-carte">
                        <h3 className={`font-texte text-[1.06rem] font-semibold ${p.lien ? 'pr-10' : ''}`}>{p.titre}</h3>
                        {p.these && <p className="mt-1 line-clamp-2 font-texte text-sm text-encre-2">{p.these}</p>}
                        <p className="mt-2 text-xs text-encre-3">
                          {p.statut === 'publie' && p.publieLe ? `Publiée le ${jourCourt(p.publieLe)} · ` : ''}
                          {p.articleIds.length} article(s) · {compterMots(p.brouillon)} mots · {depuis(p.majLe)}
                        </p>
                      </Link>
                      {p.lien && (
                        <a
                          href={p.lien}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="bouton-icone absolute top-2 right-2 h-9 w-9 text-encre-3 hover:text-accent"
                          aria-label={`Ouvrir « ${p.titre} » en ligne`}
                          title="Ouvrir la version publiée"
                        >
                          <ExternalLink size={16} />
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      {creation && <FeuilleNouvellePiece fermer={() => setCreation(false)} />}
    </>
  );
}

const formatJourCourt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
/** « 2026-11-12 » → « 12 nov. » */
const jourCourt = (jour: string) => formatJourCourt.format(new Date(`${jour}T12:00:00Z`));

/**
 * Rythme de publication sur douze semaines. Objectif implicite : une analyse par semaine.
 * Si rien n'est sorti cette semaine, rappelle la pièce la plus avancée.
 */
function Rythme({ pieces }: { pieces: Piece[] }) {
  const r = calculerRythme(
    pieces.filter((p) => p.statut === 'publie').map((p) => p.publieLe),
    cleDuJour(new Date()),
  );
  const prochaine =
    pieces.find((p) => p.statut === 'redaction') ?? pieces.find((p) => p.statut === 'plan') ?? pieces.find((p) => p.statut === 'idee');
  const max = Math.max(1, ...r.semaines.map((s) => s.nb));

  return (
    <section aria-labelledby="titre-rythme" className="rounded-2xl border border-trait/70 bg-surface p-4 shadow-carte">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="titre-rythme" className="etiquette">
          Rythme · une analyse par semaine
        </h2>
        <p className="text-xs text-encre-3 tabular-nums">
          {r.derniere === null ? 'Rien de publié encore' : `Dernière ${r.joursDepuis === 0 ? 'aujourd’hui' : `il y a ${r.joursDepuis} j`}`}
          {' · '}30 j : {r.sur30j}
        </p>
      </div>

      <ol className="mt-3 flex items-end gap-1" aria-label="Publications par semaine, douze dernières semaines">
        {r.semaines.map((s, i) => {
          const courante = i === r.semaines.length - 1;
          const libelle = `${courante ? 'Cette semaine' : `Semaine du ${jourCourt(s.lundi)}`} : ${s.nb} publiée${s.nb > 1 ? 's' : ''}`;
          return (
            <li key={s.lundi} className="flex-1" title={libelle}>
              <span className="sr-only">{libelle}</span>
              <span
                aria-hidden
                className={`block h-7 rounded-[5px] ${s.nb > 0 ? 'bg-accent' : 'bg-surface-2'} ${courante ? 'outline-2 outline-offset-1 outline-dashed outline-encre-3/50' : ''}`}
                style={s.nb > 0 ? { opacity: 0.55 + 0.45 * (s.nb / max) } : undefined}
              />
            </li>
          );
        })}
      </ol>

      <p className="mt-3 text-sm text-encre-2">
        {r.serie > 0 ? (
          <>
            <strong className="font-semibold text-encre tabular-nums">{r.serie}</strong> semaine{r.serie > 1 ? 's' : ''} d’affilée.{' '}
          </>
        ) : null}
        {r.semaineFaite ? (
          'Cette semaine est tenue.'
        ) : prochaine ? (
          <>
            Rien de publié cette semaine. Au plus près :{' '}
            <Link href={`/atelier/${prochaine.id}`} className="font-semibold text-accent underline-offset-2 hover:underline">
              {prochaine.titre}
            </Link>{' '}
            <span className="text-encre-3">({LIBELLES_STATUTS[prochaine.statut].toLowerCase()})</span>
          </>
        ) : (
          'Rien de publié cette semaine, et aucune analyse en cours.'
        )}
      </p>
      {!r.semaineFaite && (
        <Link href="/semaine" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-accent underline-offset-2 hover:underline">
          Chercher un angle dans la lecture de la semaine <span aria-hidden>→</span>
        </Link>
      )}
    </section>
  );
}

function FeuilleNouvellePiece({ fermer }: { fermer: () => void }) {
  const [titre, setTitre] = useState('');
  const [, aller] = useLocation();
  async function creer() {
    try {
      const { piece } = await api.creerPiece({ titre: titre.trim() });
      fermer();
      aller(`/atelier/${piece.id}`);
    } catch (e) {
      signalerErreur(e);
    }
  }
  return (
    <Feuille
      ouverte
      fermer={fermer}
      titre="Nouvelle analyse"
      pied={
        <button className="bouton bouton-plein w-full" disabled={!titre.trim()} onClick={creer}>
          Créer
        </button>
      }
    >
      <input
        className="champ font-texte text-lg"
        placeholder="Titre provisoire"
        value={titre}
        onChange={(e) => setTitre(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && titre.trim() && void creer()}
      />
    </Feuille>
  );
}

export function Carnet() {
  const { donnees, chargement, erreur, recharger, setDonnees } = useChargement(() => api.notes(), []);
  const [ajout, setAjout] = useState(false);

  async function supprimer(id: string) {
    if (!confirm('Supprimer cette note ?')) return;
    try {
      await api.supprimerNote(id);
      setDonnees((d) => (d ? { notes: d.notes.filter((n) => n.id !== id) } : d));
    } catch (e) {
      signalerErreur(e);
    }
  }

  return (
    <>
      <EnTete
        titre="Atelier"
        actions={
          <button className="bouton-icone text-accent" onClick={() => setAjout(true)} aria-label="Nouvelle note">
            <Plus size={24} />
          </button>
        }
      />
      <Segments actif="carnet" />
      {chargement && !donnees ? <Squelettes nombre={3} /> : erreur ? <Erreur message={erreur} reessayer={recharger} /> : <ListeNotes notes={donnees?.notes ?? []} surSuppression={supprimer} />}
      {ajout && <FeuilleNote fermer={() => setAjout(false)} surCreation={recharger} />}
    </>
  );
}

const compterMots = (texte: string) => (texte.trim() ? texte.trim().split(/\s+/).length : 0);

export function PiecePage({ id }: { id: string }) {
  const { donnees, chargement, erreur, recharger } = useChargement(() => api.piece(id), [id]);
  if (chargement && !donnees) return <Squelettes />;
  if (erreur || !donnees) return <Erreur message={erreur ?? 'Introuvable'} reessayer={recharger} />;
  return <EditeurPiece key={donnees.piece.id} detail={donnees} recharger={recharger} />;
}

function EditeurPiece({ detail, recharger }: { detail: DetailPiece; recharger: () => void }) {
  const { piece } = detail;
  const [valeur, setValeur] = useState<PieceEntrante>({
    titre: piece.titre,
    these: piece.these,
    statut: piece.statut,
    articleIds: piece.articleIds,
    brouillon: piece.brouillon,
    publieLe: piece.publieLe,
    lien: piece.lien,
  });
  // Le lien n'est envoyé que s'il est valide (ou vide) : pas d'erreur d'enregistrement en cours de frappe.
  const [lienSaisi, setLienSaisi] = useState(piece.lien);
  const lienValide = lienSaisi.trim() === '' || /^https?:\/\/[^\s/]+\.[^\s]+$/.test(lienSaisi.trim());
  const [articles, setArticles] = useState(detail.articles);
  const [sorties, setSorties] = useState<SortieIa[]>(detail.ia);
  const [enCours, setEnCours] = useState<ActionAtelier | null>(null);
  const [ajoutNote, setAjoutNote] = useState(false);
  const [, aller] = useLocation();
  const etat = useAutoEnregistrement(valeur, (v) => api.modifierPiece(piece.id, { ...v, titre: v.titre.trim() || piece.titre }));
  const modifier = (m: Partial<PieceEntrante>) => setValeur((v) => ({ ...v, ...m }));

  async function demander(action: ActionAtelier) {
    setEnCours(action);
    try {
      const { sortie } = await api.ia(piece.id, action);
      setSorties((s) => [sortie, ...s]);
    } catch (e) {
      signalerErreur(e);
    } finally {
      setEnCours(null);
    }
  }

  function retirerArticle(articleId: string) {
    setArticles((a) => a.filter((x) => x.id !== articleId));
    modifier({ articleIds: valeur.articleIds.filter((x) => x !== articleId) });
  }

  const markdown = () => pieceEnMarkdown({ ...piece, ...valeur }, articles, detail.notes);

  async function copier() {
    try {
      await navigator.clipboard.writeText(markdown());
      signaler('Markdown copié');
    } catch {
      signalerErreur(new Error('Copie impossible dans ce navigateur : utilise le téléchargement.'));
    }
  }

  async function supprimer() {
    if (!confirm(`Supprimer « ${valeur.titre} » ? Les notes rattachées restent dans le carnet.`)) return;
    try {
      await api.supprimerPiece(piece.id);
      aller('/atelier');
    } catch (e) {
      signalerErreur(e);
    }
  }

  return (
    <>
      <EnTete titre={valeur.titre || 'Sans titre'} retour="/atelier" sousTitre={<IndicateurEnregistrement etat={etat} />} />

      <div className="defilement-sans-barre -mx-4 mb-5 flex gap-2 overflow-x-auto px-4" role="radiogroup" aria-label="Avancement">
        {STATUTS_PIECE.map((s, i) => {
          const atteint = STATUTS_PIECE.indexOf(valeur.statut) >= i;
          return (
            <button
              key={s}
              role="radio"
              aria-checked={valeur.statut === s}
              className="puce"
              aria-pressed={atteint}
              onClick={() => modifier({ statut: s, publieLe: s === 'publie' ? (valeur.publieLe ?? cleDuJour(new Date())) : null })}
            >
              {atteint && <Check size={14} />} {LIBELLES_STATUTS[s]}
            </button>
          );
        })}
      </div>

      {valeur.statut === 'publie' && (
        <div className="mb-6 grid gap-3 rounded-2xl border border-trait/70 bg-surface p-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
          <label className="block">
            <span className="etiquette">Publiée le</span>
            <input
              type="date"
              className="champ mt-1 tabular-nums"
              value={valeur.publieLe ?? ''}
              max={cleDuJour(new Date())}
              onChange={(e) => e.target.value && modifier({ publieLe: e.target.value })}
            />
          </label>
          <label className="block">
            <span className="etiquette">Lien de la version publiée</span>
            <input
              type="url"
              inputMode="url"
              className="champ mt-1"
              placeholder="https://…"
              value={lienSaisi}
              aria-invalid={!lienValide}
              onChange={(e) => {
                const v = e.target.value;
                setLienSaisi(v);
                if (v.trim() === '' || /^https?:\/\/[^\s/]+\.[^\s]+$/.test(v.trim())) modifier({ lien: v.trim() });
              }}
            />
            {!lienValide && <span className="mt-1 block text-xs text-panne">Adresse complète attendue (https://…) : pas encore enregistrée.</span>}
          </label>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <label className="block">
            <span className="etiquette">Titre</span>
            <input className="champ mt-1 font-texte text-lg font-semibold" value={valeur.titre} onChange={(e) => modifier({ titre: e.target.value })} />
          </label>
          <label className="block">
            <span className="etiquette">Thèse (provisoire)</span>
            <textarea
              className="champ mt-1 min-h-24 font-texte leading-relaxed"
              value={valeur.these}
              onChange={(e) => modifier({ these: e.target.value })}
              placeholder="Ce que tu veux démontrer, en une ou deux phrases. L’IA s’en sert pour te contredire."
            />
          </label>
          <label className="block">
            <span className="flex items-baseline justify-between">
              <span className="etiquette">Brouillon</span>
              <span className="text-xs text-encre-3 tabular-nums">{compterMots(valeur.brouillon)} mots</span>
            </span>
            <textarea
              className="champ mt-1 min-h-[55dvh] font-texte text-[1.05rem] leading-[1.7]"
              value={valeur.brouillon}
              onChange={(e) => modifier({ brouillon: e.target.value })}
              placeholder="Ton texte. Markdown accepté (## titres, - listes, **gras**). Enregistrement automatique."
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className="bouton bouton-discret" onClick={copier}>
              <ClipboardCopy size={17} /> Copier en Markdown
            </button>
            <button className="bouton bouton-discret" onClick={() => telecharger(nomFichier(valeur.titre), markdown())}>
              <Download size={17} /> Télécharger .md
            </button>
            <button className="bouton ml-auto text-panne" onClick={supprimer}>
              <Trash2 size={17} /> Supprimer
            </button>
          </div>
        </div>

        <aside className="space-y-7">
          <section>
            <h2 className="etiquette mb-2 flex items-center gap-1.5">
              <Sparkles size={14} /> Mettre à l’épreuve
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {ACTIONS_ATELIER.map((a) => (
                <button key={a} className="bouton bouton-discret h-auto min-h-12 px-3 py-2 text-left text-[0.86rem] leading-tight" disabled={enCours !== null} onClick={() => void demander(a)}>
                  {enCours === a ? <Loader2 size={16} className="shrink-0 animate-spin" /> : null}
                  {LIBELLES_ACTIONS[a]}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-encre-3">Utilise ta thèse, tes notes, ton brouillon et les articles ci-dessous. Gemini, palier gratuit : quelques dizaines d’appels par jour.</p>
            <div className="mt-3 space-y-3">
              {sorties.map((s, i) => (
                <SortieCarte key={s.id} sortie={s} ouverte={i === 0} />
              ))}
            </div>
          </section>

          <section>
            <h2 className="etiquette mb-2">Articles · {articles.length}</h2>
            {articles.length === 0 ? (
              <p className="text-sm text-encre-3">Ajoute des articles depuis le fil (icône ⊕).</p>
            ) : (
              <ul className="divide-y divide-trait rounded-2xl border border-trait/70 bg-surface">
                {articles.map((a) => (
                  <li key={a.id} className="flex items-start gap-2 py-2.5 pr-1 pl-3.5">
                    <a href={a.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1">
                      <span className="block text-[0.74rem] font-semibold text-encre-3">
                        {a.sourceNom} {a.payant && <Lock size={10} className="inline" />}
                      </span>
                      <span className="block font-texte text-[0.92rem] leading-snug">{a.titre}</span>
                    </a>
                    {a.payant && lienArchive(a.url) && (
                      <a href={lienArchive(a.url)} target="_blank" rel="noopener noreferrer" className="bouton-icone h-9 w-9 shrink-0 text-accent" aria-label="Lire la version archivée (archive.ph)" title="Lire la version archivée (archive.ph)">
                        <Archive size={16} />
                      </a>
                    )}
                    <button className="bouton-icone h-9 w-9 shrink-0" onClick={() => retirerArticle(a.id)} aria-label="Retirer l’article">
                      <X size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="etiquette">Notes · {detail.notes.length}</h2>
              <button className="text-sm font-semibold text-accent" onClick={() => setAjoutNote(true)}>
                + Note
              </button>
            </div>
            <ListeNotes notes={detail.notes} />
          </section>
        </aside>
      </div>

      {ajoutNote && <FeuilleNote pieceId={piece.id} articles={[]} fermer={() => setAjoutNote(false)} surCreation={recharger} />}
    </>
  );
}

function SortieCarte({ sortie, ouverte }: { sortie: SortieIa; ouverte: boolean }) {
  return (
    <details open={ouverte} className="group rounded-2xl border border-trait/70 bg-surface">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3">
        <span className="text-sm font-semibold">{LIBELLES_ACTIONS[sortie.action] ?? sortie.action}</span>
        <span className="text-xs text-encre-3">{depuis(sortie.creeLe)}</span>
      </summary>
      <div className="border-t border-trait px-4 pt-3 pb-4">
        <Markdown source={sortie.contenu} className="text-[0.95rem]" />
        <p className="mt-3 text-[0.7rem] text-encre-3">{sortie.modele}</p>
        <AvisIa type="atelier" cle={cleAvis('atelier', sortie.id)} detail={sortie.action} modele={sortie.modele} contenu={sortie.contenu} />
      </div>
    </details>
  );
}
