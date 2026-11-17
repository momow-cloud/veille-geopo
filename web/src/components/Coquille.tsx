/** Structure de l'app : barre d'onglets en bas sur téléphone, colonne latérale sur grand écran. */
import { Activity, CalendarRange, Crosshair, FileText, FolderKanban, Globe, Hourglass, House, KeyRound, LogOut, Newspaper, PenLine, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { useDroits, useSession, type Role } from '@/stores';
import { useDeconnexion } from './Compte';
import { MiseAJour } from './MiseAJour';
import { BarreEtat } from './Terminal';

// `mobile` : présent dans la barre du bas du téléphone (cinq pour les membres, sept pour les visiteurs ;
// le reste est sur l'accueil). L'ordre du tableau est celui des barres.
// `roles` : qui voit l'onglet (tous par défaut). Les visiteurs n'ont rien des dossiers ni de l'atelier.
const MEMBRES: Role[] = ['admin', 'membre'];
const ONGLETS: {
  href: string;
  libelle: string;
  icone: typeof House;
  mobile: boolean | Role[];
  roles?: Role[];
  actif: (p: string) => boolean;
}[] = [
  {
    href: '/',
    libelle: 'Accueil',
    icone: House,
    mobile: true,
    actif: (p) => p === '/',
  },
  {
    href: '/fil',
    libelle: 'Fil',
    icone: Newspaper,
    mobile: true,
    actif: (p) => p === '/fil',
  },
  {
    href: '/briefing',
    libelle: 'Briefing',
    icone: FileText,
    mobile: true,
    actif: (p) => p.startsWith('/briefing'),
  },
  {
    href: '/dossiers',
    libelle: 'Dossiers',
    icone: FolderKanban,
    mobile: true,
    roles: MEMBRES,
    actif: (p) => p.startsWith('/dossiers'),
  },
  {
    href: '/atelier',
    libelle: 'Atelier',
    icone: PenLine,
    mobile: true,
    roles: MEMBRES,
    actif: (p) => p.startsWith('/atelier'),
  },
  {
    href: '/autres',
    libelle: 'Les autres',
    icone: Users,
    mobile: false,
    roles: MEMBRES,
    actif: (p) => p.startsWith('/autres'),
  },
  {
    href: '/carte',
    libelle: 'Carte',
    icone: Globe,
    mobile: ['visiteur'],
    actif: (p) => p === '/carte',
  },
  {
    href: '/catalogue',
    libelle: 'Catalogue',
    icone: Crosshair,
    mobile: ['visiteur'],
    actif: (p) => p.startsWith('/catalogue'),
  },
  {
    href: '/semaine',
    libelle: 'Semaine',
    icone: CalendarRange,
    mobile: ['visiteur'],
    actif: (p) => p.startsWith('/semaine'),
  },
  {
    href: '/grands-dossiers',
    libelle: 'Grands dossiers',
    icone: Hourglass,
    mobile: ['visiteur'],
    actif: (p) => p.startsWith('/grands-dossiers'),
  },
  {
    href: '/sources',
    libelle: 'Sources',
    icone: Activity,
    mobile: false,
    roles: MEMBRES,
    actif: (p) => p.startsWith('/sources'),
  },
  {
    href: '/comptes',
    libelle: 'Comptes',
    icone: KeyRound,
    mobile: false,
    roles: ['admin'],
    actif: (p) => p.startsWith('/comptes'),
  },
];

const ongletsDu = (role: Role) => ONGLETS.filter((o) => !o.roles || o.roles.includes(role));
const surMobile = (role: Role) => ongletsDu(role).filter((o) => (Array.isArray(o.mobile) ? o.mobile.includes(role) : o.mobile));

export function Coquille({ children }: { children: ReactNode }) {
  const [chemin] = useLocation();
  const { role } = useDroits();
  const nom = useSession((s) => s.compte?.nom);
  const seDeconnecter = useDeconnexion();
  const barre = surMobile(role);
  const serree = barre.length > 5;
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
          {ongletsDu(role).map(({ href, libelle, icone: Icone, actif }) => (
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
        <div className={`mt-auto ${pleinEcran ? '' : 'px-3'}`}>
          {!pleinEcran && nom && (
            <p className="mb-1 truncate text-sm text-encre-3" title={nom}>
              {nom}
              {role === 'visiteur' ? ' · lecture' : ''}
            </p>
          )}
          <button
            type="button"
            onClick={seDeconnecter}
            title="Se déconnecter"
            className={`flex items-center gap-2 rounded-xl text-sm text-encre-2 hover:bg-surface-2 ${pleinEcran ? 'h-11 w-11 justify-center' : '-mx-3 px-3 py-2'}`}
          >
            <LogOut size={17} />
            {pleinEcran ? <span className="sr-only">Se déconnecter</span> : 'Se déconnecter'}
          </button>
        </div>
      </nav>

      <BarreEtat />
      <MiseAJour />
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
          {barre.map(({ href, libelle, icone: Icone, actif }) => (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={actif(chemin) ? 'page' : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-center font-semibold text-encre-3 aria-[current=page]:text-accent ${serree ? 'px-0.5 text-[0.6rem] leading-[1.1]' : 'text-[0.68rem]'}`}
              >
                <Icone size={serree ? 20 : 22} strokeWidth={actif(chemin) ? 2.2 : 1.7} className="shrink-0" />
                {libelle}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
