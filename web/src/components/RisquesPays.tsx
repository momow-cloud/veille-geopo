/**
 * Fiches de risque pays : MOH dépose le PDF qu'il a téléchargé (Bpifrance…), Gemini en tire les
 * notes, la date et quelques points reformulés. Le PDF n'est pas gardé.
 */
import { ageFiche, JOURS_FICHE_ANCIENNE, moisFiche, TAILLE_MAX_PDF, type FicheRisque } from '@veille/shared/constantes';
import { ChevronDown, ExternalLink, FileUp, RotateCw, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Feuille } from '@/components/ui';
import { cleDuJour, libelleDateJalon } from '@/lib/dates';
import { api } from '@/services/api';
import { signaler, signalerErreur, useDroits } from '@/stores';

/** Contenu base64 d'un fichier (sans le préfixe data:). */
function lireBase64(fichier: File): Promise<string> {
  return new Promise((resoudre, rejeter) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resoudre(String(lecteur.result).replace(/^data:[^,]*,/, ''));
    lecteur.onerror = () => rejeter(new Error('Lecture du fichier impossible.'));
    lecteur.readAsDataURL(fichier);
  });
}

const libelleDateFiche = (d: string) => (d ? libelleDateJalon(d) : 'date inconnue');

/**
 * Liste des fiches et bouton de dépôt. `changer` reçoit la liste à jour après un dépôt ou une
 * suppression ; `vide` s'affiche quand il n'y a encore aucune fiche.
 *
 * `compact` : une ligne par pays (notes, ancienneté), qu'un appui déplie ; les pays de `enTete`
 * (le théâtre d'un grand dossier) passent devant, dépliés d'office, les voisins suivent.
 */
export function RisquesPays({
  fiches,
  changer,
  vide,
  compact = false,
  enTete = [],
}: {
  fiches: FicheRisque[];
  changer: (fiches: FicheRisque[]) => void;
  vide?: string;
  compact?: boolean;
  enTete?: string[];
}) {
  const [depot, setDepot] = useState(false);
  const { ecrire } = useDroits();
  // Dépôt en série : chaque fiche s'ajoute à la liste la plus récente, pas à celle du premier rendu.
  const courant = useRef(fiches);
  courant.current = fiches;

  function ajouter(f: FicheRisque) {
    const liste = [...courant.current.filter((x) => x.pays !== f.pays), f].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    courant.current = liste;
    changer(liste);
  }

  async function supprimer(f: FicheRisque) {
    if (!confirm(`Supprimer la fiche risque « ${f.nom} » ? Tu pourras en déposer une autre.`)) return;
    try {
      await api.supprimerRisque(f.pays);
      changer(fiches.filter((x) => x.pays !== f.pays));
    } catch (e) {
      signalerErreur(e);
    }
  }

  return (
    <div>
      {fiches.length && compact ? (
        <ul className="divide-y divide-trait/70 rounded-xl border border-trait/70 bg-surface">
          {[...fiches]
            .sort((a, b) => Number(enTete.includes(b.pays)) - Number(enTete.includes(a.pays)))
            .map((f) => (
              <LigneRisque key={f.pays} fiche={f} theatre={enTete.includes(f.pays)} supprimer={() => supprimer(f)} />
            ))}
        </ul>
      ) : fiches.length ? (
        <ul className="space-y-3">
          {fiches.map((f) => (
            <CarteRisque key={f.pays} fiche={f} supprimer={() => supprimer(f)} />
          ))}
        </ul>
      ) : (
        vide && <p className="text-[0.88rem] leading-relaxed text-encre-3">{vide}</p>
      )}
      {ecrire && (
        <button className="bouton bouton-discret mt-3 h-9 px-3 text-sm" onClick={() => setDepot(true)}>
          <FileUp size={16} /> Déposer des fiches risque (PDF)
        </button>
      )}
      {depot && <FeuilleDepot fermer={() => setDepot(false)} ajouter={ajouter} />}
    </div>
  );
}

/** Âge de la fiche en mois quand elle est ancienne, sinon null. */
function moisAnciennete(f: FicheRisque): number | null {
  const jour = cleDuJour(new Date());
  const age = ageFiche(f.dateFiche, jour);
  return age != null && age > JOURS_FICHE_ANCIENNE ? moisFiche(f.dateFiche, jour) : null;
}

/** Une ligne du tableau compact : pays, notes, ancienneté ; un appui déplie la fiche. */
function LigneRisque({ fiche: f, theatre, supprimer }: { fiche: FicheRisque; theatre: boolean; supprimer: () => void }) {
  const [ouverte, setOuverte] = useState(theatre);
  const mois = moisAnciennete(f);
  return (
    <li>
      <button
        className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-surface-2/50 focus-visible:bg-surface-2/50"
        aria-expanded={ouverte}
        onClick={() => setOuverte((o) => !o)}
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className={`font-texte text-[0.96rem] text-encre ${theatre ? 'font-semibold' : ''}`}>{f.nom}</span>
            {theatre && <span className="font-mono text-[0.6rem] font-semibold tracking-wider text-accent uppercase">théâtre</span>}
            {mois != null && <span className="text-[0.66rem] font-semibold text-attention">{mois} mois</span>}
          </span>
          {f.tendance && <span className="block truncate text-[0.72rem] text-encre-3">{f.tendance}</span>}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-0.5 font-mono text-[0.74rem] text-encre-2 tabular-nums">
          {f.notes.slice(0, 2).map((n) => (
            <span key={n.libelle} title={n.libelle}>
              {n.valeur}
            </span>
          ))}
        </span>
        <ChevronDown size={15} className={`shrink-0 text-encre-3 transition-transform ${ouverte ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {ouverte && (
        <div className="px-3.5 pb-3">
          <p className="text-[0.72rem] text-encre-3">
            {f.organisme} · {libelleDateFiche(f.dateFiche)}
          </p>
          <ContenuRisque fiche={f} supprimer={supprimer} />
        </div>
      )}
    </li>
  );
}

function CarteRisque({ fiche: f, supprimer }: { fiche: FicheRisque; supprimer: () => void }) {
  const mois = moisAnciennete(f);
  return (
    <li className="rounded-xl border border-trait/70 bg-surface px-3.5 py-3">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="font-texte text-[1rem] font-semibold text-encre">{f.nom}</span>
        <span className="text-[0.72rem] text-encre-3">
          {f.organisme} · {libelleDateFiche(f.dateFiche)}
        </span>
        {mois != null && <span className="text-[0.68rem] font-semibold text-attention">ancienne ({mois} mois)</span>}
      </div>
      <ContenuRisque fiche={f} supprimer={supprimer} />
    </li>
  );
}

/** Notes, points, lien et suppression : le corps d'une fiche, en carte ou dépliée. */
function ContenuRisque({ fiche: f, supprimer }: { fiche: FicheRisque; supprimer: () => void }) {
  const { ecrire } = useDroits();
  return (
    <>
      {(f.notes.length > 0 || f.tendance) && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {f.notes.map((n) => (
            <span key={n.libelle} className="rounded-md bg-surface-2 px-2 py-0.5 text-[0.76rem] text-encre-2">
              {n.libelle} <strong className="font-semibold text-encre tabular-nums">{n.valeur}</strong>
            </span>
          ))}
          {f.tendance && <span className="rounded-md border border-trait px-2 py-0.5 text-[0.76rem] text-encre-2">tendance : {f.tendance}</span>}
        </div>
      )}
      {f.points.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-4 text-[0.86rem] leading-relaxed text-encre-2">
          {f.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.72rem] text-encre-3">
        {f.lien && (
          <a href={f.lien} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-encre">
            <ExternalLink size={11} /> Fiche source
          </a>
        )}
        <span>Points reformulés : à vérifier sur la fiche</span>
        {ecrire && (
          <button className="ml-auto flex items-center gap-1 hover:text-panne" onClick={supprimer} aria-label={`Supprimer la fiche ${f.nom}`}>
            <Trash2 size={11} /> Supprimer
          </button>
        )}
      </div>
    </>
  );
}

/** Pause entre deux fiches : le palier gratuit de Gemini limite les requêtes par minute. */
const PAUSE_MS = 4000;
/** Après un refus pour quota (429) ou une surcharge (503) : une minute, puis un nouvel essai. */
const PAUSE_QUOTA_MS = 60_000;
const attendre = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const estPassager = (e: unknown) => /\b(429|503)\b|quota|high demand|RESOURCE_EXHAUSTED/i.test(e instanceof Error ? e.message : String(e));

interface Echec {
  fichier: string;
  raison: string;
}

function FeuilleDepot({ fermer, ajouter }: { fermer: () => void; ajouter: (f: FicheRisque) => void }) {
  const champ = useRef<HTMLInputElement>(null);
  const arret = useRef(false);
  const [fichiers, setFichiers] = useState<File[]>([]);
  const [lien, setLien] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [avancement, setAvancement] = useState<{
    fait: number;
    enCours: string;
    attente?: string;
  } | null>(null);
  const [reussies, setReussies] = useState<string[]>([]);
  const [echecs, setEchecs] = useState<Echec[]>([]);
  const [fini, setFini] = useState(false);
  const tropGros = fichiers.filter((f) => f.size > TAILLE_MAX_PDF);
  const unSeul = fichiers.length === 1;
  const lienValide = !lien.trim() || /^https?:\/\/\S+$/.test(lien.trim());
  const valide = fichiers.length > 0 && tropGros.length < fichiers.length && (!unSeul || lienValide);

  async function deposerUn(fichier: File): Promise<FicheRisque> {
    const pdf = await lireBase64(fichier);
    const corps = { pdf, lien: unSeul ? lien.trim() : '' };
    try {
      return (await api.deposerRisque(corps)).fiche;
    } catch (e) {
      if (!estPassager(e) || arret.current) throw e;
      setAvancement(
        (a) =>
          a && {
            ...a,
            attente: 'Service saturé : nouvel essai dans une minute…',
          },
      );
      await attendre(PAUSE_QUOTA_MS);
      setAvancement((a) => a && { fait: a.fait, enCours: a.enCours });
      return (await api.deposerRisque(corps)).fiche;
    }
  }

  async function extraire() {
    if (!valide) return;
    const aTraiter = fichiers.filter((f) => f.size <= TAILLE_MAX_PDF);
    arret.current = false;
    setEnvoi(true);
    setReussies([]);
    setEchecs(tropGros.map((f) => ({ fichier: f.name, raison: 'plus de 4 Mo' })));
    for (const [i, fichier] of aTraiter.entries()) {
      if (arret.current) break;
      setAvancement({ fait: i, enCours: fichier.name });
      try {
        const fiche = await deposerUn(fichier);
        ajouter(fiche);
        setReussies((r) => [...r, fiche.nom]);
      } catch (e) {
        setEchecs((x) => [
          ...x,
          {
            fichier: fichier.name,
            raison: e instanceof Error ? e.message : String(e),
          },
        ]);
      }
      if (i < aTraiter.length - 1 && !arret.current) await attendre(PAUSE_MS);
    }
    setAvancement(null);
    setEnvoi(false);
    setFini(true);
  }

  // Un seul fichier, réussi : retour direct à la liste, comme avant.
  const referme = useRef(false);
  useEffect(() => {
    if (fini && unSeul && reussies.length === 1 && !referme.current) {
      referme.current = true;
      signaler(`Fiche « ${reussies[0]} » enregistrée`);
      fermer();
    }
  }, [fini, unSeul, reussies, fermer]);

  const total = fichiers.length - tropGros.length;

  return (
    <Feuille
      ouverte
      fermer={envoi ? () => {} : fermer}
      titre="Déposer des fiches risque pays"
      pied={
        envoi ? (
          <button className="bouton bouton-discret w-full" onClick={() => (arret.current = true)}>
            Arrêter après cette fiche
          </button>
        ) : fini ? (
          <button className="bouton bouton-plein w-full" onClick={fermer}>
            Fermer
          </button>
        ) : (
          <button className="bouton bouton-plein w-full" disabled={!valide} onClick={extraire}>
            {total > 1 ? `Extraire les ${total} fiches` : 'Extraire la fiche'}
          </button>
        )
      }
    >
      <div className="space-y-4">
        {envoi || fini ? (
          <div aria-live="polite">
            {avancement && (
              <>
                <div className="flex items-baseline gap-2 text-[0.9rem]">
                  <RotateCw size={14} className="shrink-0 animate-spin text-accent" />
                  <span className="min-w-0 flex-1 truncate">{avancement.enCours}</span>
                  <span className="shrink-0 font-mono text-xs text-encre-3 tabular-nums">
                    {avancement.fait + 1} / {total}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                  <div className="h-full bg-accent transition-[width]" style={{ width: `${(100 * avancement.fait) / total}%` }} />
                </div>
                <p className="mt-2 text-xs text-encre-3">
                  {avancement.attente ?? 'Lecture de chaque fiche (10 à 30 s), avec une pause entre deux. Garde cette page ouverte.'}
                </p>
              </>
            )}
            {fini && (
              <p className="text-[0.92rem]">
                <strong className="font-semibold">{reussies.length}</strong> fiche{reussies.length > 1 ? 's' : ''} enregistrée
                {reussies.length > 1 ? 's' : ''}
                {echecs.length > 0 && <>, {echecs.length} en échec</>}.
              </p>
            )}
            {reussies.length > 0 && <p className="mt-2 text-xs leading-relaxed text-encre-3">{reussies.join(' · ')}</p>}
            {echecs.length > 0 && (
              <ul className="mt-3 space-y-1 text-xs text-panne">
                {echecs.map((e) => (
                  <li key={e.fichier}>
                    <span className="font-semibold">{e.fichier}</span> : {e.raison}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <>
            <p className="text-[0.88rem] leading-relaxed text-encre-2">
              Les PDF que tu as téléchargés (Bpifrance Assurance Export ou autre), un ou plusieurs à la fois. Pour chacun, la veille garde les notes
              telles que publiées, la date et 3 à 5 points reformulés (600 caractères au plus). <strong className="font-semibold">Les PDF ne sont pas conservés.</strong>{' '}
              Une nouvelle fiche remplace celle du même pays.
            </p>
            <div>
              <span className="etiquette">Fichiers</span>
              <input
                ref={champ}
                type="file"
                multiple
                accept="application/pdf,.pdf"
                className="sr-only"
                onChange={(e) => setFichiers([...(e.target.files ?? [])])}
              />
              <button className="bouton bouton-discret mt-1 w-full justify-start" onClick={() => champ.current?.click()}>
                <FileUp size={17} className="shrink-0" />
                <span className="min-w-0 truncate">
                  {fichiers.length === 0 ? 'Choisir un ou plusieurs PDF' : unSeul ? fichiers[0]!.name : `${fichiers.length} fichiers choisis`}
                </span>
              </button>
              {tropGros.length > 0 && (
                <span className="mt-1 block text-xs text-panne">
                  {tropGros.length === fichiers.length ? 'Trop lourd' : `${tropGros.length} fichier(s) trop lourd(s), ignoré(s)`} (4 Mo au plus).
                </span>
              )}
              {total > 1 && (
                <span className="mt-1 block text-xs text-encre-3">Compte environ {Math.ceil((total * 25) / 60)} minutes : une fiche après l’autre, pour ménager le quota.</span>
              )}
            </div>
            {unSeul && (
              <label className="block">
                <span className="etiquette">Lien vers la fiche (facultatif)</span>
                <input
                  className="champ mt-1"
                  type="url"
                  inputMode="url"
                  placeholder="https://www.bpifrance.fr/…"
                  value={lien}
                  onChange={(e) => setLien(e.target.value)}
                />
                {!lienValide && <span className="mt-1 block text-xs text-panne">Un lien commence par https://</span>}
                <span className="mt-1 block text-xs text-encre-3">Pour retrouver la source ; sans lien, celui de la fiche précédente est gardé.</span>
              </label>
            )}
          </>
        )}
      </div>
    </Feuille>
  );
}
