import { lazy, StrictMode, Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Route, Switch } from 'wouter';
import { Coquille } from '@/components/Coquille';
import { Messages, Squelettes } from '@/components/ui';
import { Atelier, Carnet, PiecePage } from '@/pages/Atelier';
import { Briefing } from '@/pages/Briefing';
import { Catalogue } from '@/pages/Catalogue';
import { GrandDossier } from './pages/GrandDossier';
import { Connexion } from '@/pages/Connexion';
import { DossierPage, Dossiers } from '@/pages/Dossiers';
import { Accueil } from '@/pages/Accueil';
import { Fil } from '@/pages/Fil';
import { Semaine } from '@/pages/Semaine';
import { Sources } from '@/pages/Sources';
import { api, quandDeconnecte } from '@/services/api';
import { useSession } from '@/stores';
import './styles.css';

// La carte embarque MapLibre (lourd) : chargée seulement quand on l'ouvre.
const Carte = lazy(() => import('@/pages/Carte').then((m) => ({ default: m.Carte })));

function App() {
  const { connecte, definir } = useSession();

  useEffect(() => {
    quandDeconnecte(() => definir(false));
    api
      .etatSession()
      .then((r) => definir(r.connecte))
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
        <Route path="/dossiers" component={Dossiers} />
        <Route path="/dossiers/:id">{(p) => <DossierPage id={p.id} />}</Route>
        <Route path="/atelier" component={Atelier} />
        <Route path="/atelier/carnet" component={Carnet} />
        <Route path="/atelier/:id">{(p) => <PiecePage id={p.id} />}</Route>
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
        <Route path="/grands-dossiers/:id/:onglet?">{(p) => <GrandDossier id={p.id} onglet={p.onglet} />}</Route>
        <Route path="/sources" component={Sources} />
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
