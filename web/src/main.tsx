import { lazy, StrictMode, Suspense, useEffect, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Route, Switch } from 'wouter';
import { Coquille } from '@/components/Coquille';
import { Messages, Squelettes } from '@/components/ui';
import { Atelier, Carnet, PiecePage } from '@/pages/Atelier';
import { Briefing } from '@/pages/Briefing';
import { Catalogue } from '@/pages/Catalogue';
import { GrandDossier } from './pages/GrandDossier';
import { GrandsDossiers } from '@/pages/GrandsDossiers';
import { Connexion } from '@/pages/Connexion';
import { DossierPage, Dossiers } from '@/pages/Dossiers';
import { Accueil } from '@/pages/Accueil';
import { Fil } from '@/pages/Fil';
import { Semaine } from '@/pages/Semaine';
import { Sources } from '@/pages/Sources';
import { api, quandDeconnecte } from '@/services/api';
import { useDroits, useSession } from '@/stores';
import { Autres, PublicationPage } from '@/pages/Autres';
import { Comptes } from '@/pages/Comptes';
import './styles.css';

// La carte embarque MapLibre (lourd) : chargée seulement quand on l'ouvre.
const Carte = lazy(() => import('@/pages/Carte').then((m) => ({ default: m.Carte })));

/** Écran d'un visiteur sur une page de membre (lien partagé, adresse tapée). */
function Reserve({ admin = false, children }: { admin?: boolean; children: ReactNode }) {
  const droits = useDroits();
  if (admin ? droits.admin : droits.ecrire) return <>{children}</>;
  return <p className="py-20 text-center text-encre-3">{admin ? 'Page réservée à l’administrateur.' : 'Page réservée aux membres.'}</p>;
}

function App() {
  const { connecte, definir } = useSession();

  useEffect(() => {
    quandDeconnecte(() => definir(false));
    api
      .etatSession()
      .then((r) => definir(r.connecte, r.compte ?? null))
      // Hors ligne : on montre l'app, les lectures en cache restent disponibles.
      .catch(() => definir(true));
  }, [definir]);

  if (connecte === null) return null;
  if (!connecte) return <Connexion />;

  return (
    <Coquille>
      <Switch>
        <Route path="/" component={Accueil} />
        <Route path="/fil" component={Fil} />
        <Route path="/briefing">{() => <Briefing />}</Route>
        <Route path="/briefing/:date">{(p) => <Briefing date={p.date} />}</Route>
        <Route path="/dossiers">
          {() => (
            <Reserve>
              <Dossiers />
            </Reserve>
          )}
        </Route>
        <Route path="/dossiers/:id">
          {(p) => (
            <Reserve>
              <DossierPage id={p.id} />
            </Reserve>
          )}
        </Route>
        <Route path="/atelier">
          {() => (
            <Reserve>
              <Atelier />
            </Reserve>
          )}
        </Route>
        <Route path="/atelier/carnet">
          {() => (
            <Reserve>
              <Carnet />
            </Reserve>
          )}
        </Route>
        <Route path="/atelier/:id">
          {(p) => (
            <Reserve>
              <PiecePage id={p.id} />
            </Reserve>
          )}
        </Route>
        <Route path="/autres">
          {() => (
            <Reserve>
              <Autres />
            </Reserve>
          )}
        </Route>
        <Route path="/autres/:id">
          {(p) => (
            <Reserve>
              <PublicationPage id={p.id} />
            </Reserve>
          )}
        </Route>
        <Route path="/comptes">
          {() => (
            <Reserve admin>
              <Comptes />
            </Reserve>
          )}
        </Route>
        <Route path="/semaine">{() => <Semaine />}</Route>
        <Route path="/semaine/:lundi">{(p) => <Semaine semaine={p.lundi} />}</Route>
        <Route path="/catalogue" component={Catalogue} />
        <Route path="/carte">
          {() => (
            <Suspense fallback={<Squelettes nombre={3} />}>
              <Carte />
            </Suspense>
          )}
        </Route>
        <Route path="/grands-dossiers" component={GrandsDossiers} />
        <Route path="/grands-dossiers/:id/:onglet?">{(p) => <GrandDossier id={p.id} onglet={p.onglet} />}</Route>
        <Route path="/sources">
          {() => (
            <Reserve>
              <Sources />
            </Reserve>
          )}
        </Route>
        <Route>
          <p className="py-20 text-center text-encre-3">Page introuvable.</p>
        </Route>
      </Switch>
    </Coquille>
  );
}

createRoot(document.getElementById('racine')!).render(
  <StrictMode>
    <App />
    <Messages />
  </StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js'));
}
