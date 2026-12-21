/**
 * Les flux Google News donnent des liens news.google.com/rss/articles/… qui cachent l'adresse de
 * l'article. Après chaque collecte, on demande à Google l'adresse réelle des articles récents qui
 * n'en ont pas encore, et le Worker la met à la place (l'identifiant de l'article ne change pas).
 *
 * Fait ici, sur GitHub Actions, et non dans le Worker : Google répond 429 aux adresses de Cloudflare.
 */
import { appeler, type ConfigApi } from './api.ts';

const NAVIGATEUR =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
/** Consentement Google déjà donné : sans lui, news.google.com renvoie vers consent.google.com depuis l'Europe. */
const CONSENTEMENT = 'SOCS=CAISHAgBEhJnd3NfMjAyNDA5MDQtMF9SQzIaAmZyIAEaBgiAjNK3Bg';
/** 713 liens en attente le 21/12/2026 avec 40 par collecte : le retard ne se résorbait pas. */
const PAR_COLLECTE = 80;
const PAUSE_MS = 1_500;
/** Attente après un 429, avant de retenter le même lien ; deux fois par passage au plus. */
const PAUSE_429_MS = 45_000;
const PAUSES_429_MAX = 2;

export async function decoderLienGoogle(url: string, faireFetch: typeof fetch = fetch): Promise<string | null> {
  const id = /news\.google\.com\/(?:rss\/)?articles\/([^?/#]+)/.exec(url)?.[1];
  if (!id) return null;
  const page = await faireFetch(`https://news.google.com/rss/articles/${id}?hl=en-US&gl=US&ceid=US:en`, {
    headers: { 'user-agent': NAVIGATEUR, cookie: CONSENTEMENT },
    signal: AbortSignal.timeout(15_000),
  });
  if (!page.ok) throw new Error(`page ${page.status}`);
  const html = await page.text();
  const signature = /data-n-a-sg="([^"]+)"/.exec(html)?.[1];
  const horodatage = /data-n-a-ts="([^"]+)"/.exec(html)?.[1];
  if (!signature || !horodatage) return null;
  const demande = JSON.stringify([
    'garturlreq',
    [['X', 'X', ['X', 'X'], null, null, 1, 1, 'US:en', null, 1, null, null, null, null, null, 0, 1], 'X', 'X', 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0],
    id,
    Number(horodatage),
    signature,
  ]);
  const r = await faireFetch('https://news.google.com/_/DotsSplashUi/data/batchexecute', {
    method: 'POST',
    headers: { 'user-agent': NAVIGATEUR, 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: new URLSearchParams({ 'f.req': JSON.stringify([[['Fbv4je', demande, null, 'generic']]]) }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new Error(`batchexecute ${r.status}`);
  const adresse = /garturlres\\",\\"(https?:[^"\\]+)/.exec(await r.text())?.[1];
  return adresse ?? null;
}

const attendre = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Décode une suite d'adresses. Google freine souvent (429) : on souffle, on retente le même lien,
 * et on s'arrête s'il refuse encore. Ne lève jamais d'erreur : rend ce qui a pu être décodé.
 */
async function decoderSuite(urls: string[], faireFetch: typeof fetch, pause: (ms: number) => Promise<void>): Promise<Map<string, string>> {
  const decodes = new Map<string, string>();
  let pauses = 0;
  let dernierRefus = -1;
  for (let i = 0; i < urls.length; i++) {
    const url = urls[i]!;
    if (i > 0) await pause(PAUSE_MS);
    try {
      const adresse = await decoderLienGoogle(url, faireFetch);
      if (adresse) decodes.set(url, adresse);
    } catch (e) {
      const raison = (e as Error).message;
      if (raison.endsWith(' 429') && i !== dernierRefus && pauses < PAUSES_429_MAX) {
        pauses++;
        dernierRefus = i;
        console.log(`  Google freine (${raison}) après ${decodes.size} lien(s) : pause de ${PAUSE_429_MS / 1_000} s.`);
        await pause(PAUSE_429_MS);
        i--;
        continue;
      }
      console.log(`  Lien Google News non décodé (${raison}), arrêt après ${decodes.size} lien(s).`);
      break;
    }
  }
  return decodes;
}

/** Décode les liens Google News en attente. Ce qui reste est repris à la collecte suivante. */
export async function decoderLiensGoogle(config: ConfigApi, faireFetch: typeof fetch = fetch, pause = attendre): Promise<number> {
  const { liens } = await appeler<{ liens: { id: string; url: string }[] }>(config, `/api/ingest/liens-google?limite=${PAR_COLLECTE}`, {}, true);
  const adresses = await decoderSuite(liens.map((l) => l.url), faireFetch, pause);
  const decodes = liens.flatMap((l) => (adresses.has(l.url) ? [{ id: l.id, url: adresses.get(l.url)! }] : []));
  if (decodes.length) await appeler(config, '/api/ingest/liens-google', { method: 'POST', body: JSON.stringify({ liens: decodes }) });
  return decodes.length;
}

/**
 * Remplace les liens Google News cités dans un texte (le briefing). Une fois enregistré, il n'est plus
 * retouché : un lien pas encore décodé y resterait illisible pour de bon.
 */
export async function decoderLiensDuTexte(texte: string, faireFetch: typeof fetch = fetch, pause = attendre): Promise<string> {
  const urls = [...new Set(texte.match(/https:\/\/news\.google\.com\/(?:rss\/)?articles\/[^\s)\]]+/g) ?? [])];
  if (urls.length === 0) return texte;
  const adresses = await decoderSuite(urls, faireFetch, pause);
  console.log(`Liens Google News cités : ${adresses.size} décodé(s) sur ${urls.length}.`);
  // Les parenthèses d'une adresse casseraient le lien Markdown.
  return texte.replace(/https:\/\/news\.google\.com\/(?:rss\/)?articles\/[^\s)\]]+/g, (u) =>
    (adresses.get(u) ?? u).replace(/\(/g, '%28').replace(/\)/g, '%29'),
  );
}
