/**
 * Fiches de risque pays : MOH dépose le PDF qu'il a téléchargé (Bpifrance…), Gemini en tire les
 * notes, la date et quelques points reformulés. Le PDF n'est pas gardé.
 */
import { ageFiche, JOURS_FICHE_ANCIENNE, TAILLE_MAX_PDF, type FicheRisque } from '@veille/shared/constantes';
import { ExternalLink, FileUp, RotateCw, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Feuille } from '@/components/ui';
import { cleDuJour, libelleDateJalon } from '@/lib/dates';
import { api } from '@/services/api';
import { signaler, signalerErreur } from '@/stores';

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
 */
export function RisquesPays({ fiches, changer, vide }: { fiches: FicheRisque[]; changer: (fiches: FicheRisque[]) => void; vide?: string }) {
  const [depot, setDepot] = useState(false);

  function ajouter(f: FicheRisque) {
    changer([...fiches.filter((x) => x.pays !== f.pays), f].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')));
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
      {fiches.length ? (
        <ul className="space-y-3">
          {fiches.map((f) => (
            <CarteRisque key={f.pays} fiche={f} supprimer={() => supprimer(f)} />
          ))}
        </ul>
      ) : (
        vide && <p className="text-[0.88rem] leading-relaxed text-encre-3">{vide}</p>
      )}
      <button className="bouton bouton-discret mt-3 h-9 px-3 text-sm" onClick={() => setDepot(true)}>
        <FileUp size={16} /> Déposer une fiche risque (PDF)
      </button>
      {depot && <FeuilleDepot fermer={() => setDepot(false)} ajouter={ajouter} />}
    </div>
  );
}

function CarteRisque({ fiche: f, supprimer }: { fiche: FicheRisque; supprimer: () => void }) {
  const age = ageFiche(f.dateFiche, cleDuJour(new Date()));
  const ancienne = age != null && age > JOURS_FICHE_ANCIENNE;
  return (
    <li className="rounded-xl border border-trait/70 bg-surface px-3.5 py-3">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="font-texte text-[1rem] font-semibold text-encre">{f.nom}</span>
        <span className="text-[0.72rem] text-encre-3">
          {f.organisme} · {libelleDateFiche(f.dateFiche)}
        </span>
        {ancienne && <span className="text-[0.68rem] font-semibold text-attention">ancienne ({Math.round(age / 30)} mois)</span>}
      </div>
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
        <span>Points reformulés par {f.modele || 'Gemini'} : à vérifier sur la fiche</span>
        <button className="ml-auto flex items-center gap-1 hover:text-panne" onClick={supprimer} aria-label={`Supprimer la fiche ${f.nom}`}>
          <Trash2 size={11} /> Supprimer
        </button>
      </div>
    </li>
  );
}

function FeuilleDepot({ fermer, ajouter }: { fermer: () => void; ajouter: (f: FicheRisque) => void }) {
  const champ = useRef<HTMLInputElement>(null);
  const [fichier, setFichier] = useState<File | null>(null);
  const [lien, setLien] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const tropGros = fichier != null && fichier.size > TAILLE_MAX_PDF;
  const lienValide = !lien.trim() || /^https?:\/\/\S+$/.test(lien.trim());
  const valide = fichier != null && !tropGros && lienValide;

  async function extraire() {
    if (!fichier || !valide) return;
    setEnvoi(true);
    try {
      const pdf = await lireBase64(fichier);
      const { fiche } = await api.deposerRisque({ pdf, lien: lien.trim() });
      ajouter(fiche);
      signaler(`Fiche « ${fiche.nom} » enregistrée`);
      fermer();
    } catch (e) {
      signalerErreur(e);
      setEnvoi(false);
    }
  }

  return (
    <Feuille
      ouverte
      fermer={envoi ? () => {} : fermer}
      titre="Déposer une fiche risque pays"
      pied={
        <button className="bouton bouton-plein w-full" disabled={!valide || envoi} onClick={extraire}>
          {envoi ? (
            <>
              <RotateCw size={16} className="animate-spin" /> Gemini lit la fiche (jusqu’à une minute)…
            </>
          ) : (
            'Extraire la fiche'
          )}
        </button>
      }
    >
      <div className="space-y-4">
        <p className="text-[0.88rem] leading-relaxed text-encre-2">
          Le PDF que tu as téléchargé (Bpifrance Assurance Export ou autre). Gemini en garde les notes telles que publiées, la date et 3 à 5
          points reformulés (600 caractères au plus). <strong className="font-semibold">Le PDF n’est pas conservé.</strong> Une nouvelle fiche
          remplace celle du même pays.
        </p>
        <div>
          <span className="etiquette">Fichier</span>
          <input
            ref={champ}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={(e) => setFichier(e.target.files?.[0] ?? null)}
          />
          <button className="bouton bouton-discret mt-1 w-full justify-start" onClick={() => champ.current?.click()} disabled={envoi}>
            <FileUp size={17} className="shrink-0" />
            <span className="min-w-0 truncate">{fichier ? fichier.name : 'Choisir le PDF'}</span>
          </button>
          {tropGros && <span className="mt-1 block text-xs text-panne">Fichier trop lourd (4 Mo au plus).</span>}
        </div>
        <label className="block">
          <span className="etiquette">Lien vers la fiche (facultatif)</span>
          <input
            className="champ mt-1"
            type="url"
            inputMode="url"
            placeholder="https://www.bpifrance.fr/…"
            value={lien}
            onChange={(e) => setLien(e.target.value)}
            disabled={envoi}
          />
          {!lienValide && <span className="mt-1 block text-xs text-panne">Un lien commence par https://</span>}
          <span className="mt-1 block text-xs text-encre-3">Pour retrouver la source ; sans lien, celui de la fiche précédente est gardé.</span>
        </label>
      </div>
    </Feuille>
  );
}
