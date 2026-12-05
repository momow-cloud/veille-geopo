/**
 * Envoi des mails par le serveur SMTP de Gmail (compte de MOH, environ 500 mails par jour), depuis
 * le Worker (sockets TCP de Cloudflare, bibliothèque worker-mailer). Secrets : GMAIL_ADRESSE et
 * GMAIL_MOT_DE_PASSE (mot de passe d'application Google, pas celui du compte). Variable : COURRIEL_NOM
 * (nom affiché). Sans les deux secrets, rien ne part et le bloc « Par mail » n'apparaît pas.
 */
import { WorkerMailer } from 'worker-mailer';
import { rendreMarkdown } from '@veille/shared/markdown';
import { destinataires, reserverEnvoi } from './db/abonnements.ts';
import { lireBriefing } from './db/lecture.ts';
import type { Env } from './env.ts';

/** Une seule connexion SMTP par briefing ; la limite est le quota de Gmail, pas le Worker. */
export const ENVOIS_MAX_PAR_APPEL = 100;

export const courrielDisponible = (env: Env): boolean => Boolean(env.GMAIL_ADRESSE && env.GMAIL_MOT_DE_PASSE);

export interface Courriel {
  a: string;
  sujet: string;
  html: string;
  texte: string;
  /** Lien de désinscription en un clic (en-têtes List-Unsubscribe, exigés par Gmail). */
  desinscription?: string;
}

/** Une connexion ouverte : plusieurs mails, puis fermer. */
export interface SessionCourriel {
  envoyer(m: Courriel): Promise<void>;
  fermer(): Promise<void>;
}

/** Transport SMTP. Objet modifiable : les tests remplacent `ouvrir` (pas de vrai Gmail). */
export const transport = {
  async ouvrir(env: Env): Promise<SessionCourriel> {
    if (!courrielDisponible(env)) throw new Error('envoi de mails non configuré');
    const mailer = await WorkerMailer.connect({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      credentials: { username: env.GMAIL_ADRESSE!, password: env.GMAIL_MOT_DE_PASSE!.replace(/\s+/g, '') },
      authType: 'plain',
      socketTimeoutMs: 15_000,
      responseTimeoutMs: 15_000,
    });
    const from = { name: env.COURRIEL_NOM || 'Veille géopolitique', email: env.GMAIL_ADRESSE! };
    return {
      envoyer: (m) =>
        mailer.send({
          from,
          to: { email: m.a },
          subject: m.sujet,
          html: m.html,
          text: m.texte,
          ...(m.desinscription
            ? { headers: { 'List-Unsubscribe': `<${m.desinscription}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }
            : {}),
        }),
      fermer: () => mailer.close(),
    };
  },
};

/** Un mail seul (confirmation d'adresse). */
export async function envoyerCourriel(env: Env, m: Courriel): Promise<void> {
  const session = await transport.ouvrir(env);
  try {
    await session.envoyer(m);
  } finally {
    await session.fermer().catch(() => {});
  }
}

const echapper = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** « samedi 5 décembre 2026 » pour « 2026-12-05 ». */
export const dateLongue = (date: string): string =>
  new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${date}T12:00:00Z`),
  );

/** Gabarit commun : une colonne, styles en ligne (les messageries ignorent souvent les feuilles). */
function gabarit(titre: string, corps: string, pied: string): string {
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${echapper(titre)}</title>
<style>
  .corps h2{font-size:18px;margin:28px 0 8px;color:#111}
  .corps h3{font-size:16px;margin:20px 0 6px;color:#111}
  .corps p,.corps li{font-size:15px;line-height:1.55;color:#222}
  .corps ul,.corps ol{padding-left:20px}
  .corps li{margin:0 0 8px}
  .corps a{color:#1d4ed8}
  .corps .sources{font-size:12px;color:#666}
</style></head>
<body style="margin:0;background:#f4f4f2;font-family:Georgia,'Times New Roman',serif">
<div style="max-width:640px;margin:0 auto;padding:24px 20px;background:#ffffff">
<p style="font:600 12px/1.4 Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#888;margin:0 0 4px">Veille géopolitique</p>
<h1 style="font-size:22px;margin:0 0 16px;color:#111">${echapper(titre)}</h1>
<div class="corps">${corps}</div>
<hr style="border:0;border-top:1px solid #ddd;margin:32px 0 12px">
<p style="font:12px/1.5 Arial,sans-serif;color:#777;margin:0">${pied}</p>
</div></body></html>`;
}

/** Version texte : le Markdown du briefing, déjà lisible tel quel. */
const enTexte = (md: string) => md.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1 ($2)');

export function courrielConfirmation(origine: string, email: string, jeton: string): Courriel {
  const lien = `${origine}/api/courriel/confirmer?j=${encodeURIComponent(jeton)}`;
  return {
    a: email,
    sujet: 'Confirme ton abonnement au briefing',
    html: gabarit(
      'Confirme ton adresse',
      `<p>Pour recevoir le briefing chaque matin à cette adresse, confirme-la :</p>
<p><a href="${echapper(lien)}" style="display:inline-block;background:#111;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-family:Arial,sans-serif">Confirmer mon adresse</a></p>`,
      'Tu n’as rien demandé ? Ignore ce mail : sans confirmation, rien ne t’est envoyé.',
    ),
    texte: `Pour recevoir le briefing chaque matin à cette adresse, ouvre ce lien :\n${lien}\n\nTu n’as rien demandé ? Ignore ce mail.`,
  };
}

export function courrielBriefing(origine: string, email: string, jeton: string, date: string, contenu: string): Courriel {
  const desinscription = `${origine}/api/courriel/desinscrire?j=${encodeURIComponent(jeton)}`;
  const enLigne = `${origine}/briefing/${date}`;
  const corps = rendreMarkdown(contenu, { sourcesEnFin: true })
    .replace(/ target="_blank" rel="noopener noreferrer"/g, '')
    // Les sources regroupées en fin de puce sont accolées (une espace au mieux) : un point les sépare.
    .replace(/<\/a> ?<a /g, '</a> · <a ');
  return {
    a: email,
    sujet: `Briefing du ${dateLongue(date)}`,
    html: gabarit(
      `Briefing du ${dateLongue(date)}`,
      corps,
      `Rédigé à partir de titres et chapôs : vérifie à la source avant de citer. ` +
        `<a href="${echapper(enLigne)}" style="color:#777">Lire dans l’app</a> · ` +
        `<a href="${echapper(desinscription)}" style="color:#777">Se désinscrire</a>`,
    ),
    texte: `${enTexte(contenu)}\n\n—\nLire dans l’app : ${enLigne}\nSe désinscrire : ${desinscription}`,
    desinscription,
  };
}

/**
 * Envoie le briefing de `date` aux abonnés confirmés qui ne l'ont pas encore reçu (version
 * publique aux visiteurs, commune à MOH et aux membres). Une erreur d'envoi n'arrête pas les autres.
 */
export async function envoyerBriefingDuJour(env: Env, origine: string, date: string, publique: boolean): Promise<{ envoyes: number; echecs: number }> {
  if (!courrielDisponible(env)) return { envoyes: 0, echecs: 0 };
  const briefing = await lireBriefing(env.DB, date, publique);
  if (!briefing) return { envoyes: 0, echecs: 0 };
  const liste = (await destinataires(env.DB, date, publique)).slice(0, ENVOIS_MAX_PAR_APPEL);
  let envoyes = 0;
  let echecs = 0;
  // Une connexion pour toute la liste ; après une erreur, on en rouvre une (la session peut être cassée).
  let session: SessionCourriel | null = null;
  for (const d of liste) {
    try {
      session ??= await transport.ouvrir(env);
      await session.envoyer(courrielBriefing(origine, d.email, d.jeton, date, briefing.contenu));
      await reserverEnvoi(env.DB, d.email, date);
      envoyes++;
    } catch (e) {
      echecs++;
      console.error(`Briefing par mail non envoyé (abonné ${d.jeton.slice(0, 6)}…) : ${(e as Error).message}`);
      await session?.fermer().catch(() => {});
      session = null;
    }
  }
  await session?.fermer().catch(() => {});
  return { envoyes, echecs };
}

/** Petite page HTML rendue par les liens des mails (confirmation, désinscription). */
export function pageSimple(titre: string, corps: string): string {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${echapper(titre)}</title><meta name="robots" content="noindex"></head>
<body style="margin:0;font-family:system-ui,sans-serif;background:#f4f4f2;color:#111">
<main style="max-width:480px;margin:12vh auto;padding:28px;background:#fff;border-radius:16px">
<h1 style="font-size:20px;margin:0 0 12px">${echapper(titre)}</h1>${corps}
<p style="margin-top:24px"><a href="/briefing" style="color:#1d4ed8">Ouvrir le briefing</a></p>
</main></body></html>`;
}
