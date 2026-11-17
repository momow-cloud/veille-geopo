/** Index des grands dossiers : un onglet de la barre du bas pour les visiteurs. */
import { EnTete } from '@/components/ui';
import { ListeGrandsDossiers } from '@/components/GrandsDossiers';

export function GrandsDossiers() {
  return (
    <>
      <EnTete titre="Grands dossiers" sousTitre="Classés par activité sur 7 jours" />
      <div className="pb-6">
        <ListeGrandsDossiers />
      </div>
    </>
  );
}
