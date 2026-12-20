import { lienArchive } from '@veille/shared/constantes';
import { useEffect, useState } from 'react';
import { estLArticle, extraireTexte, nombreDeMots, type Bloc } from '@/lib/lecture';
import { api } from '@/services/api';
import type { Article } from '@/services/types';

type Resultat =
  | { statut: 'erreur'; message: string }
  | { statut: 'pret'; blocs: Bloc[]; hote: string; via: 'directe' | 'jina' };
type Etat = { id: string } & ({ statut: 'chargement' } | Resultat);

function hoteDe(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** La page par le Worker ; si le site le bloque, par Jina Reader depuis le navigateur. */
async function lireArticle(article: Article): Promise<Resultat> {
  try {
    const page = await api.texte(article.id);
    const lu = extraireTexte(page.html, page.url);
    if (lu.blocs.length && estLArticle(article.titre, lu)) return { statut: 'pret', blocs: lu.blocs, hote: hoteDe(page.url), via: 'directe' };
  } catch {
    /* on tente Jina */
  }
  if (article.url.includes('news.google.com/'))
    return { statut: 'erreur', message: 'Lien Google News pas encore remplacé par l’adresse de l’article (fait après chaque collecte).' };
  try {
    const lu = extraireTexte(await api.texteJina(article.url), article.url);
    if (lu.blocs.length && estLArticle(article.titre, lu)) return { statut: 'pret', blocs: lu.blocs, hote: hoteDe(article.url), via: 'jina' };
  } catch {
    /* rien de lisible */
  }
  return { statut: 'erreur', message: 'Le site ne laisse pas lire cette page.' };
}

/** Le texte de l'article, lu au moment où on l'ouvre (panneau de droite, feuille sur téléphone). */
export function TexteArticle({ article }: { article: Article }) {
  const [etat, setEtat] = useState<Etat>({ id: article.id, statut: 'chargement' });

  useEffect(() => {
    let actif = true;
    setEtat({ id: article.id, statut: 'chargement' });
    void lireArticle(article).then((e) => actif && setEtat({ id: article.id, ...e }));
    return () => {
      actif = false;
    };
    // Pas [article] : l'objet change à chaque favori, sans que la page à lire change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [article.id, article.url]);

  if (etat.id !== article.id || etat.statut === 'chargement')
    return <p className="mt-6 font-mono text-[0.68rem] tracking-wider text-encre-3 uppercase">Lecture de l’article…</p>;

  if (etat.statut === 'erreur') {
    const archive = lienArchive(article.url);
    return (
      <p className="mt-6 border-t border-trait pt-4 text-sm text-encre-3">
        {etat.message}{' '}
        <a className="text-accent underline-offset-2 hover:underline" href={article.url} target="_blank" rel="noopener noreferrer">
          Voir l’original
        </a>
        {archive && (
          <>
            {' · '}
            <a className="text-accent underline-offset-2 hover:underline" href={archive} target="_blank" rel="noopener noreferrer">
              Lire archivé
            </a>
          </>
        )}
      </p>
    );
  }

  const mots = nombreDeMots(etat.blocs);
  return (
    <article className="mt-6 border-t border-trait pt-4" aria-label="Texte de l’article">
      <p className="font-mono text-[0.66rem] tracking-wider text-encre-3 uppercase">
        {etat.hote} · {mots.toLocaleString('fr-FR')} mots · {Math.max(1, Math.round(mots / 230))} min
        {etat.via === 'jina' && ' · via Jina Reader'}
      </p>
      {article.payant && (
        <p className="mt-2 text-[0.8rem] text-encre-3">Article réservé aux abonnés : il peut manquer la suite (« Lire archivé »).</p>
      )}
      <div className="mt-3 space-y-3.5 font-texte text-[1rem] leading-relaxed text-encre">
        {etat.blocs.map((b, i) =>
          b.type === 'intertitre' ? (
            <h3 key={i} className="pt-2 font-semibold text-[1.05rem] leading-snug">
              {b.texte}
            </h3>
          ) : b.type === 'citation' ? (
            <blockquote key={i} className="border-l-2 border-accent pl-3 text-encre-2 italic">
              {b.texte}
            </blockquote>
          ) : b.type === 'puce' ? (
            <p key={i} className="relative pl-4 before:absolute before:left-0 before:content-['–']">
              {b.texte}
            </p>
          ) : (
            <p key={i}>{b.texte}</p>
          ),
        )}
      </div>
    </article>
  );
}
