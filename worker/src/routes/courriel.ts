/**
 * Liens des mails, sans session : confirmer une adresse, se désinscrire. La désinscription se fait
 * par un bouton (POST) : les antivirus des messageries ouvrent les liens (GET) tout seuls. Le POST
 * sert aussi la désinscription en un clic des messageries (RFC 8058, List-Unsubscribe-Post).
 */
import { Hono } from 'hono';
import { confirmerAbonnement, desinscrireParJeton } from '../db/abonnements.ts';
import { pageSimple } from '../courriel.ts';
import type { Contexte } from '../env.ts';

export const courriel = new Hono<Contexte>();

const echapper = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jetonDe = (j: string | undefined) => (j && /^[\w-]{20,64}$/.test(j) ? j : null);

courriel.get('/confirmer', async (c) => {
  const jeton = jetonDe(c.req.query('j'));
  const email = jeton ? await confirmerAbonnement(c.env.DB, jeton) : null;
  if (!email) return c.html(pageSimple('Lien périmé', '<p>Ce lien ne vaut plus : redemande l’abonnement depuis la page Briefing.</p>'), 404);
  return c.html(pageSimple('Adresse confirmée', `<p>Le briefing arrivera chaque matin à <strong>${echapper(email)}</strong>.</p>`));
});

courriel.get('/desinscrire', (c) => {
  const jeton = jetonDe(c.req.query('j'));
  if (!jeton) return c.html(pageSimple('Lien périmé', '<p>Ce lien ne vaut plus.</p>'), 404);
  return c.html(
    pageSimple(
      'Se désinscrire',
      `<p>Ne plus recevoir le briefing par mail ?</p>
<form method="post"><button style="font:inherit;background:#111;color:#fff;border:0;padding:10px 18px;border-radius:8px;cursor:pointer">Me désinscrire</button></form>`,
    ),
  );
});

courriel.post('/desinscrire', async (c) => {
  const jeton = jetonDe(c.req.query('j'));
  const email = jeton ? await desinscrireParJeton(c.env.DB, jeton) : null;
  return c.html(
    pageSimple(
      'Désinscription faite',
      email ? `<p><strong>${echapper(email)}</strong> ne recevra plus le briefing.</p>` : '<p>Cette adresse n’était déjà plus inscrite.</p>',
    ),
  );
});
