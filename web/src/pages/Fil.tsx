import { LIBELLES_REGIONS, LIBELLES_THEMES, REGIONS, THEMES } from '@veille/shared/constantes';
import { Bookmark, RotateCw, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FilTerminal } from '@/components/FilTerminal';
import { ListeArticles } from '@/components/ListeArticles';
import { EVENEMENT_RECHERCHE } from '@/components/Terminal';
import { OngletsVue } from '@/components/VuesFil';
import { EnTete, Feuille } from '@/components/ui';
import { useGrandEcran } from '@/lib/clavier';
import { useChargement, useDiffere } from '@/lib/hooks';
import { api } from '@/services/api';
import { useFiltres } from '@/stores';

export function Fil() {
  // Sur grand écran : le mode terminal (trois colonnes, clavier).
  return useGrandEcran() ? <FilTerminal /> : <FilMobile />;
}

function FilMobile() {
  const filtres = useFiltres();
  const q = useDiffere(filtres.q, 350);
  const champ = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const focaliser = () => champ.current?.focus();
    window.addEventListener(EVENEMENT_RECHERCHE, focaliser);
    return () => window.removeEventListener(EVENEMENT_RECHERCHE, focaliser);
  }, []);
  const [panneau, setPanneau] = useState(false);
  const [rafraichir, setRafraichir] = useState(0);
  const nbFiltres = filtres.regions.length + filtres.themes.length + filtres.sources.length;

  return (
    <>
      <EnTete
        titre="Fil"
        actions={
          <button className="bouton-icone" onClick={() => setRafraichir((n) => n + 1)} aria-label="Actualiser">
            <RotateCw size={20} />
          </button>
        }
      />

      <div className="mb-3">
        <OngletsVue />
      </div>

      <div className="relative mb-3">
        <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-encre-3" aria-hidden />
        <input
          type="search"
          className="champ pl-10"
          placeholder="Rechercher…  « expression »  -exclure"
          ref={champ}
          value={filtres.q}
          onChange={(e) => filtres.modifier({ q: e.target.value })}
          aria-label="Rechercher dans les articles"
        />
      </div>

      <div className="defilement-sans-barre -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
        <button className="puce" aria-pressed={nbFiltres > 0} onClick={() => setPanneau(true)}>
          <SlidersHorizontal size={15} /> Filtres{nbFiltres > 0 && ` · ${nbFiltres}`}
        </button>
        <button className="puce" aria-pressed={filtres.favoris} onClick={() => filtres.modifier({ favoris: !filtres.favoris, ecartes: false })}>
          <Bookmark size={15} fill={filtres.favoris ? 'currentColor' : 'none'} /> Favoris
        </button>
        {filtres.ecartes && (
          <button className="puce" aria-pressed onClick={() => filtres.modifier({ ecartes: false })}>
            Écartés <X size={14} />
          </button>
        )}
        {filtres.dossier && (
          <button className="puce" aria-pressed onClick={() => filtres.modifier({ dossier: null })}>
            Dossier <X size={14} />
          </button>
        )}
        {filtres.regions.map((r) => (
          <button key={r} className="puce" aria-pressed onClick={() => filtres.basculer('regions', r)}>
            {LIBELLES_REGIONS[r as keyof typeof LIBELLES_REGIONS]} <X size={14} />
          </button>
        ))}
        {filtres.themes.map((t) => (
          <button key={t} className="puce" aria-pressed onClick={() => filtres.basculer('themes', t)}>
            {LIBELLES_THEMES[t as keyof typeof LIBELLES_THEMES]} <X size={14} />
          </button>
        ))}
      </div>

      <ListeArticles
        key={rafraichir}
        filtres={{
          vue: filtres.vue,
          ecartes: filtres.ecartes,
          q,
          regions: filtres.regions,
          themes: filtres.themes,
          sources: filtres.sources,
          favoris: filtres.favoris,
          ...(filtres.dossier ? { dossier: filtres.dossier } : {}),
        }}
      />

      {panneau && <PanneauFiltres fermer={() => setPanneau(false)} />}
    </>
  );
}

function PanneauFiltres({ fermer }: { fermer: () => void }) {
  const filtres = useFiltres();
  const { donnees } = useChargement(() => api.sources(), []);
  const sources = (donnees?.sources ?? []).filter((s) => s.actif);

  const groupe = (titre: string, cle: 'regions' | 'themes' | 'sources', options: { valeur: string; libelle: string }[]) => (
    <fieldset className="mb-5">
      <legend className="etiquette mb-2">{titre}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o.valeur} type="button" className="puce" aria-pressed={filtres[cle].includes(o.valeur)} onClick={() => filtres.basculer(cle, o.valeur)}>
            {o.libelle}
          </button>
        ))}
      </div>
    </fieldset>
  );

  return (
    <Feuille
      ouverte
      fermer={fermer}
      titre="Filtres"
      pied={
        <div className="flex gap-2">
          <button className="bouton bouton-discret flex-1" onClick={filtres.reinitialiser}>
            Tout effacer
          </button>
          <button className="bouton bouton-plein flex-1" onClick={fermer}>
            Voir le fil
          </button>
        </div>
      }
    >
      {groupe('Régions', 'regions', REGIONS.map((r) => ({ valeur: r, libelle: LIBELLES_REGIONS[r] })))}
      {groupe('Thèmes', 'themes', THEMES.map((t) => ({ valeur: t, libelle: LIBELLES_THEMES[t] })))}
      {sources.length > 0 && groupe('Sources', 'sources', sources.map((s) => ({ valeur: s.id, libelle: s.nom })))}
      <p className="text-xs leading-relaxed text-encre-3">Plusieurs choix dans un même groupe s’additionnent (« ou ») ; les groupes se combinent (« et »).</p>
      <fieldset className="mt-5">
        <legend className="etiquette mb-2">Tri géopolitique</legend>
        <button type="button" className="puce" aria-pressed={filtres.ecartes} onClick={() => filtres.modifier({ ecartes: !filtres.ecartes, favoris: false })}>
          Voir les articles écartés
        </button>
        <p className="mt-2 text-xs leading-relaxed text-encre-3">Faits divers, sport, culture… sont masqués du fil. Cette vue sert à vérifier que rien d’important n’a été écarté.</p>
      </fieldset>
    </Feuille>
  );
}
