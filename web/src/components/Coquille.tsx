/** Structure de l'app : barre d'onglets en bas sur téléphone, colonne latérale sur grand écran. */
import { Activity, CalendarRange, Crosshair, FileText, FolderKanban, Globe, House, Newspaper, PenLine } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { Palette } from './Palette';
import { BarreEtat, RaccourcisGlobaux } from './Terminal';

// `mobile` : présent dans la barre du bas du téléphone (cinq au plus ; le reste est sur l'accueil).
const ONGLETS = [
  { href: '/', libelle: 'Accueil', icone: House, mobile: true, actif: (p: string) => p === '/' },
  { href: '/fil', libelle: 'Fil', icone: Newspaper, mobile: true, actif: (p: string) => p === '/fil' },
  { href: '/briefing', libelle: 'Briefing', icone: FileText, mobile: true, actif: (p: string) => p.startsWith('/briefing') },
  { href: '/dossiers', libelle: 'Dossiers', icone: FolderKanban, mobile: true, actif: (p: string) => p.startsWith('/dossiers') },
  { href: '/atelier', libelle: 'Atelier', icone: PenLine, mobile: true, actif: (p: string) => p.startsWith('/atelier') },
  { href: '/semaine', libelle: 'Semaine', icone: CalendarRange, mobile: false, actif: (p: string) => p.startsWith('/semaine') },
  { href: '/catalogue', libelle: 'Catalogue', icone: Crosshair, mobile: false, actif: (p: string) => p.startsWith('/catalogue') },
  { href: '/carte', libelle: 'Carte', icone: Globe, mobile: false, actif: (p: string) => p === '/carte' },
  { href: '/sources', libelle: 'Sources', icone: Activity, mobile: false, actif: (p: string) => p.startsWith('/sources') },
];

export function Coquille({ children }: { children: ReactNode }) {
  const [chemin] = useLocation();
  // L'accueil et l'éditeur d'analyse profitent de toute la largeur sur grand écran.
  const large = chemin === '/' || chemin.startsWith('/semaine') || /^\/atelier\/(?!carnet$)[^/]+$/.test(chemin);
  // Le fil, le catalogue et la carte, en mode terminal, occupent tout l'écran.
  const pleinEcran = chemin === '/fil' || chemin === '/catalogue' || chemin === '/carte';
  return (
    <div className="min-h-dvh lg:flex lg:pt-8">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:p-2">
        Aller au contenu
      </a>

      <nav
        aria-label="Navigation principale"
        className={`sticky top-8 hidden h-[calc(100dvh-2rem)] shrink-0 flex-col border-r border-trait lg:flex ${pleinEcran ? 'w-16 items-center px-2 py-4' : 'w-56 px-4 py-8'}`}
      >
        <Link href="/" className={`flex items-center gap-2.5 ${pleinEcran ? 'mb-5' : 'mb-8 px-3'}`} title="Veille">
          <img src="/icone.svg" alt="" className="h-8 w-8 rounded-lg" />
          {!pleinEcran && <span className="font-texte text-lg font-semibold">Veille</span>}
        </Link>
        <ul className="space-y-1">
          {ONGLETS.map(({ href, libelle, icone: Icone, actif }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={actif(chemin) ? 'page' : undefined}
                title={libelle}
                className={`flex items-center gap-3 rounded-xl text-[0.95rem] font-medium text-encre-2 hover:bg-surface-2 aria-[current=page]:bg-surface-2 aria-[current=page]:text-encre ${pleinEcran ? 'h-11 w-11 justify-center' : 'px-3 py-2.5'}`}
              >
                <Icone size={19} strokeWidth={actif(chemin) ? 2.2 : 1.8} />
                {pleinEcran ? <span className="sr-only">{libelle}</span> : libelle}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <RaccourcisGlobaux />
      <Palette />
      <BarreEtat />
      <main id="contenu" className={`mx-auto w-full min-w-0 px-4 pb-[calc(env(safe-area-inset-bottom)+6rem)] ${
          pleinEcran ? 'max-w-3xl lg:max-w-none lg:px-0 lg:pb-0' : `${large ? 'max-w-6xl' : 'max-w-3xl'} lg:px-10 lg:pb-16`
        }`}>
        {children}
      </main>

      <nav
        aria-label="Navigation principale"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-trait bg-fond/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <ul className="mx-auto flex max-w-lg">
          {ONGLETS.filter((o) => o.mobile).map(({ href, libelle, icone: Icone, actif }) => (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={actif(chemin) ? 'page' : undefined}
                className="flex h-16 flex-col items-center justify-center gap-1 text-[0.68rem] font-semibold text-encre-3 aria-[current=page]:text-accent"
              >
                <Icone size={22} strokeWidth={actif(chemin) ? 2.2 : 1.7} />
                {libelle}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
