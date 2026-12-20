/** Carte d'article et actions associées (favori, note, ajout à une pièce). */
import { LIBELLES_REGIONS, lienArchive, type Region } from '@veille/shared/constantes';
import { Archive, Bookmark, ExternalLink, FilePlus2, Globe, Languages, Layers, Lock, NotebookPen, Plus } from 'lucide-react';
import { useState } from 'react';
import { heureDe, joursDepuis } from '@/lib/dates';
import { useChargement } from '@/lib/hooks';
import { basculerTraduction, useTraduits } from '@/lib/traduction';
import { api } from '@/services/api';
import type { Article } from '@/services/types';
import { signaler, signalerErreur, useDroits } from '@/stores';
import { SuiviSujet, titreLigne } from './Sujet';
import { TexteArticle } from './TexteArticle';
import { Feuille } from './ui';

export function CarteArticle({ article, surChangement, compacte = false }: { article: Article; surChangement?: (a: Article) => void; compacte?: boolean }) {
  const [favori, setFavori] = useState(article.favori);
  const { ecrire } = useDroits();
  const [feuille, setFeuille] = useState<'lecture' | 'note' | 'piece' | 'sujet' | null>(null);
  // Le titre d'un sujet et son « neuf » sont déjà en français : on ne traduit que l'article seul.
  const traduits = useTraduits([article.sujet ? undefined : article.id]);
  const traduction = article.sujet ? undefined : traduits.de(article.id);

  async function basculerFavori() {
    const nouveau = !favori;
    setFavori(nouveau);
    try {
      await api.favori(article.id, nouveau);
      surChangement?.({ ...article, favori: nouveau });
    } catch (e) {
      setFavori(!nouveau);
      signalerErreur(e);
    }
  }

  const archive = article.payant ? lienArchive(article.url) : undefined;
  const regions = article.regions.slice(0, 1).map((r) => LIBELLES_REGIONS[r as Region] ?? r);

  return (
    <article className="group relative rounded-2xl border border-trait/70 bg-surface px-4 pt-3.5 pb-2 shadow-carte transition-colors">
      <div className="mb-1.5 flex items-center gap-2 text-[0.78rem] text-encre-3">
        <span className="truncate font-semibold text-encre-2">{article.sourceNom}</span>
        <span aria-hidden>·</span>
        <time dateTime={article.publieLe} className="shrink-0 tabular-nums">
          {heureDe(article.publieLe)}
        </time>
        {article.payant && (
          <span className="flex shrink-0 items-center gap-0.5" title="Source payante : seul un extrait est conservé">
            <Lock size={11} aria-hidden /> abonné
          </span>
        )}
      </div>
      {/* Toucher la carte ouvre l'article dans l'appli (traduction, archive, original), pas la page de la source. */}
      <button
        type="button"
        onClick={() => setFeuille(article.sujet ? 'sujet' : 'lecture')}
        className="block w-full text-left after:absolute after:inset-0 after:rounded-2xl after:content-['']"
      >
        <h3 className="font-texte text-[1.06rem] leading-snug font-semibold tracking-[-0.005em] text-encre">{traduction?.titre ?? titreLigne(article)}</h3>
      </button>
      {article.sujet?.dernierApport ? (
        <p className="mt-1.5 line-clamp-3 text-[0.92rem] leading-relaxed text-encre-2">
          <span className="font-mono text-[0.68rem] font-semibold tracking-wider text-accent uppercase">Neuf </span>
          {article.sujet.dernierApport}
        </p>
      ) : (
        !compacte && article.resume && <p className="mt-1.5 line-clamp-3 text-[0.92rem] leading-relaxed text-encre-2">{traduction?.resume || article.resume}</p>
      )}
      <div className="relative z-10 mt-1 flex items-center justify-between">
        <div className="flex min-w-0 gap-1.5 overflow-hidden">
          {article.sujet && (
            <button
              onClick={() => setFeuille('sujet')}
              className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-surface-2 px-2.5 text-[0.78rem] font-medium text-encre-2"
              aria-label={`Voir le suivi : ${article.sujet.nbArticles} articles de ${article.sujet.nbSources} sources`}
            >
              <Layers size={14} aria-hidden /> {article.sujet.nbSources > 1 ? `${article.sujet.nbSources} sources` : `${article.sujet.nbArticles} articles`}
              {joursDepuis(article.sujet.debut) > 0 && <span className="text-encre-3">· {joursDepuis(article.sujet.debut)} j</span>}
            </button>
          )}
          {!article.sujet && regions.map((r) => (
            <span key={r} className="truncate rounded-md bg-surface-2 px-1.5 py-0.5 text-[0.72rem] text-encre-2">
              {r}
            </span>
          ))}
        </div>
        <div className="-mr-2 flex shrink-0">
          {archive && (
            <a
              href={archive}
              target="_blank"
              rel="noopener noreferrer"
              className="bouton-icone text-accent"
              aria-label="Lire la version archivée (archive.ph)"
              title="Lire la version archivée (archive.ph)"
            >
              <Archive size={19} />
            </a>
          )}
          <button
            className={`bouton-icone ${traduits.actif ? 'text-accent' : ''}`}
            onClick={basculerTraduction}
            aria-pressed={traduits.actif}
            aria-label={traduits.actif ? 'Revenir aux titres originaux' : 'Traduire en français'}
            title={traduits.actif ? 'Traduction active (tout le fil)' : 'Traduire en français'}
          >
            <Languages size={19} />
          </button>
          {ecrire && (
            <>
              <button className="bouton-icone" onClick={() => setFeuille('note')} aria-label="Noter une idée sur cet article" title="Noter une idée">
                <NotebookPen size={19} />
              </button>
              <button className="bouton-icone" onClick={() => setFeuille('piece')} aria-label="Ajouter à une analyse" title="Ajouter à une analyse">
                <FilePlus2 size={19} />
              </button>
              <button
                className={`bouton-icone ${favori ? 'text-accent' : ''}`}
                onClick={basculerFavori}
                aria-pressed={favori}
                aria-label={favori ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                title="Favori"
              >
                <Bookmark size={19} fill={favori ? 'currentColor' : 'none'} />
              </button>
            </>
          )}
        </div>
      </div>
      {feuille === 'lecture' && (
        <FeuilleLecture article={{ ...article, favori }} fermer={() => setFeuille(null)} basculerFavori={basculerFavori} action={(f) => setFeuille(f)} />
      )}
      {feuille === 'note' && <FeuilleNote articles={[article]} fermer={() => setFeuille(null)} />}
      {feuille === 'piece' && <FeuilleAjoutPiece article={article} fermer={() => setFeuille(null)} />}
      {feuille === 'sujet' && article.sujet && <FeuilleSujet id={article.sujet.id} courant={article.id} titre={titreLigne(article)} fermer={() => setFeuille(null)} />}
    </article>
  );
}

/** La page de la source traduite en français par Google, ouverte par le navigateur (rien ne passe par l'outil). */
export function lienTraduit(url: string): string {
  return `https://translate.google.com/translate?sl=auto&tl=fr&u=${encodeURIComponent(url)}`;
}

/** L'article sur téléphone : titre et chapô (traduits au besoin), puis les façons de le lire. */
function FeuilleLecture({
  article,
  fermer,
  basculerFavori,
  action,
}: {
  article: Article;
  fermer: () => void;
  basculerFavori: () => Promise<void>;
  action: (f: 'note' | 'piece') => void;
}) {
  const { ecrire } = useDroits();
  const traduits = useTraduits([article.id]);
  const traduction = traduits.de(article.id);
  const archive = article.payant ? lienArchive(article.url) : undefined;
  const date = new Date(article.publieLe).toLocaleString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Paris',
  });
  const ouvrir = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');
  const ligne = 'flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[0.92rem] hover:bg-surface-2';

  return (
    <Feuille ouverte fermer={fermer} titre={article.sourceNom}>
      <p className="text-[0.8rem] text-encre-3">
        {date}
        {article.payant && (
          <>
            {' · '}
            <Lock size={10} className="inline" aria-hidden /> abonné
          </>
        )}
      </p>
      <h3 className="mt-2 font-texte text-[1.25rem] leading-snug font-semibold tracking-[-0.01em]">{traduction?.titre ?? article.titre}</h3>
      {article.resume ? (
        <p className="mt-3 font-texte text-[1rem] leading-relaxed text-encre-2">{traduction?.resume || article.resume}</p>
      ) : (
        <p className="mt-3 text-sm text-encre-3">Pas de chapô dans le flux.</p>
      )}
      {traduction && (
        <p className="mt-2 text-[0.8rem] leading-snug text-encre-3">
          <span className="font-mono text-[0.66rem] font-semibold tracking-wider text-accent uppercase">Traduit · original </span>
          {article.titre}
        </p>
      )}
      {traduits.attente && <p className="mt-2 font-mono text-[0.68rem] text-encre-3">TRADUCTION…</p>}

      <div className="-mx-3 mt-4 border-t border-trait pt-2">
        <button className={`${ligne} ${traduits.actif ? 'text-accent' : 'text-encre'}`} onClick={basculerTraduction} aria-pressed={traduits.actif}>
          <Languages size={19} /> {traduits.actif ? 'Revenir à l’original' : 'Traduire le titre et le chapô'}
        </button>
        <button className={`${ligne} text-encre`} onClick={() => ouvrir(lienTraduit(article.url))}>
          <Globe size={19} /> Lire l’article traduit (Google)
        </button>
        <button className={`${ligne} text-encre`} onClick={() => ouvrir(article.url)}>
          <ExternalLink size={19} /> Lire l’original
        </button>
        {archive && (
          <button className={`${ligne} text-encre`} onClick={() => ouvrir(archive)}>
            <Archive size={19} /> Lire la version archivée
          </button>
        )}
        {ecrire && (
          <>
            <button className={`${ligne} ${article.favori ? 'text-accent' : 'text-encre'}`} onClick={() => void basculerFavori()} aria-pressed={article.favori}>
              <Bookmark size={19} fill={article.favori ? 'currentColor' : 'none'} /> {article.favori ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            </button>
            <button className={`${ligne} text-encre`} onClick={() => action('note')}>
              <NotebookPen size={19} /> Noter une idée
            </button>
            <button className={`${ligne} text-encre`} onClick={() => action('piece')}>
              <FilePlus2 size={19} /> Ajouter à une analyse
            </button>
          </>
        )}
      </div>
      <TexteArticle article={article} />
    </Feuille>
  );
}

/** Le suivi d'un sujet sur téléphone : ce que chaque article a apporté, et les sujets liés. */
function FeuilleSujet({ id, courant, titre, fermer }: { id: string; courant: string; titre: string; fermer: () => void }) {
  return (
    <Feuille ouverte fermer={fermer} titre={titre}>
      <SuiviSujet id={id} courant={courant} />
    </Feuille>
  );
}

/** Saisie rapide d'une note, rattachée à des articles et, au choix, à un dossier. */
export function FeuilleNote({
  articles = [],
  dossierId = null,
  pieceId = null,
  fermer,
  surCreation,
}: {
  articles?: Article[];
  dossierId?: string | null;
  pieceId?: string | null;
  fermer: () => void;
  surCreation?: () => void;
}) {
  const [texte, setTexte] = useState('');
  const [dossier, setDossier] = useState<string>(dossierId ?? '');
  const [envoi, setEnvoi] = useState(false);
  const { donnees } = useChargement(() => api.dossiers(), []);

  async function enregistrer() {
    if (!texte.trim()) return;
    setEnvoi(true);
    try {
      await api.creerNote({
        texte: texte.trim(),
        articleIds: articles.map((a) => a.id),
        dossierId: dossier || null,
        pieceId,
      });
      signaler('Note enregistrée');
      surCreation?.();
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
      titre="Nouvelle note"
      pied={
        <button className="bouton bouton-plein w-full" disabled={!texte.trim() || envoi} onClick={enregistrer}>
          Enregistrer la note
        </button>
      }
    >
      {articles.length > 0 && (
        <p className="mb-3 line-clamp-2 border-l-2 border-accent pl-3 font-texte text-sm text-encre-2">{articles.map((a) => a.titre).join(' · ')}</p>
      )}
      <textarea
        className="champ min-h-36 resize-y font-texte leading-relaxed"
        placeholder="Idée, intuition, objection, piste à creuser…"
        value={texte}
        onChange={(e) => setTexte(e.target.value)}
      />
      {!pieceId && (
        <label className="mt-3 block">
          <span className="etiquette">Dossier</span>
          <select className="champ mt-1" value={dossier} onChange={(e) => setDossier(e.target.value)}>
            <option value="">Aucun</option>
            {donnees?.dossiers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.titre}
              </option>
            ))}
          </select>
        </label>
      )}
    </Feuille>
  );
}

/** Ajoute un article à une pièce existante ou en crée une. */
export function FeuilleAjoutPiece({ article, fermer }: { article: Article; fermer: () => void }) {
  const { donnees, chargement } = useChargement(() => api.pieces(), []);
  const [titre, setTitre] = useState('');
  const pieces = (donnees?.pieces ?? []).filter((p) => p.statut !== 'publie');

  async function ajouter(id: string) {
    try {
      const { piece } = await api.piece(id);
      if (!piece.articleIds.includes(article.id)) {
        await api.modifierPiece(id, {
          ...piece,
          articleIds: [...piece.articleIds, article.id].slice(-40),
        });
      }
      signaler(`Ajouté à « ${piece.titre} »`);
      fermer();
    } catch (e) {
      signalerErreur(e);
    }
  }

  async function creer() {
    if (!titre.trim()) return;
    try {
      await api.creerPiece({ titre: titre.trim(), articleIds: [article.id] });
      signaler('Analyse créée dans l’atelier');
      fermer();
    } catch (e) {
      signalerErreur(e);
    }
  }

  return (
    <Feuille ouverte fermer={fermer} titre="Ajouter à une analyse">
      <form
        className="mb-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void creer();
        }}
      >
        <input className="champ" placeholder="Nouvelle analyse : titre provisoire" value={titre} onChange={(e) => setTitre(e.target.value)} />
        <button className="bouton bouton-plein shrink-0 px-3" disabled={!titre.trim()} aria-label="Créer">
          <Plus size={20} />
        </button>
      </form>
      {chargement ? (
        <p className="text-sm text-encre-3">Chargement…</p>
      ) : pieces.length === 0 ? (
        <p className="text-sm text-encre-3">Aucune analyse en cours.</p>
      ) : (
        <ul className="divide-y divide-trait">
          {pieces.map((p) => (
            <li key={p.id}>
              <button className="flex w-full items-center justify-between gap-3 py-3 text-left" onClick={() => void ajouter(p.id)}>
                <span className="font-texte font-semibold">{p.titre}</span>
                <span className="shrink-0 text-xs text-encre-3">{p.articleIds.length} art.</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Feuille>
  );
}
