import type { DossierEntrant } from '@veille/shared';
import { FRONTS } from '@veille/shared/catalogue';
import { GRILLE_ANALYSE, MODELE_ETAT } from '@veille/shared/constantes';
import { FolderKanban, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { FeuilleNote } from '@/components/articles';
import { ListeArticles } from '@/components/ListeArticles';
import { EnTete, Erreur, EtatVide, Feuille, IndicateurEnregistrement, Squelettes } from '@/components/ui';
import { depuis } from '@/lib/dates';
import { useAutoEnregistrement, useChargement } from '@/lib/hooks';
import { api } from '@/services/api';
import type { Dossier } from '@/services/types';
import { signaler, signalerErreur } from '@/stores';

const versMotsCles = (texte: string) =>
  texte
    .split(/[,;\n]/)
    .map((m) => m.trim())
    .filter((m) => m.length >= 2)
    .slice(0, 30);

/** Un indicateur par ligne (8 au plus). */
const versIndicateurs = (texte: string) =>
  texte
    .split('\n')
    .map((l) => l.replace(/^[-•*]\s*/, '').trim().slice(0, 200))
    .filter((l) => l.length >= 3)
    .slice(0, 8);

/** Choix du grand dossier du catalogue que ce dossier éclaire. */
function ChoixFront({ valeur, changer }: { valeur: string | null; changer: (id: string | null) => void }) {
  return (
    <label className="block">
      <span className="etiquette">Grand dossier éclairé</span>
      <select className="champ mt-1" value={valeur ?? ''} onChange={(e) => changer(e.target.value || null)}>
        <option value="">Aucun</option>
        {FRONTS.map((f) => (
          <option key={f.id} value={f.id}>
            {f.libelle}
          </option>
        ))}
      </select>
      <span className="mt-1 block text-xs text-encre-3">Sa fiche « L’essentiel » confrontera l’actualité à ta thèse et suivra tes indicateurs.</span>
    </label>
  );
}

export function Dossiers() {
  const { donnees, chargement, erreur, recharger } = useChargement(() => api.dossiers(), []);
  const [creation, setCreation] = useState(false);
  const dossiers = donnees?.dossiers ?? [];

  return (
    <>
      <EnTete
        titre="Dossiers"
        sousTitre="Ce que tu suis, et ce que tu sais déjà."
        actions={
          <button className="bouton-icone text-accent" onClick={() => setCreation(true)} aria-label="Nouveau dossier">
            <Plus size={24} />
          </button>
        }
      />
      {chargement && !donnees ? (
        <Squelettes nombre={3} />
      ) : erreur ? (
        <Erreur message={erreur} reessayer={recharger} />
      ) : dossiers.length === 0 ? (
        <EtatVide icone={<FolderKanban size={36} strokeWidth={1.5} />} titre="Aucun dossier suivi">
          <p>
            Un dossier = un sujet que tu suis (ex. « Sahel », « détroit de Taïwan »), des mots-clés pour repérer les articles, et un état des lieux en
            quelques lignes : ce que tu sais déjà. Le briefing s’en sert pour ne te donner que le nouveau.
          </p>
          <button className="bouton bouton-plein mt-5" onClick={() => setCreation(true)}>
            Créer un premier dossier
          </button>
        </EtatVide>
      ) : (
        <ul className="space-y-3">
          {dossiers.map((d) => (
            <li key={d.id}>
              <Link href={`/dossiers/${d.id}`} className={`block rounded-2xl border border-trait/70 bg-surface p-4 shadow-carte ${d.actif ? '' : 'opacity-60'}`}>
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="font-texte text-lg font-semibold">{d.titre}</h2>
                  <span className="shrink-0 text-xs text-encre-3">{d.actif ? `mis à jour ${depuis(d.majLe)}` : 'en pause'}</span>
                </div>
                {d.etat ? (
                  <p className="mt-1 line-clamp-2 font-texte text-[0.94rem] text-encre-2">{d.etat}</p>
                ) : (
                  <p className="mt-1 text-sm text-attention">État des lieux à rédiger</p>
                )}
                {d.actif && !d.these.trim() && <p className="mt-1 text-xs text-attention">Thèse à formuler</p>}
                <p className="mt-2 truncate text-xs text-encre-3">{d.motsCles.join(' · ')}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {creation && <FeuilleDossier fermer={() => setCreation(false)} surEnregistrement={recharger} />}
    </>
  );
}

function FeuilleDossier({ fermer, surEnregistrement }: { fermer: () => void; surEnregistrement: () => void }) {
  const [titre, setTitre] = useState('');
  const [motsCles, setMotsCles] = useState('');
  const [etat, setEtat] = useState(MODELE_ETAT);
  const [frontId, setFrontId] = useState<string | null>(null);
  const [, aller] = useLocation();

  async function creer() {
    try {
      const { dossier } = await api.creerDossier({ titre: titre.trim(), motsCles: versMotsCles(motsCles), etat, actif: true, frontId });
      surEnregistrement();
      fermer();
      aller(`/dossiers/${dossier.id}`);
    } catch (e) {
      signalerErreur(e);
    }
  }

  return (
    <Feuille
      ouverte
      fermer={fermer}
      titre="Nouveau dossier"
      pied={
        <button className="bouton bouton-plein w-full" disabled={!titre.trim() || versMotsCles(motsCles).length === 0} onClick={creer}>
          Créer le dossier
        </button>
      }
    >
      <label className="block">
        <span className="etiquette">Titre</span>
        <input className="champ mt-1" value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Ex. Mer Rouge et Bab el-Mandeb" />
      </label>
      <label className="mt-4 block">
        <span className="etiquette">Mots-clés (séparés par des virgules)</span>
        <input className="champ mt-1" value={motsCles} onChange={(e) => setMotsCles(e.target.value)} placeholder="houthis, mer Rouge, Bab el-Mandeb, Red Sea" />
        <span className="mt-1 block text-xs text-encre-3">Français et anglais. Insensible aux accents. Un article correspond s’il contient au moins un mot-clé.</span>
      </label>
      <label className="mt-4 block">
        <span className="etiquette">Ce que tu sais déjà</span>
        <textarea
          className="champ mt-1 min-h-32 font-texte"
          value={etat}
          onChange={(e) => setEtat(e.target.value)}
          placeholder="Ta lecture actuelle en quelques lignes : acteurs, équilibre, ce que tu surveilles. Tu pourras la compléter plus tard."
        />
        <span className="mt-1 block text-xs text-encre-3">Ta thèse et tes indicateurs se remplissent ensuite, dans l’onglet « État des lieux ».</span>
      </label>
      <div className="mt-4">
        <ChoixFront valeur={frontId} changer={setFrontId} />
      </div>
    </Feuille>
  );
}

export function DossierPage({ id }: { id: string }) {
  const { donnees, chargement, erreur, recharger } = useChargement(() => api.dossier(id), [id]);
  const [onglet, setOnglet] = useState<'fil' | 'etat' | 'notes'>('fil');
  if (chargement && !donnees) return <Squelettes />;
  if (erreur || !donnees) return <Erreur message={erreur ?? 'Introuvable'} reessayer={recharger} />;
  const d = donnees.dossier;

  return (
    <>
      <EnTete titre={d.titre} retour="/dossiers" sousTitre={d.motsCles.join(' · ')} />
      <div role="tablist" className="mb-4 flex gap-1 rounded-xl bg-surface-2 p-1">
        {(
          [
            ['fil', 'Articles'],
            ['etat', 'État des lieux'],
            ['notes', 'Notes'],
          ] as const
        ).map(([cle, libelle]) => (
          <button
            key={cle}
            role="tab"
            aria-selected={onglet === cle}
            onClick={() => setOnglet(cle)}
            className="h-10 flex-1 rounded-lg text-sm font-semibold text-encre-2 aria-selected:bg-surface aria-selected:text-encre aria-selected:shadow-carte"
          >
            {libelle}
          </button>
        ))}
      </div>
      {onglet === 'fil' && <ListeArticles filtres={{ dossier: d.id }} />}
      {onglet === 'etat' && <EditionDossier dossier={d} />}
      {onglet === 'notes' && <NotesDossier dossierId={d.id} />}
    </>
  );
}

function EditionDossier({ dossier }: { dossier: Dossier }) {
  const [valeur, setValeur] = useState<DossierEntrant>({
    titre: dossier.titre,
    etat: dossier.etat,
    motsCles: dossier.motsCles,
    actif: dossier.actif,
    these: dossier.these,
    indicateurs: dossier.indicateurs,
    frontId: dossier.frontId,
  });
  const [motsCles, setMotsCles] = useState(dossier.motsCles.join(', '));
  const [indicateurs, setIndicateurs] = useState(dossier.indicateurs.join('\n'));
  const [titre, setTitre] = useState(dossier.titre);
  const etat =useAutoEnregistrement(valeur, (v) => api.modifierDossier(dossier.id, v));
  const [, aller] = useLocation();

  async function supprimer() {
    if (!confirm(`Supprimer le dossier « ${dossier.titre} » ? Ses notes sont conservées dans le carnet.`)) return;
    try {
      await api.supprimerDossier(dossier.id);
      signaler('Dossier supprimé');
      aller('/dossiers');
    } catch (e) {
      signalerErreur(e);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="etiquette">Ce que tu sais déjà</span>
        <IndicateurEnregistrement etat={etat} />
      </div>
      <textarea
        className="champ min-h-72 font-texte text-[1.02rem] leading-relaxed"
        value={valeur.etat}
        onChange={(e) => setValeur({ ...valeur, etat: e.target.value })}
        placeholder="Acteurs, rapports de force, ta lecture, ce que tu surveilles. Le briefing ne te redira pas ce qui est ici."
      />
      {!valeur.etat.trim() && (
        <button className="bouton bouton-discret w-full" onClick={() => setValeur({ ...valeur, etat: MODELE_ETAT })}>
          Partir du modèle
        </button>
      )}
      <details className="rounded-xl border border-trait/70 bg-surface-2/50 px-4 py-3">
        <summary className="cursor-pointer text-sm font-semibold text-encre-2">La grille : ne rien oublier</summary>
        <ul className="mt-2 space-y-1.5 text-sm text-encre-2">
          {GRILLE_ANALYSE.map((g) => (
            <li key={g.id}>
              <span className="font-semibold text-encre">{g.libelle}.</span> {g.question}
            </li>
          ))}
        </ul>
      </details>
      <label className="block">
        <span className="etiquette">Ta thèse</span>
        <textarea
          className="champ mt-1 min-h-24 font-texte leading-relaxed"
          value={valeur.these}
          onChange={(e) => setValeur({ ...valeur, these: e.target.value.slice(0, 2000) })}
          placeholder="Ta lecture provisoire, en 2 à 5 lignes. « L’essentiel » du grand dossier dira ce qui la conforte, la contredit ou l’a fait vieillir."
        />
      </label>
      <label className="block">
        <span className="etiquette">Ce qui te ferait changer d’avis</span>
        <textarea
          className="champ mt-1 min-h-24 font-texte leading-relaxed"
          value={indicateurs}
          onChange={(e) => {
            setIndicateurs(e.target.value);
            setValeur({ ...valeur, indicateurs: versIndicateurs(e.target.value) });
          }}
          placeholder={'Un indicateur observable par ligne (8 au plus), ex. :\nLa Russie accepte une force européenne au sol\nLe Congrès bloque la prochaine tranche d’aide'}
        />
        <span className="mt-1 block text-xs text-encre-3">Le briefing les signale d’un ⚑ quand un fait du jour les touche.</span>
      </label>
      <ChoixFront valeur={valeur.frontId} changer={(frontId) => setValeur({ ...valeur, frontId })} />
      <label className="block">
        <span className="etiquette">Titre</span>
        <input
          className="champ mt-1"
          value={titre}
          onChange={(e) => {
            setTitre(e.target.value);
            if (e.target.value.trim()) setValeur({ ...valeur, titre: e.target.value.trim() });
          }}
        />
      </label>
      <label className="block">
        <span className="etiquette">Mots-clés</span>
        <input
          className="champ mt-1"
          value={motsCles}
          onChange={(e) => {
            setMotsCles(e.target.value);
            const liste = versMotsCles(e.target.value);
            if (liste.length) setValeur({ ...valeur, motsCles: liste });
          }}
        />
      </label>
      <label className="flex items-center gap-3 py-2">
        <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={valeur.actif} onChange={(e) => setValeur({ ...valeur, actif: e.target.checked })} />
        <span className="text-[0.95rem]">Suivi actif (inclus dans le briefing)</span>
      </label>
      <button className="bouton text-panne" onClick={supprimer}>
        <Trash2 size={17} /> Supprimer le dossier
      </button>
    </div>
  );
}

function NotesDossier({ dossierId }: { dossierId: string }) {
  const { donnees, recharger } = useChargement(() => api.notes({ dossier: dossierId }), [dossierId]);
  const [ajout, setAjout] = useState(false);
  return (
    <>
      <button className="bouton bouton-discret mb-4 w-full" onClick={() => setAjout(true)}>
        <Plus size={18} /> Ajouter une note
      </button>
      <ListeNotes notes={donnees?.notes ?? []} />
      {ajout && <FeuilleNote dossierId={dossierId} fermer={() => setAjout(false)} surCreation={recharger} />}
    </>
  );
}

export function ListeNotes({ notes, surSuppression }: { notes: import('@/services/types').Note[]; surSuppression?: (id: string) => void }) {
  if (notes.length === 0) return <p className="py-6 text-center text-sm text-encre-3">Aucune note.</p>;
  return (
    <ul className="space-y-3">
      {notes.map((n) => (
        <li key={n.id} className="rounded-2xl border border-trait/70 bg-surface p-4">
          <p className="font-texte leading-relaxed whitespace-pre-wrap">{n.texte}</p>
          <div className="mt-2 flex items-center gap-2 text-xs text-encre-3">
            <span>{depuis(n.creeLe)}</span>
            {n.origine === 'mcp' && <span className="rounded bg-accent-doux px-1.5 py-0.5 font-semibold text-accent">MCP</span>}
            {n.articleIds.length > 0 && <span>· {n.articleIds.length} article(s)</span>}
            {surSuppression && (
              <button className="ml-auto text-encre-3 hover:text-panne" onClick={() => surSuppression(n.id)} aria-label="Supprimer la note">
                <Trash2 size={15} />
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
