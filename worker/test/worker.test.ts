import { env, exports } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { transport, type Courriel } from '../src/courriel.ts';
import { dateParis, idArticle, type Article, type Ingestion } from '@veille/shared';

const BASE = 'https://veille.test';
const JETON_INGEST = 'jeton-ingestion-de-test';
const JETON_MCP = 'jeton-mcp-de-test-0123';

function requete(chemin: string, init: RequestInit = {}) {
  return exports.default.fetch(new Request(`${BASE}${chemin}`, init));
}

function json(methode: string, corps: unknown, entetes: Record<string, string> = {}): RequestInit {
  return { method: methode, headers: { 'content-type': 'application/json', ...entetes }, body: JSON.stringify(corps) };
}

async function seConnecter(): Promise<string> {
  const r = await requete('/api/auth/connexion', json('POST', { phrase: 'phrase de passe de test' }));
  expect(r.status).toBe(200);
  const cookie = r.headers.get('set-cookie') ?? '';
  expect(cookie).toMatch(/HttpOnly/i);
  return cookie.split(';')[0] as string;
}

async function api(chemin: string, init: RequestInit = {}) {
  const cookie = await seConnecter();
  const r = await requete(`/api${chemin}`, { ...init, headers: { ...(init.headers as Record<string, string>), cookie } });
  return { statut: r.status, corps: (await r.json()) as Record<string, any> };
}

const ilYa = (heures: number) => new Date(Date.now() - heures * 3_600_000).toISOString();

async function article(url: string, extra: Partial<Article> = {}): Promise<Article> {
  return {
    id: await idArticle(url),
    sourceId: 'rfi',
    url,
    titre: 'Titre',
    resume: '',
    publieLe: ilYa(1),
    langue: 'fr',
    regions: [],
    themes: [],
    payant: false,
    ...extra,
  };
}

async function jeuDeDonnees(): Promise<Ingestion> {
  return {
    sources: [
      { id: 'rfi', nom: 'RFI', url: 'https://rfi.fr/rss', langue: 'fr', type: 'media', payant: false, regions: [], actif: true },
      { id: 'bbc', nom: 'BBC', url: 'https://bbc.co.uk/rss', langue: 'en', type: 'media', payant: false, regions: [], actif: true },
    ],
    sante: [
      { sourceId: 'rfi', ok: true, nbArticles: 3, dureeMs: 120, le: ilYa(0) },
      { sourceId: 'bbc', ok: false, erreur: 'HTTP 403', nbArticles: 0, dureeMs: 80, le: ilYa(0) },
    ],
    articles: [
      await article('https://rfi.fr/a1', { titre: 'Pékin et Taïwan : manœuvres en mer', regions: ['asie-est'], themes: ['conflits-defense'], publieLe: ilYa(3) }),
      await article('https://rfi.fr/a2', { titre: 'Le Sahel après Wagner', resume: 'Africa Corps se déploie au Mali.', regions: ['afrique'], publieLe: ilYa(2) }),
      await article('https://rfi.fr/a3', { titre: 'Sanctions européennes contre la Russie', regions: ['europe', 'russie-eurasie'], themes: ['economie-sanctions'], publieLe: ilYa(1) }),
    ],
  };
}

async function ingerer(donnees: Ingestion, jeton = JETON_INGEST) {
  const r = await requete('/api/ingest', json('POST', donnees, { authorization: `Bearer ${jeton}` }));
  return { statut: r.status, corps: (await r.json()) as Record<string, any> };
}

afterEach(() => vi.restoreAllMocks());

describe('authentification', () => {
  it('refuse l’API sans session', async () => {
    expect((await requete('/api/articles')).status).toBe(401);
  });

  it('refuse une mauvaise phrase de passe puis bloque après 10 échecs', async () => {
    for (let i = 0; i < 10; i++) {
      const r = await requete('/api/auth/connexion', json('POST', { phrase: 'mauvaise' }, { 'cf-connecting-ip': '203.0.113.9' }));
      expect(r.status).toBe(401);
    }
    const r = await requete('/api/auth/connexion', json('POST', { phrase: 'phrase de passe de test' }, { 'cf-connecting-ip': '203.0.113.9' }));
    expect(r.status).toBe(429);
  });

  it('accepte la bonne phrase et un cookie valide, refuse un cookie falsifié', async () => {
    const cookie = await seConnecter();
    expect((await requete('/api/articles', { headers: { cookie } })).status).toBe(200);
    const falsifie = cookie.replace(/\.(\d+)\./, (_, n: string) => `.${Number(n) + 1}.`);
    expect(falsifie).not.toBe(cookie);
    expect((await requete('/api/articles', { headers: { cookie: falsifie } })).status).toBe(401);
    // Changer le compte du jeton casse la signature.
    expect(
      (
        await requete('/api/articles', {
          headers: { cookie: cookie.replace('v2.admin.', 'v2.autre.') },
        })
      ).status,
    ).toBe(401);
  });

  it('garde valides les cookies d’avant les comptes (v1 = MOH)', async () => {
    const { creerJetonSession } = await import('../src/auth.ts');
    const expiration = Date.now() + 86_400_000;
    // Format v1 : « expiration.signature(v1.expiration) ».
    const v2 = await creerJetonSession(env.SESSION_SECRET, 'admin');
    expect(v2.startsWith('v2.admin.')).toBe(true);
    const cle = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', cle, new TextEncoder().encode(`v1.${expiration}`)))))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const r = await requete('/api/auth/etat', {
      headers: { cookie: `veille_session=${expiration}.${sig}` },
    });
    expect(await r.json()).toMatchObject({
      connecte: true,
      compte: { id: 'admin', role: 'admin' },
    });
  });
});

describe('comptes', () => {
  async function connecter(phrase: string): Promise<string> {
    const r = await requete('/api/auth/connexion', json('POST', { phrase }));
    expect(r.status).toBe(200);
    return (r.headers.get('set-cookie') ?? '').split(';')[0] as string;
  }
  async function en(cookie: string, chemin: string, init: RequestInit = {}) {
    const r = await requete(`/api${chemin}`, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), cookie },
    });
    return { statut: r.status, corps: (await r.json()) as Record<string, any> };
  }
  async function creer(nom: string, role: 'membre' | 'visiteur', phrase: string) {
    const r = await api('/comptes', json('POST', { nom, role, phrase }));
    expect(r.statut).toBe(201);
    return r.corps.compte as { id: string };
  }

  it('briefing par mail : compte visiteur partagé, une adresse par personne, rien ne fuite', async () => {
    // Pas de vrai Gmail : une session SMTP factice garde les mails.
    const envoyes: Courriel[] = [];
    vi.spyOn(transport, 'ouvrir').mockImplementation(async () => ({ envoyer: async (m) => void envoyes.push(m), fermer: async () => {} }));
    const compte = await creer('Public', 'visiteur', 'phrase du compte partage');
    // Deux personnes sur le même compte visiteur.
    const alice = await connecter('phrase du compte partage');
    const bob = await connecter('phrase du compte partage');
    const vide = { disponible: true, partage: true, adresses: [] };
    expect((await en(alice, '/abonnement')).corps).toEqual(vide);
    expect((await en(alice, '/abonnement', json('PUT', { email: 'pas une adresse' }))).statut).toBe(400);

    const confirmer = async (cookie: string, email: string) => {
      const r = await en(cookie, '/abonnement', json('PUT', { email }));
      expect(r.statut).toBe(200);
      expect(r.corps.adresses).toEqual([]);
      const mail = envoyes.at(-1)!;
      expect(mail.a).toBe(email.trim().toLowerCase());
      const lien = /href="https:\/\/veille\.test(\/api\/courriel\/confirmer\?j=[^"]+)"/.exec(mail.html)![1]!;
      expect((await requete(lien)).status).toBe(200);
    };
    await confirmer(alice, ' Alice@Exemple.fr ');
    await confirmer(bob, 'bob@exemple.fr');
    expect(envoyes).toHaveLength(2);
    // Bob ne voit pas Alice, et redemander une adresse déjà inscrite ne le lui dit pas (ni ne renvoie de mail).
    expect((await en(bob, '/abonnement')).corps).toEqual(vide);
    const redemande = await en(bob, '/abonnement', json('PUT', { email: 'alice@exemple.fr' }));
    expect(redemande.statut).toBe(200);
    expect(envoyes).toHaveLength(2);
    // Un visiteur ne peut désinscrire personne depuis l'app.
    expect((await en(bob, '/abonnement', json('DELETE', { email: 'alice@exemple.fr' }))).statut).toBe(403);
    expect((await api('/comptes')).corps.comptes.find((c: any) => c.id === compte.id).abonnes).toBe(2);

    // Le briefing du jour part une fois à chacun, dans la version publique ; un ancien ne part pas.
    const ingest = (corps: unknown) => requete('/api/ingest/briefing', json('POST', corps, { authorization: `Bearer ${JETON_INGEST}` }));
    const aujourdhui = dateParis();
    const publique = { date: aujourdhui, modele: 'm', contenu: '## L’essentiel\n- Fait [Le Monde](https://lemonde.fr/a)[DW](https://dw.com/b).', nbArticles: 3, public: true };
    await ingest({ ...publique, public: false, contenu: '## Dossiers suivis\nUkraine' });
    await ingest({ ...publique, date: '2026-01-01' });
    expect(envoyes).toHaveLength(2);
    const r = (await (await ingest(publique)).json()) as any;
    expect(r.courriels).toEqual({ envoyes: 2, echecs: 0 });
    expect(envoyes.slice(2).map((m) => m.a).sort()).toEqual(['alice@exemple.fr', 'bob@exemple.fr']);
    const mailAlice = envoyes.find((m, i) => i >= 2 && m.a === 'alice@exemple.fr')!;
    expect(mailAlice.html).toContain('<a href="https://lemonde.fr/a">Le Monde</a> · <a href="https://dw.com/b">DW</a>');
    expect(mailAlice.html).not.toContain('<button');
    await ingest(publique);
    expect(envoyes).toHaveLength(4);

    // « Recevoir celui d'aujourd'hui » : une fois par adresse et par jour ; adresse inconnue, même réponse, rien ne part.
    expect((await en(bob, '/abonnement/envoi', json('POST', { email: 'alice@exemple.fr' }))).statut).toBe(200);
    expect(envoyes).toHaveLength(5);
    expect(envoyes[4]!.html).not.toContain('Dossiers suivis');
    const inconnue = await en(bob, '/abonnement/envoi', json('POST', { email: 'inconnu@exemple.fr' }));
    expect(inconnue.corps.message).toBe((await en(bob, '/abonnement/envoi', json('POST', { email: 'alice@exemple.fr' }))).corps.message);
    expect(envoyes).toHaveLength(5);

    // Désinscription par le lien du mail : le GET n'agit pas, le POST (bouton ou un clic) oui. Bob reste inscrit.
    const desinscription = mailAlice.desinscription!.replace('https://veille.test', '');
    expect((await requete(desinscription)).status).toBe(200);
    expect((await api('/comptes')).corps.comptes.find((c: any) => c.id === compte.id).abonnes).toBe(2);
    expect((await requete(desinscription, { method: 'POST' })).status).toBe(200);
    expect((await api('/comptes')).corps.comptes.find((c: any) => c.id === compte.id).abonnes).toBe(1);
    expect((await requete('/api/courriel/confirmer?j=jeton-inconnu-0123456789')).status).toBe(404);

    // Un compte personnel voit et gère ses propres adresses.
    await api('/abonnement', json('PUT', { email: 'moh@exemple.fr' }));
    const moi = await api('/abonnement');
    expect(moi.corps).toEqual({ disponible: true, partage: false, adresses: [{ email: 'moh@exemple.fr', confirme: false }] });
    expect((await api('/abonnement', json('DELETE', { email: 'moh@exemple.fr' }))).corps.adresses).toEqual([]);
  });

  it('la phrase désigne le compte et son rôle', async () => {
    await creer('Inès', 'membre', 'phrase du membre ines');
    await creer('Public', 'visiteur', 'phrase des visiteurs');
    const membre = await connecter('phrase du membre ines');
    expect((await en(membre, '/auth/etat')).corps).toMatchObject({
      connecte: true,
      compte: { nom: 'Inès', role: 'membre' },
    });
    const visiteur = await connecter('phrase des visiteurs');
    expect((await en(visiteur, '/auth/etat')).corps.compte.role).toBe('visiteur');
    // Phrase déjà prise (par un compte ou par MOH) : refusée.
    expect(
      (
        await api(
          '/comptes',
          json('POST', {
            nom: 'X',
            role: 'membre',
            phrase: 'phrase du membre ines',
          }),
        )
      ).statut,
    ).toBe(409);
    expect(
      (
        await api(
          '/comptes',
          json('POST', {
            nom: 'X',
            role: 'membre',
            phrase: 'phrase de passe de test',
          }),
        )
      ).statut,
    ).toBe(409);
    expect((await api('/comptes', json('POST', { nom: 'X', role: 'membre', phrase: 'courte' }))).statut).toBe(400);
  });

  it('chacun ses dossiers, ses pièces, ses notes et ses favoris', async () => {
    const r0 = await requete(
      '/api/ingest',
      json('POST', await jeuDeDonnees(), {
        authorization: `Bearer ${JETON_INGEST}`,
      }),
    );
    expect(r0.status).toBe(200);
    await creer('Inès', 'membre', 'phrase du membre ines');
    const membre = await connecter('phrase du membre ines');
    const dossierMoh = (await api('/dossiers', json('POST', { titre: 'Ukraine' }))).corps.dossier;
    await en(membre, '/dossiers', json('POST', { titre: 'Sahel' }));
    expect((await api('/dossiers')).corps.dossiers.map((d: any) => d.titre)).toEqual(['Ukraine']);
    expect((await en(membre, '/dossiers')).corps.dossiers.map((d: any) => d.titre)).toEqual(['Sahel']);
    expect((await en(membre, `/dossiers/${dossierMoh.id}`)).statut).toBe(404);
    expect((await en(membre, `/dossiers/${dossierMoh.id}`, { method: 'DELETE' })).statut).toBe(404);
    expect((await api('/dossiers')).corps.dossiers).toHaveLength(1);

    const piece = (await api('/pieces', json('POST', { titre: 'Brouillon de MOH' }))).corps.piece;
    expect((await en(membre, `/pieces/${piece.id}`)).statut).toBe(404);
    expect((await en(membre, '/pieces')).corps.pieces).toEqual([]);

    const [a1] = (await api('/articles?vue=tout&brut=1')).corps.articles;
    await api(`/articles/${a1.id}/favori`, json('POST', { favori: true }));
    expect((await api('/articles?favoris=1')).corps.articles).toHaveLength(1);
    expect((await en(membre, '/articles?favoris=1')).corps.articles).toHaveLength(0);
    const vuParMembre = (await en(membre, '/articles?vue=tout&brut=1')).corps.articles.find((a: any) => a.id === a1.id);
    expect(vuParMembre.favori).toBe(false);
  });

  it('« Les autres » : seulement les pièces publiées des autres', async () => {
    await creer('Inès', 'membre', 'phrase du membre ines');
    const membre = await connecter('phrase du membre ines');
    await api('/pieces', json('POST', { titre: 'Idée de MOH' }));
    const publiee = (
      await api(
        '/pieces',
        json('POST', {
          titre: 'Analyse publiée',
          statut: 'publie',
          brouillon: 'Texte.',
        }),
      )
    ).corps.piece;
    await en(membre, '/pieces', json('POST', { titre: 'Sa propre analyse', statut: 'publie' }));
    const liste = (await en(membre, '/publications')).corps.publications;
    expect(liste.map((p: any) => [p.titre, p.auteur])).toEqual([['Analyse publiée', 'MOH']]);
    expect((await en(membre, `/publications/${publiee.id}`)).corps.publication.brouillon).toBe('Texte.');
    // En lecture seule : la pièce de MOH n'est pas modifiable par le membre.
    expect((await en(membre, `/pieces/${publiee.id}`, json('PUT', { titre: 'Piraté' }))).statut).toBe(404);
    expect((await api('/publications')).corps.publications.map((p: any) => p.titre)).toEqual(['Sa propre analyse']);
  });

  it('un visiteur lit le fil et le briefing neutre, rien des dossiers', async () => {
    await creer('Public', 'visiteur', 'phrase des visiteurs');
    const visiteur = await connecter('phrase des visiteurs');
    await api('/dossiers', json('POST', { titre: 'Ukraine' }));
    const ingest = (corps: unknown) => requete('/api/ingest/briefing', json('POST', corps, { authorization: `Bearer ${JETON_INGEST}` }));
    await ingest({
      date: '2026-11-17',
      modele: 'm',
      contenu: '## Dossiers suivis\nUkraine…',
      nbArticles: 3,
    });
    await ingest({
      date: '2026-11-17',
      modele: 'm',
      contenu: '## L’essentiel\nNeutre.',
      nbArticles: 3,
      public: true,
    });
    expect((await en(visiteur, '/briefings/dernier')).corps.briefing.contenu).toContain('Neutre');
    expect((await api('/briefings/dernier')).corps.briefing.contenu).toContain('Ukraine');
    expect((await en(visiteur, '/articles')).statut).toBe(200);
    expect((await en(visiteur, '/etat')).corps.dossiers).toEqual([]);
    for (const [methode, chemin] of [
      ['GET', '/dossiers'],
      ['GET', '/pieces'],
      ['GET', '/notes'],
      ['GET', '/publications'],
      ['GET', '/export'],
      ['GET', '/comptes'],
      ['PUT', '/avis'],
      ['POST', '/articles/x/favori'],
      ['POST', '/fronts/f-ukraine/essentiel'],
      ['DELETE', '/jalons/1'],
    ] as const) {
      expect((await en(visiteur, chemin, { method: methode })).statut, `${methode} ${chemin}`).toBe(403);
    }
    const page = await en(visiteur, '/fronts/f-ukraine/page');
    expect(page.statut).toBe(200);
    expect(page.corps.lecture).toEqual([]);
  });

  it('un visiteur reçoit la synthèse de la semaine à la Diploweb, sans dossiers ni angles', async () => {
    await creer('Public', 'visiteur', 'phrase des visiteurs');
    const visiteur = await connecter('phrase des visiteurs');
    await ingerer(await jeuDeDonnees());
    await api('/dossiers', json('POST', { titre: 'Russie : sanctions', motsCles: ['sanctions'], these: 'Elles mordent enfin.' }));
    const espion = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_e, init) => {
      const corps = JSON.stringify(JSON.parse(String(init?.body)));
      expect(corps).toContain('Diploweb');
      expect(corps).toContain('Bonnes nouvelles');
      expect(corps).not.toContain('Elles mordent enfin.');
      return Response.json({ candidates: [{ content: { parts: [{ text: '# Titre\nChapeau.\n\nAu sommaire : Pression sur Moscou ; etc.\n\n## Pression sur Moscou\nEn Russie, les sanctions [a3][a2] pèsent .\n\n```json\n{"angles":[]}\n```' }] } }] });
    });
    const ecrite = await en(visiteur, '/hebdo', json('POST', {}));
    expect(ecrite.statut).toBe(200);
    expect(ecrite.corps.lecture).toMatchObject({ angles: [], contenu: 'Chapeau.\n\nAu sommaire : Pression sur Moscou ; etc.\n\n## Pression sur Moscou\nEn Russie, les sanctions pèsent.' });
    expect((await en(visiteur, '/hebdo')).corps.lecture.contenu).toBe(ecrite.corps.lecture.contenu);
    expect((await en(visiteur, '/hebdo', json('POST', {}))).statut).toBe(409);
    expect(espion).toHaveBeenCalledTimes(1);
    expect((await api('/hebdo')).corps.lecture).toBeNull();
  });

  it('la gestion des comptes et les avis sont réservés à MOH ; supprimer un compte coupe sa session', async () => {
    const ines = await creer('Inès', 'membre', 'phrase du membre ines');
    const membre = await connecter('phrase du membre ines');
    expect((await en(membre, '/comptes')).statut).toBe(403);
    expect((await en(membre, '/avis/bilan')).statut).toBe(403);
    await en(membre, '/dossiers', json('POST', { titre: 'Sahel' }));
    expect((await api('/comptes')).corps.comptes.map((c: any) => [c.nom, c.role, c.dossiers])).toEqual([
      ['MOH', 'admin', 0],
      ['Inès', 'membre', 1],
    ]);
    // Nouvelle phrase : l'ancienne ne marche plus.
    expect((await api(`/comptes/${ines.id}`, json('PUT', { phrase: 'nouvelle phrase ines' }))).statut).toBe(200);
    expect((await requete('/api/auth/connexion', json('POST', { phrase: 'phrase du membre ines' }))).status).toBe(401);
    expect((await api('/comptes/admin', { method: 'DELETE' })).statut).toBe(404);
    expect((await api(`/comptes/${ines.id}`, { method: 'DELETE' })).statut).toBe(200);
    expect((await en(membre, '/dossiers')).statut).toBe(401);
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM dossiers').first('n')).toBe(0);
  });
});

describe('ingestion', () => {
  it('exige le jeton du collecteur', async () => {
    expect((await ingerer(await jeuDeDonnees(), 'mauvais-jeton-0123456789')).statut).toBe(401);
  });

  it('insère les articles une seule fois et enregistre la santé des sources', async () => {
    const donnees = await jeuDeDonnees();
    expect((await ingerer(donnees)).corps).toEqual({ inseres: 3 });
    expect((await ingerer(donnees)).corps).toEqual({ inseres: 0 });

    const { corps } = await api('/sources');
    const parId = Object.fromEntries(corps.sources.map((s: any) => [s.id, s]));
    expect(parId.rfi).toMatchObject({ etat: 'ok', articles7j: 3, echecsConsecutifs: 0 });
    expect(parId.bbc).toMatchObject({ etat: 'panne', derniereErreur: 'HTTP 403', echecsConsecutifs: 2 });

    // Un succès remet le compteur d'échecs à zéro.
    await ingerer({ ...donnees, sante: [{ sourceId: 'bbc', ok: true, nbArticles: 0, dureeMs: 50, le: ilYa(0) }], articles: [] });
    const bbc = (await api('/sources')).corps.sources.find((s: any) => s.id === 'bbc');
    expect(bbc).toMatchObject({ echecsConsecutifs: 0, etat: 'vide', derniereErreur: 'HTTP 403' });

    // Un 429 isolé : « limitée » ; au troisième d'affilée, « panne ».
    const refus = { ...donnees, sante: [{ sourceId: 'bbc', ok: false, erreur: 'HTTP 429', nbArticles: 0, dureeMs: 50, le: ilYa(0) }], articles: [] };
    const etatBbc = async () => (await api('/sources')).corps.sources.find((s: any) => s.id === 'bbc').etat;
    await ingerer(refus);
    expect(await etatBbc()).toBe('limite');
    expect((await api('/etat')).corps.sources).toMatchObject({ limite: 1, panne: 0 });
    await ingerer(refus);
    await ingerer(refus);
    expect(await etatBbc()).toBe('panne');
  });

  it('désactive une source retirée de la configuration', async () => {
    const donnees = await jeuDeDonnees();
    await ingerer(donnees);
    await ingerer({ sources: [donnees.sources[0]!], sante: [], articles: [] });
    const bbc = (await api('/sources')).corps.sources.find((s: any) => s.id === 'bbc');
    expect(bbc.actif).toBe(false);
  });

  it('rejette des données invalides', async () => {
    const r = await ingerer({ articles: [{ id: 'court' }] } as unknown as Ingestion);
    expect(r.statut).toBe(400);
  });

  it('purge les vieux articles mais garde les favoris', async () => {
    const donnees = await jeuDeDonnees();
    const vieux = await article('https://rfi.fr/vieux', { publieLe: ilYa(24 * 400) });
    const vieuxFavori = await article('https://rfi.fr/vieux-favori', { publieLe: ilYa(24 * 400) });
    await ingerer({ sources: [], sante: [], articles: [vieux, vieuxFavori] });
    await api(`/articles/${vieuxFavori.id}/favori`, json('POST', { favori: true }));
    await ingerer(donnees); // une ingestion avec sources déclenche la purge
    const ids = (await api('/articles?limite=100')).corps.articles.map((a: any) => a.id);
    expect(ids).not.toContain(vieux.id);
    expect(ids).toContain(vieuxFavori.id);
  });
});

describe('fil d’articles', () => {
  it('trie par date, filtre par région et thème', async () => {
    await ingerer(await jeuDeDonnees());
    const tous = (await api('/articles')).corps.articles;
    expect(tous.map((a: any) => a.titre)[0]).toMatch(/Sanctions/);
    expect(tous[0]).toMatchObject({ sourceNom: 'RFI', regions: ['europe', 'russie-eurasie'] });
    expect((await api('/articles?regions=afrique')).corps.articles).toHaveLength(1);
    expect((await api('/articles?regions=afrique,asie-est')).corps.articles).toHaveLength(2);
    expect((await api('/articles?themes=economie-sanctions')).corps.articles).toHaveLength(1);
    expect((await api('/articles?sources=bbc')).corps.articles).toHaveLength(0);
  });

  it('cherche sans tenir compte des accents ni de la casse', async () => {
    await ingerer(await jeuDeDonnees());
    expect((await api('/articles?q=pekin')).corps.articles).toHaveLength(1);
    expect((await api('/articles?q=TAIWAN')).corps.articles).toHaveLength(1);
    expect((await api('/articles?q=mali')).corps.articles).toHaveLength(1); // dans le résumé
    expect((await api('/articles?q=sanction')).corps.articles).toHaveLength(1); // préfixe
    expect((await api('/articles?q=sahel%20-wagner')).corps.articles).toHaveLength(0);
    expect((await api('/articles?q=%22)%20OR')).statut).toBe(200); // saisie hostile sans erreur
  });

  it('cible par groupes de mots-clés (OU dans un groupe, ET entre groupes) et compte par cible', async () => {
    await ingerer(await jeuDeDonnees());
    const titres = async (chemin: string) => (await api(chemin)).corps.articles.map((a: any) => a.titre);
    expect(await titres('/articles?mots=taiwan|wagner')).toHaveLength(2);
    expect(await titres(`/articles?mots=${encodeURIComponent('pekin|russie')}&mots=sanction`)).toEqual(['Sanctions européennes contre la Russie']);
    expect(await titres(`/articles?mots=${encodeURIComponent('"mal"')}`)).toHaveLength(0); // exact : « mal » n'attrape pas « Mali »
    expect(await titres('/articles?mots=mali&regions=afrique')).toEqual(['Le Sahel après Wagner']);
    const { statut, corps } = await api(
      '/catalogue/comptes',
      json('POST', { cibles: [{ id: 'chine', mots: ['pekin', 'chine'] }, { id: 'afrique', regions: ['afrique'] }, { id: 'vide', mots: ['groenland'] }, { id: 'eco', themes: ['economie-sanctions'] }] }),
    );
    expect(statut).toBe(200);
    expect(corps.comptes).toEqual({ chine: 1, afrique: 1, vide: 0, eco: 1 });
    expect((await api('/catalogue/comptes', json('POST', {}))).statut).toBe(400);
    // Fenêtre réglable (la carte compare 24 h et 7 jours).
    await ingerer({ sources: [], sante: [], articles: [await article('https://rfi.fr/pekin-avant-hier', { titre: 'Pékin hausse le ton', publieLe: ilYa(50) })] });
    const fenetre = async (jours: unknown) => (await api('/catalogue/comptes', json('POST', { cibles: [{ id: 'chine', mots: ['pekin'] }], jours }))).corps.comptes.chine;
    expect(await fenetre(1)).toBe(1);
    expect(await fenetre(7)).toBe(2);
    expect(await fenetre(undefined)).toBe(2);
    expect(await fenetre(0)).toBe(1); // borné à 1 jour
  });

  it('pagine avec un curseur', async () => {
    await ingerer(await jeuDeDonnees());
    const p1 = (await api('/articles?limite=2')).corps;
    expect(p1.articles).toHaveLength(2);
    expect(p1.suivant).toBeTruthy();
    const p2 = (await api(`/articles?limite=2&avant=${encodeURIComponent(p1.suivant)}`)).corps;
    expect(p2.articles).toHaveLength(1);
    expect(p2.suivant).toBeNull();
  });

  it('marque et filtre les favoris', async () => {
    const donnees = await jeuDeDonnees();
    await ingerer(donnees);
    const id = donnees.articles[1]!.id;
    expect((await api(`/articles/${id}/favori`, json('POST', { favori: true }))).statut).toBe(200);
    const favoris = (await api('/articles?favoris=1')).corps.articles;
    expect(favoris.map((a: any) => a.id)).toEqual([id]);
    expect((await api('/articles/inexistant/favori', json('POST', { favori: true }))).statut).toBe(404);
  });

  it('ouvre une affaire de plus de 100 articles (limite de variables de D1)', async () => {
    const donnees = await jeuDeDonnees();
    donnees.articles = await Promise.all(
      Array.from({ length: 150 }, (_, i) => article(`https://rfi.fr/affaire-${i}`, { titre: `Épisode ${i}`, publieLe: ilYa(1 + i / 10) })),
    );
    await ingerer(donnees);
    const ids = donnees.articles.map((a) => a.id);
    const sujet = ids.at(-1)!;
    await env.DB.prepare('INSERT INTO sujets (id, titre, maj_le) VALUES (?, ?, ?)').bind(sujet, 'Affaire longue', ilYa(0)).run();
    await env.DB.prepare('UPDATE articles SET sujet_id = ?').bind(sujet).run();
    await api(`/articles/${sujet}/favori`, json('POST', { favori: true }));
    const r = await api(`/sujets/${sujet}`);
    expect(r.statut).toBe(200);
    expect(r.corps.articles).toHaveLength(150);
    expect(r.corps.articles.find((a: any) => a.id === sujet).favori).toBe(true);
  });
});

describe('dossiers, notes et pièces', () => {
  it('un dossier filtre le fil par ses mots-clés', async () => {
    await ingerer(await jeuDeDonnees());
    const { statut, corps } = await api('/dossiers', json('POST', { titre: 'Détroit de Taïwan', etat: 'Je connais le statu quo.', motsCles: ['taiwan', 'mer de Chine'] }));
    expect(statut).toBe(201);
    const articles = (await api(`/articles?dossier=${corps.dossier.id}`)).corps.articles;
    expect(articles.map((a: any) => a.titre)).toEqual(['Pékin et Taïwan : manœuvres en mer']);
    expect((await api('/dossiers', json('POST', { titre: '' }))).statut).toBe(400);
  });

  it('crée, modifie et supprime notes et pièces', async () => {
    const donnees = await jeuDeDonnees();
    await ingerer(donnees);
    const piece = (await api('/pieces', json('POST', { titre: 'Le Sahel sans la France', articleIds: [donnees.articles[1]!.id] }))).corps.piece;
    expect(piece.statut).toBe('idee');
    const note = (await api('/notes', json('POST', { texte: 'Comparer avec 2013', pieceId: piece.id, articleIds: [donnees.articles[1]!.id] }))).corps.note;
    expect(note.origine).toBe('app');

    const detail = (await api(`/pieces/${piece.id}`)).corps;
    expect(detail.articles).toHaveLength(1);
    expect(detail.notes.map((n: any) => n.id)).toEqual([note.id]);

    const modifiee = (await api(`/pieces/${piece.id}`, json('PUT', { ...piece, statut: 'plan', these: 'Thèse' }))).corps.piece;
    expect(modifiee).toMatchObject({ statut: 'plan', these: 'Thèse', publieLe: null, lien: '' });

    // Publication : la date est posée par le Worker, gardée ensuite, corrigeable, effacée si on revient en arrière.
    const publiee = (await api(`/pieces/${piece.id}`, json('PUT', { ...modifiee, statut: 'publie', lien: 'https://exemple.fr/sahel' }))).corps.piece;
    expect(publiee.publieLe).toBe(new Date().toISOString().slice(0, 10));
    expect(publiee.lien).toBe('https://exemple.fr/sahel');
    const corrigee = (await api(`/pieces/${piece.id}`, json('PUT', { ...publiee, publieLe: '2026-11-02' }))).corps.piece;
    expect(corrigee.publieLe).toBe('2026-11-02');
    expect((await api(`/pieces/${piece.id}`, json('PUT', { ...corrigee, publieLe: null }))).corps.piece.publieLe).toBe('2026-11-02');
    expect((await api(`/pieces/${piece.id}`, json('PUT', { ...corrigee, lien: 'javascript:alert(1)' }))).statut).toBe(400);
    expect((await api(`/pieces/${piece.id}`, json('PUT', { ...corrigee, statut: 'redaction' }))).corps.piece.publieLe).toBeNull();

    expect((await api(`/notes?article=${donnees.articles[1]!.id}`)).corps.notes).toHaveLength(1);
    expect((await api(`/pieces/${piece.id}`, { method: 'DELETE' })).statut).toBe(200);
    expect((await api('/notes')).corps.notes[0].pieceId).toBeNull();
  });

  it('l’atelier appelle Gemini, résout les références et garde l’historique', async () => {
    const donnees = await jeuDeDonnees();
    await ingerer(donnees);
    const piece = (await api('/pieces', json('POST', { titre: 'Sanctions', these: 'Elles ne mordent plus', articleIds: [donnees.articles[2]!.id] }))).corps.piece;

    const espion = vi.spyOn(globalThis, 'fetch').mockImplementation(async (entree) => {
      expect(String(entree instanceof Request ? entree.url : entree)).toContain('generativelanguage.googleapis.com');
      return Response.json({ candidates: [{ content: { parts: [{ text: '- Objection forte [a1]. Inventée [a7].' }] } }] });
    });
    const { statut, corps } = await api(`/pieces/${piece.id}/ia`, json('POST', { action: 'contradiction' }));
    expect(statut).toBe(200);
    expect(espion).toHaveBeenCalledTimes(1);
    const envoye = JSON.parse(String((espion.mock.calls[0]![1] as RequestInit).body));
    expect(envoye.contents[0].parts[0].text).toContain('Elles ne mordent plus');
    expect(corps.sortie.contenu).toBe('- Objection forte [RFI](https://rfi.fr/a3). Inventée.');

    expect((await api(`/pieces/${piece.id}`)).corps.ia).toHaveLength(1);
    expect((await api(`/pieces/${piece.id}/ia`, json('POST', { action: 'inconnue' }))).statut).toBe(400);
  });

  it('traduit à la demande, met en cache et laisse le français tel quel', async () => {
    const donnees = await jeuDeDonnees();
    const anglais = await article('https://bbc.co.uk/x1', { sourceId: 'bbc', langue: 'en', titre: 'NATO summit in Vilnius', resume: 'Leaders meet.' });
    await ingerer({ ...donnees, articles: [...donnees.articles, anglais] });
    const francais = donnees.articles[0]!.id;

    const espion = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_entree, init) => {
      const envoye = JSON.parse(String((init as RequestInit).body));
      expect(envoye.contents[0].parts[0].text).toContain('NATO summit');
      expect(envoye.contents[0].parts[0].text).not.toContain('Pékin');
      return Response.json({ candidates: [{ content: { parts: [{ text: '{"traductions":[{"ref":"a1","titre":"Sommet de l’OTAN à Vilnius","resume":"Les dirigeants se réunissent."}]}' }] } }] });
    });
    const premier = await api('/traductions', json('POST', { ids: [anglais.id, francais] }));
    expect(premier.statut).toBe(200);
    expect(premier.corps.traductions).toEqual({ [anglais.id]: { titre: 'Sommet de l’OTAN à Vilnius', resume: 'Les dirigeants se réunissent.' }, [francais]: null });

    const second = await api('/traductions', json('POST', { ids: [anglais.id] }));
    expect(second.corps.traductions[anglais.id].titre).toBe('Sommet de l’OTAN à Vilnius');
    expect(espion).toHaveBeenCalledTimes(1);
    expect((await api('/traductions', json('POST', {}))).statut).toBe(400);
  });

  it('lit la page d’un article au clic, sans rien écrire en base', async () => {
    const corps = `<html><head><meta charset="utf-8"></head><body><article>${'<p>Les frappes ont visé le réseau ferré de Nikopol pendant la nuit.</p>'.repeat(40)}</article></body></html>`;
    const donnees = await jeuDeDonnees();
    const directe = await article('https://rfi.fr/lecture-directe');
    const google = await article('https://news.google.com/rss/articles/CBMiABC?oc=5');
    const bloquee = await article('https://rfi.fr/lecture-bloquee');
    const courte = await article('https://rfi.fr/lecture-courte');
    await ingerer({ ...donnees, articles: [directe, google, bloquee, courte] });

    const appels: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (entree) => {
      const url = String(entree instanceof Request ? entree.url : entree);
      appels.push(url);
      if (url === 'https://rfi.fr/lecture-directe') return new Response(corps, { headers: { 'content-type': 'text/html; charset=utf-8' } });
      if (url === 'https://rfi.fr/lecture-courte') return new Response('<p>Accès refusé</p>', { headers: { 'content-type': 'text/html' } });
      return new Response('bloqué', { status: 403 });
    });

    const r1 = await api(`/articles/${directe.id}/texte`);
    expect(r1.statut).toBe(200);
    expect(r1.corps).toMatchObject({ source: 'directe', url: 'https://rfi.fr/lecture-directe' });
    expect(r1.corps.html).toContain('Nikopol');
    expect((await api(`/articles/${bloquee.id}/texte`)).statut).toBe(422);
    expect((await api(`/articles/${courte.id}/texte`)).statut).toBe(422);
    // Lien Google News pas encore décodé : le Worker ne va pas chez Google (429 depuis Cloudflare).
    expect((await api(`/articles/${google.id}/texte`)).statut).toBe(422);
    expect(appels.some((u) => u.includes('google'))).toBe(false);
    expect((await api('/articles/inconnu/texte')).statut).toBe(404);
    expect(await env.DB.prepare("SELECT count(*) n FROM articles WHERE resume LIKE '%Nikopol%'").first('n')).toBe(0);
  });

  it('remplace les liens Google News par l’adresse décodée, sans changer l’identifiant', async () => {
    const donnees = await jeuDeDonnees();
    const google = await article('https://news.google.com/rss/articles/CBMiXYZ?oc=5');
    await ingerer({ ...donnees, articles: [google] });
    const jeton = { authorization: `Bearer ${JETON_INGEST}` };
    const liste = await requete('/api/ingest/liens-google', { headers: jeton });
    expect(((await liste.json()) as any).liens).toEqual([{ id: google.id, url: google.url }]);
    const r = await requete('/api/ingest/liens-google', json('POST', { liens: [{ id: google.id, url: 'https://www.reuters.com/vrai' }] }, jeton));
    expect(await r.json()).toEqual({ remplaces: 1 });
    // La collecte suivante renvoie le lien Google : il ne remplace pas l’adresse décodée.
    await ingerer({ ...donnees, articles: [google] });
    expect(await env.DB.prepare('SELECT url FROM articles WHERE id = ?').bind(google.id).first('url')).toBe('https://www.reuters.com/vrai');
    expect((await requete('/api/ingest/liens-google', json('POST', { liens: [{ id: 'x', url: 'javascript:alert(1)' }] }, jeton))).status).toBe(400);
  });

  it('l’export contient tout ce que l’utilisateur a écrit', async () => {
    await api('/notes', json('POST', { texte: 'Note à sauvegarder' }));
    const { corps } = await api('/export');
    expect(corps.notes.some((n: any) => n.texte === 'Note à sauvegarder')).toBe(true);
  });
});

describe('état général', () => {
  it('compte les articles 24 h par région et par dossier, et l’état des sources', async () => {
    await ingerer(await jeuDeDonnees());
    await api('/dossiers', json('POST', { titre: 'Taïwan', motsCles: ['taiwan'] }));
    const { corps } = await api('/etat');
    expect(corps.articles24h).toBe(3);
    expect(corps.regions24h).toMatchObject({ afrique: 1, 'asie-est': 1, europe: 1, maghreb: 0 });
    expect(corps.themes24h['economie-sanctions']).toBe(1);
    expect(corps.sources).toEqual({ ok: 1, vide: 0, limite: 0, panne: 1 });
    expect(corps.dossiers).toEqual([expect.objectContaining({ titre: 'Taïwan', nouveaux24h: 1 })]);
    expect(corps.briefingDuJour).toBeNull();
    expect(corps.derniereCollecte).toBeTruthy();
  });
});

describe('briefing', () => {
  it('le contexte contient les articles récents, les dossiers et le briefing de la veille', async () => {
    await ingerer(await jeuDeDonnees());
    await api('/dossiers', json('POST', { titre: 'Sahel', motsCles: ['sahel'] }));
    const auth = { authorization: `Bearer ${JETON_INGEST}` };
    await requete('/api/ingest/briefing', json('POST', { date: '2020-01-01', modele: 'm', contenu: 'Hier', nbArticles: 1 }, auth));

    const contexte = (await (await requete('/api/ingest/contexte?heures=24', { headers: auth })).json()) as any;
    expect(contexte.articles).toHaveLength(3);
    expect(contexte.articles[0]).toMatchObject({ source: 'RFI' });
    expect(contexte.dossiers.map((d: any) => d.titre)).toContain('Sahel');
    expect(contexte.briefingPrecedent).toBe('Hier');
    expect(contexte.dernierBriefing).toBe('2020-01-01');

    const r = await requete('/api/ingest/briefing', json('POST', { date: '2026-11-14', modele: 'gemini-x', contenu: '## L’essentiel', nbArticles: 3 }, auth));
    expect(r.status).toBe(200);
    expect((await api('/briefings/dernier')).corps.briefing).toMatchObject({ date: '2026-11-14', contenu: '## L’essentiel' });
    expect((await api('/briefings')).corps.dates).toEqual(['2026-11-14', '2020-01-01']);
  });
});

describe('MCP', () => {
  const rpc = (corps: unknown, chemin = '/mcp', jeton: string | null = JETON_MCP) =>
    requete(chemin, json('POST', corps, jeton ? { authorization: `Bearer ${jeton}`, accept: 'application/json, text/event-stream' } : {}));

  it('refuse sans jeton, accepte le jeton dans l’URL', async () => {
    expect((await rpc({ jsonrpc: '2.0', id: 1, method: 'ping' }, '/mcp', null)).status).toBe(401);
    expect((await rpc({ jsonrpc: '2.0', id: 1, method: 'ping' }, `/mcp/${JETON_MCP}`, null)).status).toBe(200);
  });

  it('initialise, liste les outils et répond 202 aux notifications', async () => {
    const init = (await (await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } })).json()) as any;
    expect(init.result.protocolVersion).toBe('2025-06-18');
    expect(init.result.capabilities.tools).toBeDefined();
    expect((await rpc({ jsonrpc: '2.0', method: 'notifications/initialized' })).status).toBe(202);

    const liste = (await (await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).json()) as any;
    const noms = liste.result.tools.map((t: any) => t.name);
    expect(noms).toEqual(expect.arrayContaining(['rechercher_articles', 'ajouter_note', 'lister_dossiers', 'creer_dossier', 'modifier_dossier', 'supprimer_dossier', 'lire_briefing', 'etat_des_sources']));
    const recherche = liste.result.tools.find((t: any) => t.name === 'rechercher_articles');
    expect(recherche.inputSchema.type).toBe('object');
    expect(recherche.inputSchema.properties.regions.items.enum).toContain('afrique');
  });

  it('cherche des articles et écrit une note visible dans l’app', async () => {
    const donnees = await jeuDeDonnees();
    await ingerer(donnees);
    const r = (await (await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'rechercher_articles', arguments: { requete: 'sahel' } } })).json()) as any;
    expect(r.result.structuredContent.articles).toHaveLength(1);
    expect(r.result.structuredContent.articles[0]).toMatchObject({ source: 'RFI', url: 'https://rfi.fr/a2' });
    expect(r.result.structuredContent.articles[0].archive).toBeUndefined(); // source gratuite : pas de lien archivé

    const ajout = (await (await rpc({
      jsonrpc: '2.0', id: 4, method: 'tools/call',
      params: { name: 'ajouter_note', arguments: { texte: 'Signal : rotation des contingents', article_ids: [donnees.articles[1]!.id] } },
    })).json()) as any;
    expect(ajout.result.isError).toBeUndefined();
    const notes = (await api('/notes')).corps.notes;
    expect(notes[0]).toMatchObject({ texte: 'Signal : rotation des contingents', origine: 'mcp' });
  });

  it('crée et modifie un dossier, champ par champ', async () => {
    const appel = async (name: string, args: unknown) =>
      ((await (await rpc({ jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name, arguments: args } })).json()) as any).result;

    const cree = await appel('creer_dossier', { titre: 'Ukraine : négociations', etat: 'Thèse : gel du front.', mots_cles: ['Donbass', 'ceasefire'] });
    expect(cree.isError).toBeUndefined();
    const id = cree.structuredContent.dossier.id;
    expect(cree.structuredContent.dossier).toMatchObject({ titre: 'Ukraine : négociations', motsCles: ['Donbass', 'ceasefire'], actif: true });

    const doublon = await appel('creer_dossier', { titre: 'ukraine : NÉGOCIATIONS ' });
    expect(doublon.isError).toBe(true);
    expect(doublon.content[0].text).toContain(id);

    const modifie = await appel('modifier_dossier', { id, ajouter_mots_cles: ['Kushner', 'donbass'], retirer_mots_cles: ['CEASEFIRE'] });
    expect(modifie.structuredContent.dossier).toMatchObject({ titre: 'Ukraine : négociations', etat: 'Thèse : gel du front.', motsCles: ['Donbass', 'Kushner'] });

    const veille = await appel('modifier_dossier', { id, etat: 'Nouvelle thèse.', actif: false });
    expect(veille.structuredContent.dossier).toMatchObject({ etat: 'Nouvelle thèse.', actif: false, motsCles: ['Donbass', 'Kushner'] });

    const lecture = await appel('modifier_dossier', { id, these: 'Gel du front.', indicateurs: ['Cessez-le-feu signé'], front_id: 'f-ukraine' });
    expect(lecture.structuredContent.dossier).toMatchObject({ these: 'Gel du front.', indicateurs: ['Cessez-le-feu signé'], frontId: 'f-ukraine', etat: 'Nouvelle thèse.' });
    expect((await appel('modifier_dossier', { id, actif: true })).structuredContent.dossier.frontId).toBe('f-ukraine');
    expect((await appel('modifier_dossier', { id, front_id: null })).structuredContent.dossier.frontId).toBeNull();
    expect((await appel('modifier_dossier', { id, front_id: 'f-inconnu' })).isError).toBe(true);
    expect((await appel('creer_dossier', { titre: 'Soudan', mots_cles: ['soudan'], front_id: 'f-soudan', indicateurs: ['Prise d’El-Obeid'] })).structuredContent.dossier).toMatchObject({
      frontId: 'f-soudan',
      indicateurs: ['Prise d’El-Obeid'],
    });

    const dossiers = (await api('/dossiers')).corps.dossiers;
    expect(dossiers).toHaveLength(2);
    expect((await appel('modifier_dossier', { id: 'inconnu', actif: true })).isError).toBe(true);
    expect((await appel('modifier_dossier', { id, ajouter_mots_cles: Array.from({ length: 30 }, (_, i) => `mot${i}`) })).isError).toBe(true);
  });

  it('supprime un dossier sur confirmation du titre, en gardant ses notes', async () => {
    const appel = async (name: string, args: unknown) =>
      ((await (await rpc({ jsonrpc: '2.0', id: 11, method: 'tools/call', params: { name, arguments: args } })).json()) as any).result;
    const liste = (await (await rpc({ jsonrpc: '2.0', id: 12, method: 'tools/list' })).json()) as any;
    const outil = liste.result.tools.find((t: any) => t.name === 'supprimer_dossier');
    expect(outil.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true });

    const id = (await appel('creer_dossier', { titre: '[ESSAI] Golfe' })).structuredContent.dossier.id;
    await appel('ajouter_note', { texte: 'À garder', dossier_id: id });

    const mauvais = await appel('supprimer_dossier', { id, titre: 'Autre chose' });
    expect(mauvais.isError).toBe(true);
    expect(mauvais.content[0].text).toContain('[ESSAI] Golfe');
    expect((await api('/dossiers')).corps.dossiers).toHaveLength(1);

    const ok = await appel('supprimer_dossier', { id, titre: '[essai] golfe ' });
    expect(ok.structuredContent).toMatchObject({ supprime: { id, titre: '[ESSAI] Golfe' }, notes_detachees: 1 });
    expect((await api('/dossiers')).corps.dossiers).toHaveLength(0);
    expect((await api('/notes')).corps.notes[0]).toMatchObject({ texte: 'À garder', dossierId: null });
    expect((await appel('supprimer_dossier', { id, titre: '[ESSAI] Golfe' })).isError).toBe(true);
  });

  it('ne se fait pas passer pour un serveur OAuth', async () => {
    for (const chemin of ['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp', '/.well-known/oauth-authorization-server', '/register', '/authorize', '/token']) {
      const r = await requete(chemin);
      expect(r.status, chemin).toBe(404);
      expect(r.headers.get('content-type'), chemin).toContain('application/json');
    }
  });

  it('signale proprement les erreurs', async () => {
    const inconnu = (await (await rpc({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'nope', arguments: {} } })).json()) as any;
    expect(inconnu.error.code).toBe(-32602);
    const invalide = (await (await rpc({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'ajouter_note', arguments: {} } })).json()) as any;
    expect(invalide.result.isError).toBe(true);
    const methode = (await (await rpc({ jsonrpc: '2.0', id: 7, method: 'resources/list' })).json()) as any;
    expect(methode.error.code).toBe(-32601);
    expect((await requete('/mcp', { headers: { authorization: `Bearer ${JETON_MCP}` } })).status).toBe(405);
  });
});

describe('statique', () => {
  it('sert la PWA hors /api', async () => {
    const r = await requete('/');
    expect(r.status).toBe(200);
    expect((await requete('/api/inexistant', { headers: { cookie: await seConnecter() } })).status).toBe(404);
  });
});


describe('sujets', () => {
  const ecrireSujets = (corps: unknown) =>
    requete('/api/ingest/sujets', json('POST', corps, { authorization: `Bearer ${JETON_INGEST}` }));

  it('fournit le contexte au collecteur, groupe le fil par sujet et détaille un sujet', async () => {
    const donnees = await jeuDeDonnees();
    const bbc = await article('https://bbc.co.uk/x', { sourceId: 'bbc', titre: 'Sahel: Africa Corps in Mali', publieLe: ilYa(1.5) });
    await ingerer({ ...donnees, articles: [...donnees.articles, bbc] });
    const [a1, a2, a3] = donnees.articles.map((a) => a.id) as [string, string, string];

    const contexte = await requete('/api/ingest/sujets?heures=48', { headers: { authorization: `Bearer ${JETON_INGEST}` } });
    const ctx = (await contexte.json()) as { articles: { id: string; sujetId: string | null }[] };
    expect(ctx.articles).toHaveLength(4);
    expect(ctx.articles.every((a) => a.sujetId === null)).toBe(true);

    expect(
      (
        await ecrireSujets({
          sujets: [{ id: a2, titre: null }],
          attributions: [
            { articleId: a1, sujetId: a1 },
            { articleId: a2, sujetId: a2 },
            { articleId: bbc.id, sujetId: a2 },
            { articleId: a3, sujetId: a3 },
          ],
        })
      ).status,
    ).toBe(200);
    await ecrireSujets({ sujets: [{ id: a2, titre: 'Africa Corps au Mali' }], apports: [{ articleId: bbc.id, apport: 'Effectifs chiffrés' }] });

    // Fil groupé : 3 lignes, la tête du sujet est l'article le plus récent (BBC).
    const fil = (await api('/articles')).corps.articles as any[];
    expect(fil.map((a) => a.id)).toEqual([a3, bbc.id, a1]);
    expect(fil[1].sujet).toMatchObject({ id: a2, titre: 'Africa Corps au Mali', nbArticles: 2, nbSources: 2, dernierApport: 'Effectifs chiffrés' });
    expect(fil[0].sujet).toBeUndefined();

    // Fil brut et favoris : pas de regroupement.
    expect((await api('/articles?brut=1')).corps.articles).toHaveLength(4);

    const detail = (await api(`/sujets/${a2}`)).corps;
    expect(detail.sujet.titre).toBe('Africa Corps au Mali');
    expect(detail.articles.map((a: any) => [a.id, a.apport, a.redondant])).toEqual([
      [bbc.id, 'Effectifs chiffrés', false],
      [a2, null, false],
    ]);
    expect((await api('/sujets/inconnu')).statut).toBe(404);

    // Fusion : le sujet a3 absorbe a2.
    await ecrireSujets({ fusions: [{ de: a2, vers: a3 }], apports: [{ articleId: a2, apport: null }] });
    const apres = (await api(`/sujets/${a3}`)).corps;
    expect(apres.articles).toHaveLength(3);
    expect(apres.articles.find((a: any) => a.id === a2).redondant).toBe(true);
  });

  it('sépare le fil du jour et les affaires du moment, avec les sujets liés', async () => {
    const donnees = await jeuDeDonnees();
    // Affaire en cours : trois articles de deux sources sur trois jours.
    const ancien = await article('https://rfi.fr/m1', { titre: 'Mali : la junte et Africa Corps', publieLe: ilYa(80) });
    const milieu = await article('https://bbc.co.uk/m2', { sourceId: 'bbc', titre: 'Mali junta and Africa Corps', publieLe: ilYa(30) });
    const recent = await article('https://rfi.fr/m3', { titre: 'Mali : nouveaux combats', regions: ['afrique'], publieLe: ilYa(4) });
    // Sujet voisin : deux articles, trop petit pour « du moment ».
    const v1 = await article('https://rfi.fr/v1', { titre: 'Wagner au Niger', publieLe: ilYa(50) });
    const v2 = await article('https://bbc.co.uk/v2', { sourceId: 'bbc', titre: 'Wagner in Niger', publieLe: ilYa(49) });
    await ingerer({ ...donnees, articles: [...donnees.articles, ancien, milieu, recent, v1, v2] });
    const [a1, a2, a3] = donnees.articles.map((a) => a.id) as [string, string, string];
    await ecrireSujets({
      sujets: [{ id: ancien.id, titre: 'Mali, la junte et Moscou' }, { id: v1.id, titre: null }],
      attributions: [
        ...[ancien, milieu, recent].map((a) => ({ articleId: a.id, sujetId: ancien.id })),
        ...[v1, v2].map((a) => ({ articleId: a.id, sujetId: v1.id })),
      ],
      apports: [{ articleId: recent.id, apport: 'Combats près de Kidal' }],
      liens: [{ id: ancien.id, lies: [v1.id, 'disparu', ancien.id] }],
    });

    // Du jour : les dernières 24 h seulement, groupées (le sujet malien a un article récent).
    const jour = (await api('/articles?vue=jour')).corps.articles as any[];
    expect(jour.map((a) => a.id).sort()).toEqual([a1, a2, a3, recent.id].sort());
    expect(jour.find((a) => a.id === recent.id).sujet.debut).toBe(ancien.publieLe);

    // Du moment : le seul sujet de 3 articles et 2 sources, avec son activité récente.
    const moment = (await api('/articles?vue=moment')).corps;
    expect(moment.suivant).toBeNull();
    expect(moment.articles).toHaveLength(1);
    expect(moment.articles[0]).toMatchObject({ id: recent.id, sujet: { id: ancien.id, titre: 'Mali, la junte et Moscou', nbArticles: 3, nbSources: 2, recents: 2, dernierApport: 'Combats près de Kidal' } });
    // Les filtres s'appliquent aux articles récents du sujet.
    expect((await api('/articles?vue=moment&regions=afrique')).corps.articles).toHaveLength(1);
    expect((await api('/articles?vue=moment&regions=europe')).corps.articles).toHaveLength(0);
    // Chaque combinaison de filtres est mise en cache ; la collecte suivante vide ce cache.
    const enCache = () => env.DB.prepare("SELECT COUNT(*) AS n FROM meta WHERE cle LIKE 'moment:%'").first('n');
    expect(await enCache()).toBe(3);
    expect((await api('/articles?vue=moment')).corps).toEqual(moment);
    await ingerer({ sources: (await jeuDeDonnees()).sources, sante: [], articles: [] });
    expect(await enCache()).toBe(0);

    // Sujets liés : les disparus et soi-même sont écartés.
    const detail = (await api(`/sujets/${ancien.id}`)).corps;
    expect(detail.lies).toEqual([{ id: v1.id, titre: 'Wagner in Niger', nbArticles: 2, fin: v2.publieLe }]);
  });

  it('masque les articles écartés par le tri, sauf dans « Écartés » et les favoris', async () => {
    const donnees = await jeuDeDonnees();
    const sport = await article('https://rfi.fr/sport', { titre: 'Le Mali bat le Sénégal au football', publieLe: ilYa(2) });
    await ingerer({ ...donnees, articles: [...donnees.articles, sport] });
    const [a1, a2, a3] = donnees.articles.map((a) => a.id) as [string, string, string];

    // Le contexte du collecteur porte l'état du tri et le type de source.
    const ctx = (await (await requete('/api/ingest/sujets?heures=48', { headers: { authorization: `Bearer ${JETON_INGEST}` } })).json()) as any;
    expect(ctx.articles.find((a: any) => a.id === sport.id)).toMatchObject({ horsChamp: null, sourceType: 'media' });

    await ecrireSujets({
      sujets: [{ id: a2, titre: null }],
      attributions: [{ articleId: sport.id, sujetId: a2 }, { articleId: a2, sujetId: a2 }],
      tri: [{ articleId: sport.id, horsChamp: true }, { articleId: a1, horsChamp: false }],
    });

    const ids = async (chemin: string) => ((await api(chemin)).corps.articles as any[]).map((a) => a.id);
    expect(await ids('/articles?vue=jour')).toEqual([a3, a2, a1]);
    expect(await ids('/articles?brut=1')).not.toContain(sport.id);
    expect(await ids('/articles?ecartes=1')).toEqual([sport.id]);
    // Le sujet ne compte plus l'article écarté.
    expect((await api(`/sujets/${a2}`)).corps.articles).toHaveLength(1);
    const etat = (await api('/etat')).corps;
    expect(etat).toMatchObject({ articles24h: 3, ecartes24h: 1 });

    await api(`/articles/${sport.id}/favori`, json('POST', { favori: true }));
    expect(await ids('/articles?favoris=1')).toEqual([sport.id]);
  });

  it('exige le jeton du collecteur', async () => {
    expect((await requete('/api/ingest/sujets', json('POST', {}))).status).toBe(401);
  });
});

describe('chronologie des grands dossiers et précédents', () => {
  const auth = { authorization: `Bearer ${JETON_INGEST}` };
  const reponseGemini = (texte: string) => Response.json({ candidates: [{ content: { parts: [{ text: texte }] } }] });

  it('le collecteur lit le contexte, enregistre les jalons et le passage', async () => {
    const vide = (await (await requete('/api/ingest/jalons', { headers: auth })).json()) as any;
    expect(vide).toMatchObject({ dernierPassage: null, recents: {}, dejaJalonnes: [] });
    expect(vide.sansHistoire).toContain('f-ukraine');

    const r = await requete(
      '/api/ingest/jalons',
      json(
        'POST',
        {
          passage: '2026-11-15T07:00:00.000Z',
          jalons: [
            { front: 'f-ukraine', date: '2026-11-14', texte: 'Accord de cessez-le-feu partiel', portee: 'Première trêve', sujetId: 'sujet-1' },
            { front: 'f-inconnu', date: '2026-11-14', texte: 'Ignoré', sujetId: null },
          ],
        },
        auth,
      ),
    );
    expect(((await r.json()) as any).inseres).toBe(1);
    const ctx = (await (await requete('/api/ingest/jalons', { headers: auth })).json()) as any;
    expect(ctx.dernierPassage).toBe('2026-11-15T07:00:00.000Z');
    expect(ctx.recents['f-ukraine']).toEqual([{ date: '2026-11-14', texte: 'Accord de cessez-le-feu partiel', aVerifier: false }]);
    expect(ctx.dejaJalonnes).toEqual(['f-ukraine:sujet-1']);
    expect((await requete('/api/ingest/jalons', json('POST', { passage: 'x', jalons: [{ front: 'f-ukraine', date: '14/11', texte: 'abc' }] }, auth))).status).toBe(400);
  });

  it("le collecteur remplit l'historique d'un grand dossier, une seule fois, « à vérifier »", async () => {
    const avant = (await (await requete('/api/ingest/jalons', { headers: auth })).json()) as any;
    expect(avant.sansHistoire).toContain('f-gaza');
    const r = await requete(
      '/api/ingest/jalons/histoire',
      json('POST', { front: 'f-gaza', jalons: [{ date: '2023-10-07', texte: 'Attaque du Hamas en Israël', portee: 'Ouverture de la guerre', majeur: true }] }, auth),
    );
    expect(((await r.json()) as any).ajoutes).toBe(1);
    const apres = (await (await requete('/api/ingest/jalons', { headers: auth })).json()) as any;
    expect(apres.sansHistoire).not.toContain('f-gaza');
    const liste = (await api('/fronts/f-gaza/jalons')).corps.jalons;
    expect(liste[0]).toMatchObject({ origine: 'modele', aVerifier: true, majeur: true });
    // Une réponse vide compte aussi : le dossier n'est pas relancé à chaque collecte.
    await requete('/api/ingest/jalons/histoire', json('POST', { front: 'f-taiwan', jalons: [] }, auth));
    expect(((await (await requete('/api/ingest/jalons', { headers: auth })).json()) as any).sansHistoire).not.toContain('f-taiwan');
    expect((await requete('/api/ingest/jalons/histoire', json('POST', { front: 'f-nulle-part', jalons: [] }, auth))).status).toBe(404);
  });

  it('secours Workers AI pour le collecteur : jeton exigé, demande validée', async () => {
    expect((await requete('/api/ingest/ia', json('POST', { systeme: 's', message: 'm' }))).status).toBe(401);
    expect((await requete('/api/ingest/ia', json('POST', { systeme: '', message: 'm' }, auth))).status).toBe(400);
    expect((await requete('/api/ingest/ia', json('POST', { systeme: 's', message: 'm', maxSortie: 99_999 }, auth))).status).toBe(400);
    // Une demande au format Gemini (32 768, regroupement des sujets) passe la validation.
    expect((await requete('/api/ingest/ia', json('POST', { systeme: 's', message: 'm', maxSortie: 32_768 }, auth))).status).not.toBe(400);
  });

  it('le collecteur rattrape une période par la presse : origine « presse », lien, une seule fois', async () => {
    const avant = (await (await requete('/api/ingest/jalons', { headers: auth })).json()) as any;
    expect(avant.sansRattrapage).toContain('f-soudan');
    const r = await requete(
      '/api/ingest/jalons/rattrapage',
      json('POST', { front: 'f-soudan', jalons: [{ date: '2025-10', texte: 'Les FSR prennent El-Fasher', portee: 'Le Darfour leur échappe plus', majeur: true, lien: 'https://news.google.com/x' }] }, auth),
    );
    expect(((await r.json()) as any).ajoutes).toBe(1);
    const apres = (await (await requete('/api/ingest/jalons', { headers: auth })).json()) as any;
    expect(apres.sansRattrapage).not.toContain('f-soudan');
    expect(apres.sansHistoire).toContain('f-soudan');
    const [jalon] = (await api('/fronts/f-soudan/jalons')).corps.jalons;
    expect(jalon).toMatchObject({ origine: 'presse', aVerifier: true, majeur: true, lien: 'https://news.google.com/x' });
    expect((await requete('/api/ingest/jalons/rattrapage', json('POST', { front: 'f-soudan', jalons: [{ date: '2025', texte: 'abc', lien: 'pas une url' }] }, auth))).status).toBe(400);
  });

  it('ajoute, valide, modifie et supprime des jalons ; les propositions restent à vérifier', async () => {
    expect((await api('/fronts/f-nimporte/jalons')).statut).toBe(404);
    const cree = await api('/fronts/f-ukraine/jalons', json('POST', { date: '2014-03', texte: 'Annexion de la Crimée' }));
    expect(cree.statut).toBe(201);
    expect(cree.corps.jalon).toMatchObject({ origine: 'moh', aVerifier: false, date: '2014-03' });
    expect((await api('/fronts/f-ukraine/jalons', json('POST', { date: 'mars 2014', texte: 'Annexion' }))).statut).toBe(400);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      reponseGemini('{"jalons":[{"date":"2022-02-24","texte":"Invasion à grande échelle","portee":"Fin de la guerre limitée au Donbass","majeur":true},{"date":"vers 2015","texte":"illisible"}]}'),
    );
    const propose = await api('/fronts/f-ukraine/jalons/proposer', json('POST', {}));
    expect(propose.statut).toBe(200);
    expect(propose.corps.ajoutes).toBe(1);
    expect(propose.corps.jalons.map((j: any) => j.date)).toEqual(['2022-02-24', '2014-03']);
    const invasion = propose.corps.jalons[0];
    expect(invasion).toMatchObject({ origine: 'modele', aVerifier: true, majeur: true });
    expect(propose.corps.jalons[1].majeur).toBe(false);

    const valide = await api(`/jalons/${invasion.id}`, json('PUT', { date: '2022-02-24', texte: invasion.texte, portee: invasion.portee, aVerifier: false, majeur: true }));
    expect(valide.corps.jalon).toMatchObject({ aVerifier: false, majeur: true });
    const retire = await api(`/jalons/${invasion.id}`, json('PUT', { date: '2022-02-24', texte: invasion.texte, portee: invasion.portee }));
    expect(retire.corps.jalon.majeur).toBe(false);
    expect((await api('/jalons/comptes')).corps.comptes).toEqual({ 'f-ukraine': 2 });
    expect((await api(`/jalons/${invasion.id}`, { method: 'DELETE' })).statut).toBe(200);
    expect((await api('/fronts/f-ukraine/jalons')).corps.jalons).toHaveLength(1);
  });

  it('page d’un grand dossier : affaires, analyses de fond, favoris, et « L’essentiel » en cache', async () => {
    expect((await api('/fronts/f-nimporte/page')).statut).toBe(404);
    const donnees = await jeuDeDonnees();
    donnees.sources.push({ id: 'ifri', nom: 'IFRI', url: 'https://ifri.org/rss', langue: 'fr', type: 'think-tank', payant: false, regions: [], actif: true });
    const a = await article('https://rfi.fr/zelensky', { titre: 'Zelensky reçoit l’émissaire américain', resume: 'Négociations à Kyiv.' });
    const b = await article('https://bbc.co.uk/zelensky', { sourceId: 'bbc', titre: 'Zelensky meets US envoy', publieLe: ilYa(0.5) });
    const c = await article('https://rfi.fr/kyiv-2', { titre: 'Kyiv : le plan en 20 points', publieLe: ilYa(1) });
    const fond = await article('https://ifri.org/ukraine', { sourceId: 'ifri', titre: 'Ukraine : la négociation impossible ?', publieLe: ilYa(24 * 20) });
    const horsSujet = await article('https://rfi.fr/peru', { titre: 'Élections au Pérou' });
    await ingerer({ ...donnees, articles: [a, b, c, fond, horsSujet] });
    await requete(
      '/api/ingest/sujets',
      json('POST', { sujets: [{ id: a.id, titre: 'Pourparlers à Kyiv' }], attributions: [a, b, c].map((x) => ({ articleId: x.id, sujetId: a.id })) }, auth),
    );
    await api(`/articles/${c.id}/favori`, json('POST', { favori: true }));

    expect((await api('/fronts/f-ukraine/page')).corps.lecture).toEqual([]);
    expect((await api('/dossiers', json('POST', { titre: 'X', motsCles: ['x'], frontId: 'f-inconnu' }))).statut).toBe(400);
    await api(
      '/dossiers',
      json('POST', { titre: 'Ukraine : négociations', motsCles: ['kyiv'], frontId: 'f-ukraine', these: 'Gel du front sans accord.', indicateurs: ['Moscou accepte une force européenne'] }),
    );
    await api('/dossiers', json('POST', { titre: 'En sommeil', motsCles: ['kyiv'], frontId: 'f-ukraine', actif: false }));

    const page = await api('/fronts/f-ukraine/page');
    expect(page.statut).toBe(200);
    expect(page.corps.essentiel).toBeNull();
    expect(page.corps.lecture).toEqual([expect.objectContaining({ titre: 'Ukraine : négociations', these: 'Gel du front sans accord.', frontId: 'f-ukraine' })]);
    expect(page.corps.affaires.map((x: any) => x.sujet.titre)).toEqual(['Pourparlers à Kyiv']);
    expect(page.corps.analyses.map((x: any) => x.id)).toEqual([fond.id]);
    expect(page.corps.favoris.map((x: any) => x.id)).toEqual([c.id]);

    const espion = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_e, init) => {
      const corps = JSON.stringify(JSON.parse(String(init?.body)));
      expect(corps).toContain('Pourparlers à Kyiv');
      expect(corps).toContain('la négociation impossible');
      expect(corps).not.toContain('Pérou');
      expect(corps).toContain('Face à ta lecture');
      expect(corps).toContain('Gel du front sans accord.');
      expect(corps).toContain('I1. Moscou accepte une force européenne');
      expect(corps).not.toContain('En sommeil');
      return reponseGemini('## Où on en est\n- Pourparlers relancés [a1]');
    });
    const genere = await api('/fronts/f-ukraine/essentiel', json('POST', {}));
    expect(genere.statut).toBe(200);
    expect(genere.corps.essentiel.contenu).toContain('Pourparlers relancés');
    expect(genere.corps.essentiel.contenu).toMatch(/\]\(https:\/\//);
    expect((await api('/fronts/f-ukraine/page')).corps.essentiel.contenu).toContain('Pourparlers relancés');
    expect(espion).toHaveBeenCalledTimes(1);
    expect((await api('/fronts/f-soudan/essentiel', json('POST', {}))).statut).toBe(409);

    // « Le fond » : analyses de fond d'abord, actualité ensuite, en cache, lisible par le MCP.
    expect(page.corps.fond).toBeNull();
    espion.mockImplementation(async (_e, init) => {
      const corps = JSON.stringify(JSON.parse(String(init?.body)));
      expect(corps).toContain('N.B. historiques');
      expect(corps).toMatch(/Analyses de fond.*\[a1\][^\[]*la négociation impossible.*Actualité récente.*Pourparlers à Kyiv/s);
      expect(corps).not.toContain('Pérou');
      return reponseGemini('## Les acteurs\n### Kyiv\n- **Veut** : des garanties [a1]\n## N.B. historiques\n- **N.B. (1994) — Budapest.** Garanties. *Aujourd’hui :* défiance. (mémoire)');
    });
    const fondGenere = await api('/fronts/f-ukraine/fond', json('POST', {}));
    expect(fondGenere.statut).toBe(200);
    expect(fondGenere.corps.fond.contenu).toMatch(/des garanties \[.*\]\(https:\/\/ifri\.org\/ukraine\)/);
    expect((await api('/fronts/f-ukraine/page')).corps.fond.contenu).toContain('N.B. (1994)');
    expect((await api('/fronts/f-soudan/fond', json('POST', {}))).statut).toBe(409);
    expect((await api('/fronts/f-nimporte/fond', json('POST', {}))).statut).toBe(404);

    // Fait d'office par le collecteur : un fond frais n'est pas refait, un fond de plus d'un mois l'est ;
    // les dossiers sans article sont sautés.
    const fondAuto = async () => {
      const r = await requete('/api/ingest/fond', json('POST', {}, { authorization: `Bearer ${JETON_INGEST}` }));
      return { statut: r.status, corps: (await r.json()) as any };
    };
    expect((await requete('/api/ingest/fond', json('POST', {}))).status).toBe(401);
    const appelsAvant = espion.mock.calls.length;
    let auto = await fondAuto();
    expect(auto.corps).toMatchObject({ front: null, fait: false });
    expect(auto.corps.sautes).toContain('f-soudan');
    expect(auto.corps.sautes).not.toContain('f-ukraine');
    expect(espion.mock.calls.length).toBe(appelsAvant);
    await env.DB.prepare("UPDATE fonds SET cree_le = '2020-01-01T00:00:00.000Z' WHERE front = 'f-ukraine'").run();
    auto = await fondAuto();
    expect(auto).toMatchObject({ statut: 200, corps: { front: 'f-ukraine', fait: true } });
    expect(await env.DB.prepare("SELECT cree_le FROM fonds WHERE front = 'f-ukraine'").first('cree_le')).not.toBe('2020-01-01T00:00:00.000Z');

    const mcp = await requete('/mcp', json('POST', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'lire_grand_dossier', arguments: { id: 'f-ukraine' } } }, { authorization: `Bearer ${JETON_MCP}`, accept: 'application/json, text/event-stream' }));
    const lu = ((await mcp.json()) as any).result.structuredContent;
    expect(lu).toMatchObject({ libelle: 'Guerre en Ukraine', fond: { contenu: expect.stringContaining('Budapest') }, essentiel: { contenu: expect.stringContaining('Pourparlers') } });
  });

  it('lecture de la semaine : relie la semaine, met en cache, change un angle en idée une seule fois', async () => {
    const vide = await api('/hebdo');
    expect(vide.corps).toMatchObject({ lecture: null, semaines: [] });
    expect(vide.corps.courante).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(new Date(`${vide.corps.courante}T12:00:00Z`).getUTCDay()).toBe(1);
    expect((await api('/hebdo?semaine=hier')).statut).toBe(400);
    expect((await api('/hebdo', json('POST', {}))).statut).toBe(409);

    const donnees = await jeuDeDonnees();
    const vieux = await article('https://rfi.fr/vieux', { titre: 'Vieille affaire', publieLe: ilYa(24 * 10) });
    await ingerer({ ...donnees, articles: [...donnees.articles, vieux] });
    await api('/dossiers', json('POST', { titre: 'Russie : sanctions', motsCles: ['sanctions'], these: 'Elles mordent enfin.' }));
    await api('/pieces', json('POST', { titre: 'Le Sahel sans la France', statut: 'plan' }));

    const espion = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_e, init) => {
      const corps = JSON.stringify(JSON.parse(String(init?.body)));
      expect(corps).toContain('Sanctions européennes contre la Russie');
      expect(corps).not.toContain('Vieille affaire');
      expect(corps).toContain('Elles mordent enfin.');
      expect(corps).toContain('Le Sahel sans la France (plan)');
      return reponseGemini(
        '## Ce qui relie la semaine\n- **Pression sur Moscou** [a3][a2].\n\n## Angles\n```json\n{"angles":[{"titre":"Taïwan, test de l’après-Ukraine","these":"Pékin calibre sur Moscou","pourquoi":"Manœuvres [a1]","contrePied":"On les lit isolément","refs":["a1","a3"]}]}\n```',
      );
    });
    const genere = await api('/hebdo', json('POST', {}));
    expect(genere.statut).toBe(200);
    const { lecture } = genere.corps;
    expect(lecture.semaine).toBe(vide.corps.courante);
    expect(lecture.contenu).toContain('**Pression sur Moscou** [RFI](https://rfi.fr/a3)');
    expect(lecture.contenu).not.toContain('json');
    expect(lecture.angles).toHaveLength(1);
    expect(lecture.angles[0]).toMatchObject({ titre: 'Taïwan, test de l’après-Ukraine', pieceId: null, articleIds: [donnees.articles[0]!.id, donnees.articles[2]!.id] });
    expect(espion).toHaveBeenCalledTimes(1);
    expect((await api('/hebdo')).corps).toMatchObject({ lecture: { contenu: lecture.contenu }, semaines: [lecture.semaine] });

    const cree = await api(`/hebdo/${lecture.semaine}/angles/0/piece`, json('POST', {}));
    expect(cree.statut).toBe(201);
    expect(cree.corps.piece).toMatchObject({ titre: 'Taïwan, test de l’après-Ukraine', these: 'Pékin calibre sur Moscou', statut: 'idee', articleIds: lecture.angles[0].articleIds });
    const encore = await api(`/hebdo/${lecture.semaine}/angles/0/piece`, json('POST', {}));
    expect(encore.corps).toMatchObject({ existante: true, piece: { id: cree.corps.piece.id } });
    expect((await api('/hebdo')).corps.lecture.angles[0].pieceId).toBe(cree.corps.piece.id);
    expect((await api(`/hebdo/${lecture.semaine}/angles/5/piece`, json('POST', {}))).statut).toBe(404);
    expect((await api('/pieces')).corps.pieces).toHaveLength(2);
  });

  it('avis sur les sorties de l’IA : enregistrés par version, bilan, suppression, export', async () => {
    const cle = 'essentiel:f-ukraine:2026-11-16T08:00:00.000Z';
    expect((await api(`/avis?cles=${encodeURIComponent(cle)}`)).corps.avis).toEqual({});
    const premier = await api('/avis', json('PUT', { cle, type: 'essentiel', detail: 'f-ukraine', verdict: -1, motifs: ['generique', 'generique'], modele: 'gemini-x', contenu: '## Où on en est' }));
    expect(premier.statut).toBe(200);
    expect(premier.corps.avis).toMatchObject({ cle, verdict: -1, motifs: ['generique'] });
    // Ajouter un commentaire sans renvoyer le contenu ne l'efface pas.
    await api('/avis', json('PUT', { cle, type: 'essentiel', detail: 'f-ukraine', verdict: -1, motifs: ['generique', 'deja-su'], commentaire: ' Rien que je ne sache. ' }));
    await api('/avis', json('PUT', { cle: 'atelier:12', type: 'atelier', detail: 'contradiction', verdict: 1, motifs: ['fait-reviser'] }));

    const lus = (await api(`/avis?cles=${encodeURIComponent(cle)},atelier:12,inconnu:1`)).corps.avis;
    expect(Object.keys(lus).sort()).toEqual(['atelier:12', cle]);
    expect(lus[cle]).toMatchObject({ commentaire: 'Rien que je ne sache.', motifs: ['generique', 'deja-su'] });

    const bilan = (await api('/avis/bilan')).corps;
    expect(bilan.types).toEqual(
      expect.arrayContaining([
        { type: 'essentiel', utiles: 0, inutiles: 1, motifs: [{ motif: 'generique', n: 1 }, { motif: 'deja-su', n: 1 }] },
        { type: 'atelier', utiles: 1, inutiles: 0, motifs: [{ motif: 'fait-reviser', n: 1 }] },
      ]),
    );
    expect(bilan.derniersInutiles.map((a: any) => a.cle)).toEqual([cle]);
    const exporte = (await api('/export')).corps;
    expect(exporte.avisIa.find((a: any) => a.cle === cle).contenu).toBe('## Où on en est');

    expect((await api('/avis', json('PUT', { cle: 'pas une clé', type: 'essentiel', verdict: 1 }))).statut).toBe(400);
    expect((await api('/avis', json('PUT', { cle: 'x:1', type: 'inconnu', verdict: 1 }))).statut).toBe(400);
    expect((await api('/avis', json('PUT', { cle: 'x:1', type: 'briefing', verdict: 0 }))).statut).toBe(400);
    expect((await api(`/avis/${encodeURIComponent(cle)}`, { method: 'DELETE' })).statut).toBe(200);
    expect((await api(`/avis/${encodeURIComponent(cle)}`, { method: 'DELETE' })).statut).toBe(404);
  });

  it('rattache un sujet à ses grands dossiers et met ses précédents en cache', async () => {
    const a = await article('https://rfi.fr/kyiv', { titre: 'Frappes massives sur Kyiv', resume: 'Le réseau électrique visé.' });
    const b = await article('https://bbc.co.uk/kyiv', { sourceId: 'bbc', titre: 'Kyiv hit by drones', publieLe: ilYa(0.5) });
    const donnees = await jeuDeDonnees();
    await ingerer({ ...donnees, articles: [a, b] });
    await requete('/api/ingest/sujets', json('POST', { sujets: [{ id: a.id, titre: 'Frappes sur Kyiv' }], attributions: [{ articleId: a.id, sujetId: a.id }, { articleId: b.id, sujetId: a.id }] }, auth));
    await api('/fronts/f-ukraine/jalons', json('POST', { date: '2022-10', texte: 'Première campagne contre le réseau électrique' }));

    expect((await api(`/sujets/${a.id}`)).corps.fronts).toEqual([{ id: 'f-ukraine', libelle: 'Guerre en Ukraine' }]);
    expect((await api(`/sujets/${a.id}/precedents`)).corps.precedents).toBeNull();

    const espion = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_e, init) => {
      const corps = JSON.parse(String(init?.body));
      // La chronologie du dossier est fournie au modèle.
      expect(JSON.stringify(corps)).toContain('Première campagne contre le réseau électrique');
      return reponseGemini('## Précédents\n### Blitz (1940-1941)\n- **Ce qui rapproche** : frappes sur l’arrière [a1]');
    });
    const genere = await api(`/sujets/${a.id}/precedents`, json('POST', {}));
    expect(genere.statut).toBe(200);
    expect(genere.corps.precedents.contenu).toContain('Blitz');
    expect(genere.corps.precedents.contenu).toContain('(https://rfi.fr/kyiv)');
    expect((await api(`/sujets/${a.id}/precedents`)).corps.precedents.contenu).toContain('Blitz');
    expect(espion).toHaveBeenCalledTimes(1);
  });
});

describe('risque pays', () => {
  const reponseGemini = (texte: string) => Response.json({ candidates: [{ content: { parts: [{ text: texte }] } }] });
  const PDF = btoa('%PDF-1.7\n' + 'x'.repeat(200));
  const FICHE = JSON.stringify({
    pays: 'ukr',
    nom: 'Ukraine',
    organisme: 'Bpifrance Assurance Export',
    dateFiche: '2025-03',
    notes: [{ libelle: 'Classification OCDE', valeur: '7/7' }],
    tendance: 'stable',
    points: ['Dépendance aux financements extérieurs.', 'Frappes sur le réseau électrique.'],
  });
  const mcp = (nom: string, args: unknown) =>
    requete(
      '/mcp',
      json('POST', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: nom, arguments: args } }, { authorization: `Bearer ${JETON_MCP}`, accept: 'application/json, text/event-stream' }),
    );

  afterEach(() => vi.restoreAllMocks());

  it('dépôt d’un PDF : envoyé à Gemini, fiche gardée sans le PDF, servie au grand dossier, à « L’essentiel » et au MCP', async () => {
    const espion = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_e, init) => {
      const corps = JSON.parse(String(init?.body));
      expect(corps.contents[0].parts[0]).toEqual({ inlineData: { mimeType: 'application/pdf', data: PDF } });
      return reponseGemini(FICHE);
    });
    const depot = await api('/risques', json('POST', { pdf: PDF, lien: 'https://www.bpifrance.fr/ukraine.pdf' }));
    expect(depot.statut).toBe(200);
    expect(depot.corps.fiche).toMatchObject({ pays: 'UKR', nom: 'Ukraine', dateFiche: '2025-03', lien: 'https://www.bpifrance.fr/ukraine.pdf', notes: [{ libelle: 'Classification OCDE', valeur: '7/7' }] });
    expect(espion).toHaveBeenCalledTimes(1);
    const brut = await env.DB.prepare('SELECT * FROM risques_pays').all();
    expect(JSON.stringify(brut.results)).not.toContain(PDF.slice(0, 20));

    // Nouveau dépôt sans lien : le lien précédent est gardé.
    await api('/risques', json('POST', { pdf: PDF }));
    expect((await api('/risques')).corps.risques).toEqual([expect.objectContaining({ pays: 'UKR', lien: 'https://www.bpifrance.fr/ukraine.pdf' })]);

    expect((await api('/fronts/f-ukraine/page')).corps.risques.map((f: any) => f.pays)).toEqual(['UKR']);
    expect((await api('/fronts/f-soudan/page')).corps.risques).toEqual([]);
    // La Turquie n'est pas sur la carte de l'Ukraine, mais sa fiche est confrontée au dossier.
    espion.mockImplementation(async () => reponseGemini(FICHE.replace('"ukr"', '"tur"').replace('"Ukraine"', '"Turquie"')));
    await api('/risques', json('POST', { pdf: PDF }));
    expect((await api('/fronts/f-ukraine/page')).corps.risques.map((f: any) => f.pays)).toEqual(['TUR', 'UKR']);
    expect((await api('/fronts/f-soudan/page')).corps.risques).toEqual([]);
    await api('/risques/TUR', { method: 'DELETE' });

    const lu = ((await (await mcp('lire_risques_pays', { pays: ['ukr'] })).json()) as any).result.structuredContent;
    expect(lu.fiches[0]).toMatchObject({ nom: 'Ukraine', date_fiche: '2025-03' });

    const auth = { authorization: `Bearer ${JETON_INGEST}` };
    const contexte = (await (await requete('/api/ingest/contexte?heures=24', { headers: auth })).json()) as any;
    expect(contexte.risques).toEqual([expect.objectContaining({ nom: 'Ukraine', notes: [{ libelle: 'Classification OCDE', valeur: '7/7' }] })]);

    expect((await api('/risques/UKR', { method: 'DELETE' })).statut).toBe(200);
    expect((await api('/risques')).corps.risques).toEqual([]);
    expect((await api('/risques/UKR', { method: 'DELETE' })).statut).toBe(404);
  });

  it('refuse ce qui n’est pas un PDF ou pas une fiche risque', async () => {
    const espion = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => reponseGemini('{"erreur": "un rapport annuel"}'));
    expect((await api('/risques', json('POST', { pdf: btoa('<html>' + 'x'.repeat(200)) }))).statut).toBe(400);
    expect(espion).not.toHaveBeenCalled();
    const r = await api('/risques', json('POST', { pdf: PDF }));
    expect(r.statut).toBe(422);
    expect(r.corps.erreur).toContain('rapport annuel');
    expect((await api('/risques')).corps.risques).toEqual([]);
  });
});
