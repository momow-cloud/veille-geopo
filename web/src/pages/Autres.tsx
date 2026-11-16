/**
 * « Les autres » : les pièces publiées des autres membres, en lecture seule.
 * Leurs dossiers, notes et brouillons restent privés (décision de MOH, 17/11/2026).
 */
import { ExternalLink, Users } from 'lucide-react';
import { Link } from 'wouter';
import { CarteArticle } from '@/components/articles';
import { EnTete, EtatVide, Erreur, Markdown, Squelettes } from '@/components/ui';
import { depuis } from '@/lib/dates';
import { useChargement } from '@/lib/hooks';
import { api } from '@/services/api';
import type { Publication } from '@/services/types';

const formatJour = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const jourPublication = (p: Publication) => (p.publieLe ? formatJour.format(new Date(`${p.publieLe}T12:00:00Z`)) : depuis(p.majLe));

export function Autres() {
  const { donnees, chargement, erreur, recharger } = useChargement(() => api.publications(), []);
  const publications = donnees?.publications ?? [];
  const auteurs = [...new Set(publications.map((p) => p.auteur))];

  return (
    <>
      <EnTete titre="Les autres" sousTitre="Analyses publiées par les autres membres, en lecture seule." />
      {chargement && !donnees ? (
        <Squelettes nombre={3} />
      ) : erreur ? (
        <Erreur message={erreur} reessayer={recharger} />
      ) : publications.length === 0 ? (
        <EtatVide icone={<Users size={36} strokeWidth={1.5} />} titre="Rien de publié pour l’instant">
          Une analyse apparaît ici quand son auteur la passe au statut « Publiée » dans son atelier.
        </EtatVide>
      ) : (
        <div className="space-y-8">
          {auteurs.map((auteur) => {
            const siennes = publications.filter((p) => p.auteur === auteur);
            return (
              <section key={auteur}>
                <h2 className="etiquette mb-2">
                  {auteur} · {siennes.length}
                </h2>
                <ul className="space-y-2">
                  {siennes.map((p) => (
                    <li key={p.id}>
                      <Link href={`/autres/${p.id}`} className="block rounded-2xl border border-trait/70 bg-surface p-4 shadow-carte hover:border-encre-3/40">
                        <h3 className="font-texte text-[1.06rem] font-semibold">{p.titre}</h3>
                        {p.these && <p className="mt-1 line-clamp-2 font-texte text-sm text-encre-2">{p.these}</p>}
                        <p className="mt-2 text-xs text-encre-3">
                          Publiée le {jourPublication(p)} · {p.articleIds.length} article(s)
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}

export function PublicationPage({ id }: { id: string }) {
  const { donnees, chargement, erreur, recharger } = useChargement(() => api.publication(id), [id]);
  if (chargement && !donnees) return <Squelettes nombre={4} />;
  if (erreur || !donnees) return <Erreur message={erreur ?? 'Analyse introuvable.'} reessayer={recharger} />;
  const { publication: p, articles } = donnees;
  return (
    <>
      <EnTete
        titre={p.titre}
        retour="/autres"
        sousTitre={`${p.auteur} · publiée le ${jourPublication(p)}`}
        actions={
          p.lien ? (
            <a
              href={p.lien}
              target="_blank"
              rel="noopener noreferrer"
              className="bouton-icone text-encre-2 hover:text-accent"
              aria-label="Ouvrir la version publiée"
              title="Ouvrir la version publiée"
            >
              <ExternalLink size={20} />
            </a>
          ) : undefined
        }
      />
      {p.these && (
        <section className="mb-6 rounded-2xl border border-trait/70 bg-surface p-4">
          <h2 className="etiquette mb-1">Thèse</h2>
          <p className="font-texte text-encre">{p.these}</p>
        </section>
      )}
      {p.brouillon.trim() ? (
        <Markdown source={p.brouillon} className="font-texte" />
      ) : (
        <p className="text-encre-3">
          Le texte n’est pas dans l’outil
          {p.lien ? ' : il est en ligne (lien en haut).' : '.'}
        </p>
      )}
      {articles.length > 0 && (
        <section className="mt-10">
          <h2 className="etiquette mb-2">Articles d’appui · {articles.length}</h2>
          <div className="space-y-2">
            {articles.map((a) => (
              <CarteArticle key={a.id} article={a} compacte />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
