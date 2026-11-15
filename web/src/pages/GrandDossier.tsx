/**
 * Un grand dossier en cours (Ukraine, Soudan…) et sa chronologie vivante.
 *
 * Trois origines de jalons : repérés chaque jour par la veille (rattachés à un sujet), saisis
 * à la main, ou proposés de mémoire par Gemini, sans accès au web : ceux-là restent « à
 * vérifier » tant qu'il ne les a pas validés.
 */
import type { JalonEntrant } from '@veille/shared';
import { frontParId } from '@veille/shared/catalogue';
import { Check, Crosshair, History, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLocation } from 'wouter';
import { SuiviSujet } from '@/components/Sujet';
import { EnTete, Erreur, EtatVide, Feuille, Squelettes } from '@/components/ui';
import { useRaccourcis } from '@/lib/clavier';
import { libelleDateJalon } from '@/lib/dates';
import { useChargement } from '@/lib/hooks';
import { api } from '@/services/api';
import type { Jalon } from '@/services/types';
import { signaler, signalerErreur, useCatalogue, useInterface } from '@/stores';

const VIDE: JalonEntrant = { date: '', texte: '', portee: '', aVerifier: false };

export function GrandDossier({ id }: { id: string }) {
  const front = frontParId(id);
  const [, aller] = useLocation();
  const { donnees, chargement, erreur, recharger } = useChargement(() => api.jalons(id), [id]);
  const [jalons, setJalons] = useState<Jalon[] | null>(null);
  const liste = jalons ?? donnees?.jalons ?? null;
  const [ajout, setAjout] = useState(false);
  const [proposition, setProposition] = useState(false);
  const [sujet, setSujet] = useState<string | null>(null);
  const [seulementAVerifier, setSeulementAVerifier] = useState(false);
  const libre = useInterface((s) => s.panneau === null) && !ajout && !sujet;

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

  const remplacer = (j: Jalon) => setJalons((liste ?? []).map((x) => (x.id === j.id ? j : x)));
  const retirer = (jid: string) => setJalons((liste ?? []).filter((x) => x.id !== jid));

  useRaccourcis([
    { touches: 'n', actif: libre, action: () => setAjout(true) },
    { touches: 'c', actif: libre, action: versArticles },
  ]);

  const aVerifier = liste?.filter((j) => j.aVerifier).length ?? 0;
  const parAnnee = useMemo(() => {
    const groupes = new Map<string, Jalon[]>();
    for (const j of liste ?? []) {
      if (seulementAVerifier && !j.aVerifier) continue;
      const annee = j.date.slice(0, 4);
      groupes.set(annee, [...(groupes.get(annee) ?? []), j]);
    }
    return [...groupes];
  }, [liste, seulementAVerifier]);

  if (!front) return <Erreur message="Grand dossier inconnu." />;

  return (
    <div className="mx-auto max-w-3xl pb-10">
      <EnTete
        titre={front.libelle}
        retour="/"
        sousTitre={`depuis ${front.depuis}${liste ? ` · ${liste.length} jalon${liste.length > 1 ? 's' : ''}` : ''}`}
        actions={
          <button className="bouton bouton-discret h-9 px-3 text-sm" onClick={versArticles} title="Articles du dossier (c)">
            <Crosshair size={16} /> Articles
          </button>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <button className="bouton bouton-plein h-9 px-3 text-sm" onClick={() => setAjout(true)} title="Ajouter un jalon (n)">
          <Plus size={16} /> Ajouter un jalon
        </button>
        <button className="bouton bouton-discret h-9 px-3 text-sm" onClick={proposer} disabled={proposition}>
          <Sparkles size={16} /> {proposition ? 'Gemini cherche… (jusqu’à une minute)' : 'Proposer les jalons antérieurs'}
        </button>
        {aVerifier > 0 && (
          <button
            className={`puce ml-auto ${seulementAVerifier ? 'border-attention text-encre' : ''}`}
            aria-pressed={seulementAVerifier}
            onClick={() => setSeulementAVerifier((v) => !v)}
          >
            {aVerifier} à vérifier
          </button>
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
        <div className="space-y-7">
          {parAnnee.map(([annee, jalonsAnnee]) => (
            <section key={annee}>
              <h2 className="mb-3 font-mono text-[0.78rem] font-semibold tracking-wider text-encre-3">{annee}</h2>
              <ol className="relative space-y-5 border-l border-trait pl-5">
                {jalonsAnnee.map((j) => (
                  <LigneJalon key={j.id} jalon={j} remplacer={remplacer} retirer={retirer} voirSujet={setSujet} />
                ))}
              </ol>
            </section>
          ))}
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
      <Feuille ouverte={sujet !== null} fermer={() => setSujet(null)} titre="Le sujet à l’origine du jalon">
        {sujet && <SuiviSujet id={sujet} />}
      </Feuille>
    </div>
  );
}

function Origine({ jalon }: { jalon: Jalon }) {
  const [texte, classe] =
    jalon.origine === 'veille'
      ? ['veille', 'bg-accent-doux text-accent']
      : jalon.origine === 'moh'
        ? ['toi', 'bg-surface-2 text-encre-2']
        : jalon.aVerifier
          ? ['de mémoire · à vérifier', 'border border-attention/60 text-attention']
          : ['de mémoire · vérifié', 'bg-surface-2 text-encre-2'];
  return <span className={`rounded px-1.5 py-px font-mono text-[0.62rem] font-semibold tracking-wide uppercase ${classe}`}>{texte}</span>;
}

function LigneJalon({ jalon, remplacer, retirer, voirSujet }: { jalon: Jalon; remplacer: (j: Jalon) => void; retirer: (id: string) => void; voirSujet: (id: string) => void }) {
  const [edition, setEdition] = useState(false);

  async function valider() {
    try {
      remplacer((await api.modifierJalon(jalon.id, { date: jalon.date, texte: jalon.texte, portee: jalon.portee, aVerifier: false })).jalon);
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
      </div>
      <p className={`mt-1 font-texte text-[1rem] leading-snug ${jalon.aVerifier ? 'text-encre-2' : 'text-encre'}`}>{jalon.texte}</p>
      {jalon.portee && <p className="mt-1 text-[0.86rem] leading-relaxed text-encre-3">{jalon.portee}</p>}
      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[0.78rem] text-encre-3 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100">
        {jalon.aVerifier && (
          <button className="flex items-center gap-1 font-semibold text-accent hover:underline" onClick={valider}>
            <Check size={14} /> Vérifié
          </button>
        )}
        {jalon.sujetId && jalon.sujetDisponible && (
          <button className="hover:text-encre hover:underline" onClick={() => voirSujet(jalon.sujetId as string)}>
            Voir le sujet
          </button>
        )}
        <button className="flex items-center gap-1 hover:text-encre" onClick={() => setEdition(true)}>
          <Pencil size={13} /> Modifier
        </button>
        <button className="flex items-center gap-1 hover:text-panne" onClick={supprimer}>
          <Trash2 size={13} /> Supprimer
        </button>
      </div>
      {edition && (
        <FeuilleJalon
          titre="Modifier le jalon"
          initial={{ date: jalon.date, texte: jalon.texte, portee: jalon.portee, aVerifier: jalon.aVerifier }}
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
      await enregistrer({ ...valeur, date: valeur.date.trim(), texte: valeur.texte.trim(), portee: valeur.portee.trim() });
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
            onKeyDown={(e) => e.key === 'Enter' && (e.metaKey || e.ctrlKey) && void soumettre()}
          />
        </label>
        <label className="block">
          <span className="etiquette">Ce que ça a changé (facultatif)</span>
          <input className="champ mt-1" maxLength={300} value={valeur.portee} onChange={(e) => setValeur({ ...valeur, portee: e.target.value })} />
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
