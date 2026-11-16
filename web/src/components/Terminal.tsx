/** Éléments du mode terminal : raccourcis globaux, aide, barre d'état. */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'wouter';
import { MOD, useRaccourcis } from '@/lib/clavier';
import { depuis } from '@/lib/dates';
import { api, type EtatGeneral } from '@/services/api';
import { useInterface } from '@/stores';
import { FeuilleNote } from './articles';
import { Feuille, Pastille } from './ui';

export const EVENEMENT_RECHERCHE = 'veille:recherche';

export function RaccourcisGlobaux() {
  const [chemin, aller] = useLocation();
  const { panneau, ouvrir, fermer } = useInterface();
  const libre = panneau === null;

  function focaliserRecherche() {
    if (chemin !== '/fil') aller('/fil');
    setTimeout(() => window.dispatchEvent(new Event(EVENEMENT_RECHERCHE)), chemin === '/fil' ? 0 : 80);
  }

  useRaccourcis([
    { touches: 'mod+k', dansLesChamps: true, action: () => (panneau === 'palette' ? fermer() : ouvrir('palette')) },
    { touches: 'g h', actif: libre, action: () => aller('/') },
    { touches: 'g f', actif: libre, action: () => aller('/fil') },
    { touches: 'g b', actif: libre, action: () => aller('/briefing') },
    { touches: 'g d', actif: libre, action: () => aller('/dossiers') },
    { touches: 'g a', actif: libre, action: () => aller('/atelier') },
    { touches: 'g n', actif: libre, action: () => aller('/atelier/carnet') },
    { touches: 'g l', actif: libre, action: () => aller('/semaine') },
    { touches: 'g c', actif: libre, action: () => aller('/catalogue') },
    { touches: 'g m', actif: libre, action: () => aller('/carte') },
    { touches: 'g s', actif: libre, action: () => aller('/sources') },
    { touches: '/', actif: libre, action: focaliserRecherche },
    { touches: 'c', actif: libre, action: () => ouvrir('note') },
    { touches: '?', actif: libre, action: () => ouvrir('aide') },
  ]);

  return (
    <>
      {panneau === 'aide' && <Aide fermer={fermer} />}
      {panneau === 'note' && <FeuilleNote fermer={fermer} />}
    </>
  );
}

const SECTIONS: [string, [string, string][]][] = [
  [
    'Partout',
    [
      [`${MOD} K`, 'Palette de commandes : tout faire au clavier'],
      ['/', 'Chercher dans le fil'],
      ['c', 'Nouvelle note rapide'],
      ['?', 'Cette aide'],
      ['Échap', 'Fermer, désélectionner'],
    ],
  ],
  [
    'Aller à',
    [
      ['g h', 'Accueil'],
      ['g f', 'Fil'],
      ['g b', 'Briefing'],
      ['g d', 'Dossiers'],
      ['g a', 'Atelier'],
      ['g n', 'Carnet de notes'],
      ['g l', 'Lecture de la semaine'],
      ['g c', 'Catalogue'],
      ['g m', 'Carte'],
      ['g s', 'Sources'],
    ],
  ],
  [
    'Sur l’accueil',
    [
      ['b', 'Briefing'],
      ['m', 'À chaud : les affaires en cours'],
      ['j', 'Le fil du jour'],
    ],
  ],
  [
    'Sur la lecture de la semaine',
    [
      ['r', 'Faire ou refaire la lecture (un appel Gemini)'],
      ['1  2  3', 'Changer l’angle en idée de l’atelier'],
    ],
  ],
  [
    'Sur la carte',
    [
      ['j  ↓', 'Zone suivante'],
      ['k  ↑', 'Zone précédente'],
      ['↵', 'Chronologie du grand dossier'],
      ['a', 'Ses articles (catalogue)'],
      ['0', 'Revenir au monde entier'],
      ['r', 'Actualiser les volumes'],
    ],
  ],
  [
    'Dans le fil (grand écran)',
    [
      ['j  ↓', 'Article suivant'],
      ['k  ↑', 'Article précédent'],
      ['↵', 'Afficher le sujet en grand (ou double-clic), Échap pour revenir'],
      ['o', 'Voir l’original (nouvel onglet)'],
      ['l', 'Lire la version archivée (article payant)'],
      ['f', 'Favori'],
      ['n', 'Noter une idée sur l’article'],
      ['a', 'Ajouter à une analyse'],
      ['t', 'Traduire en français (titre et extrait), ou revenir à l’original'],
      ['h', 'Ça rappelle… : précédents historiques du sujet'],
      ['v', 'Vue suivante : du jour, du moment, tout'],
      ['p', 'Replier / déplier la colonne de droite'],
      ['x', 'Effacer les filtres'],
      ['r', 'Actualiser'],
      ['1 … 9', 'Filtrer par le dossier n°'],
    ],
  ],
];

function Aide({ fermer }: { fermer: () => void }) {
  return (
    <Feuille ouverte fermer={fermer} titre="Raccourcis clavier">
      <div className="space-y-5 pb-2">
        {SECTIONS.map(([titre, lignes]) => (
          <section key={titre}>
            <h3 className="etiquette mb-2">{titre}</h3>
            <dl className="divide-y divide-trait">
              {lignes.map(([touches, description]) => (
                <div key={touches} className="flex items-center justify-between gap-4 py-1.5 text-sm">
                  <dt className="text-encre-2">{description}</dt>
                  <dd className="flex shrink-0 gap-1">
                    {touches.split('  ').map((t) => (
                      <kbd key={t} className="touche">
                        {t}
                      </kbd>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Feuille>
  );
}

/** Barre d'état en haut de l'écran (grand écran) : santé, fraîcheur, volume. Actualisée toutes les 5 min. */
export function BarreEtat() {
  const [etat, setEtat] = useState<EtatGeneral | null>(null);
  const [, forcer] = useState(0);
  const ouvrir = useInterface((s) => s.ouvrir);

  useEffect(() => {
    const charger = () => api.etat().then(setEtat, () => {});
    void charger();
    const t = setInterval(charger, 5 * 60_000);
    const horloge = setInterval(() => forcer((n) => n + 1), 30_000);
    return () => {
      clearInterval(t);
      clearInterval(horloge);
    };
  }, []);

  const heure = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date());
  const ancienne = etat?.derniereCollecte ? Date.now() - new Date(etat.derniereCollecte).getTime() > 4 * 3_600_000 : false;

  return createPortal(
    <div className="fixed inset-x-0 top-0 z-40 hidden h-8 items-center gap-5 border-b border-trait bg-surface-2/95 px-4 text-[0.76rem] text-encre-2 backdrop-blur lg:flex">
      <span className="font-semibold text-encre tabular-nums">{heure}</span>
      {etat && (
        <>
          <Link href="/sources" className="flex items-center gap-1.5 hover:text-encre">
            <Pastille etat={etat.sources.panne > 0 ? 'panne' : etat.sources.vide > 0 ? 'vide' : 'ok'} />
            {etat.sources.ok} sources ok{etat.sources.vide > 0 && ` · ${etat.sources.vide} silencieuse${etat.sources.vide > 1 ? 's' : ''}`}
            {etat.sources.panne > 0 && ` · ${etat.sources.panne} en panne`}
          </Link>
          <span className={ancienne ? 'text-attention' : ''}>Collecte {depuis(etat.derniereCollecte)}</span>
          <span className="tabular-nums">{etat.articles24h} articles en 24 h</span>
          <Link href="/briefing" className={etat.briefingDuJour ? 'text-ok hover:underline' : 'text-encre-3 hover:underline'}>
            Briefing {etat.briefingDuJour ? 'prêt' : 'en attente'}
          </Link>
        </>
      )}
      <button onClick={() => ouvrir('palette')} className="ml-auto flex items-center gap-1.5 hover:text-encre">
        <kbd className="touche">{MOD} K</kbd> Commandes
      </button>
      <button onClick={() => ouvrir('aide')} className="flex items-center gap-1.5 hover:text-encre">
        <kbd className="touche">?</kbd> Aide
      </button>
    </div>,
    document.body,
  );
}
