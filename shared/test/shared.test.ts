import { describe, expect, it } from 'vitest';
import { acceleration, LIEUX_STRATEGIQUES, PAYS_RISQUE, POINTS_CHAUDS, ZONES } from '../src/geo.ts';
import { FRONTS, joursFraicheurFond } from '../src/catalogue.ts';
import {
  lienArchive,
  nettoyerUrl,
  lireReponseTraduction,
  promptTraduction,
  appelerGemini,
  appelerGeminiExigeant,
  classer,
  extrait,
  idArticle,
  normaliserUrl,
  promptBriefing,
  estTourDeLaNuit,
  choisirArticlesBriefing,
  racinesDeLaNuit,
  promptAtelier,
  promptEssentiel,
  promptFond,
  promptHebdo,
  lireReponseHebdo,
  promptSynthese,
  lireReponseSynthese,
  dateEnLettres,
  decrireCouverture,
  retirerSection,
  filtrerDesaccords,
  requeteFts,
  resoudreReferences,
  sansLiens,
  texteBrut,
} from '../src/index.ts';

describe('normaliserUrl', () => {
  it('retire le pistage, le fragment, le www et le slash final', () => {
    expect(
      normaliserUrl('http://www.Lemonde.fr/international/article/x.html/?utm_source=rss&xtor=RSS-3208#foo'),
    ).toBe('https://lemonde.fr/international/article/x.html');
  });
  it('garde les paramètres utiles et les trie', () => {
    expect(normaliserUrl('https://ex.org/a?id=3&b=1&utm_medium=x')).toBe('https://ex.org/a?b=1&id=3');
  });
});

describe('idArticle', () => {
  it('donne le même identifiant pour deux variantes de la même URL', async () => {
    const a = await idArticle('https://www.ex.org/a?utm_source=x');
    const b = await idArticle('http://ex.org/a/');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('extrait', () => {
  it('nettoie le HTML et les entités', () => {
    expect(texteBrut('<p>L&rsquo;Iran &amp; l&#8217;AIEA</p><script>x()</script>')).toBe('L’Iran & l’AIEA');
  });
  it('tronque plus court pour une source payante', () => {
    const long = 'mot '.repeat(400);
    expect(extrait(long, true).length).toBeLessThanOrEqual(301);
    expect(extrait(long, false).length).toBeLessThanOrEqual(601);
    expect(extrait(long, true).endsWith('…')).toBe(true);
  });
});

describe('classer', () => {
  it('reconnaît régions et thèmes en français et en anglais', () => {
    const c = classer('Frappes de drones russes sur Kyiv, l’OTAN réunie à Bruxelles');
    expect(c.regions).toEqual(expect.arrayContaining(['russie-eurasie', 'europe']));
    expect(c.themes).toEqual(expect.arrayContaining(['conflits-defense']));
    const d = classer('IAEA says Iran expanded uranium enrichment at Fordow');
    expect(d.regions).toContain('moyen-orient');
    expect(d.themes).toEqual(expect.arrayContaining(['nucleaire', 'energie-ressources']));
  });
  it('ne confond pas « un » article et l’ONU, ni « eu » participe et l’UE', () => {
    const c = classer('Il a eu un entretien avec un ami');
    expect(c.regions).toEqual([]);
    expect(c.themes).not.toContain('droit-onu');
    expect(classer('Le Conseil de sécurité de l’ONU et l’UE').themes).toContain('droit-onu');
    expect(classer('Sommet UE-Chine').regions).toEqual(expect.arrayContaining(['europe', 'asie-est']));
  });
  it('n’attrape pas un mot qui commence pareil', () => {
    expect(classer('Les importantes réformes du Mali').themes).not.toContain('economie-sanctions');
    expect(classer('A malicious actor in Indiana').regions).toEqual([]);
  });
  it('ajoute les régions imposées par la source', () => {
    expect(classer('Analyse hebdomadaire', ['afrique']).regions).toEqual(['afrique']);
  });
});

describe('requeteFts', () => {
  it('transforme une saisie en requête sûre', () => {
    expect(requeteFts('mer Rouge')).toBe('"mer"* AND "Rouge"*');
    expect(requeteFts('"mer Rouge" -Houthis')).toBe('"mer Rouge" NOT "Houthis"*');
    expect(requeteFts('a " ) OR')).toBe('"OR"*');
    expect(requeteFts('  ')).toBeNull();
  });
});

describe('prompts', () => {
  const articles = [
    { id: '1', source: 'RFI', url: 'https://rfi.fr/1', titre: 'T1', resume: 'R1', publieLe: '2026-11-14T08:00:00Z' },
    { id: '2', source: 'BBC', url: 'https://bbc.co.uk/2', titre: 'T2', resume: '', publieLe: '2026-11-14T09:00:00Z' },
  ];
  it('numérote les articles et résout les références, en supprimant les inventées', () => {
    const p = promptBriefing({ date: '2026-11-14', articles, dossiers: [] });
    expect(p.message).toContain('[a1] (RFI');
    expect(resoudreReferences('Fait [a1][a2]. Autre [a1, a2]. Faux [a9].', p.refs)).toBe(
      'Fait [RFI](https://rfi.fr/1)[BBC](https://bbc.co.uk/2). Autre [RFI](https://rfi.fr/1) [BBC](https://bbc.co.uk/2). Faux.',
    );
  });
});

describe('tour de la nuit de Courrier international', () => {
  const nuit = {
    id: 'n',
    source: 'Courrier international',
    url: 'https://www.courrierinternational.com/article/pendant-que-vous-dormiez-israel-yemen-les-informations-de-la-nuit_287400',
    titre: 'Israël, Yémen, Vulcan : les informations de la nuit',
    resume: 'Les principales actualités de ces dernières heures vues par la presse internationale',
    publieLe: '2026-11-16T03:03:59Z',
  };
  const autre = { id: 'x', source: 'Courrier international', url: 'https://www.courrierinternational.com/article/autre_1', titre: 'Autre chose', resume: '', publieLe: '2026-11-16T05:00:00Z' };
  it('reconnaît le tour de la nuit et lui seul', () => {
    expect(estTourDeLaNuit(nuit)).toBe(true);
    expect(estTourDeLaNuit(autre)).toBe(false);
  });
  it('donne ses sujets au prompt comme liste de contrôle', () => {
    const p = promptBriefing({ date: '2026-11-16', articles: [autre, nuit], dossiers: [] });
    expect(p.message).toContain('## Le tour de la nuit');
    expect(p.message).toContain('[a2] Israël, Yémen, Vulcan\n');
    expect(p.systeme).toContain('liste de contrôle');
    const sans = promptBriefing({ date: '2026-11-16', articles: [autre], dossiers: [] });
    expect(sans.message).not.toContain('tour de la nuit');
    expect(sans.systeme).not.toContain('liste de contrôle');
    expect(p.systeme).toContain('Tour de la nuit, non retenu');
  });
  it('tire les racines de ses sujets', () => {
    expect(racinesDeLaNuit('Emmanuel Macron, houthistes, Philippines, condamnation d’Émilie König : les informations de la nuit')).toEqual([
      ['macron'],
      ['houthi'],
      ['philip'],
      ['emilie', 'konig'],
    ]);
    expect(racinesDeLaNuit('Note de la France, Nvidia en Chine et procès au Kenya : les informations de la nuit')).toEqual([['france'], ['chine'], ['kenya']]);
  });
  it('garde sous le plafond les articles plus anciens qui couvrent un sujet de la nuit', () => {
    const art = (id: string, titre: string, h: number) => ({ id, source: 'S', url: `https://x/${id}`, titre, resume: '', publieLe: `2026-12-01T${String(h).padStart(2, '0')}:00:00Z` });
    const tour = { ...nuit, titre: 'Houthistes, Philippines : les informations de la nuit', publieLe: '2026-12-01T04:00:00Z' };
    // Du plus récent au plus ancien, comme le Worker les renvoie.
    const liste = [art('r1', 'Récent 1', 6), tour, art('r2', 'Récent 2', 3), art('r3', 'Récent 3', 2), art('d', 'Duterte : the Philippines ex-president on trial', 1), art('v', 'Vieux sans rapport', 0)];
    const choix = choisirArticlesBriefing(liste, 3);
    expect(choix.map((a) => a.id)).toEqual(['r1', 'n', 'd']);
    expect(choisirArticlesBriefing([art('a', 'A', 2), art('b', 'B', 1)], 3).map((a) => a.id)).toEqual(['a', 'b']);
  });
  it('sous le plafond, écarte la redondance d’un gros sujet plutôt que les sujets anciens', () => {
    const a = (id: string, source: string, sujetId?: string) => ({ id, source, url: `https://x.org/${id}`, titre: id, resume: '', publieLe: '2026-12-10T08:00:00Z', ...(sujetId ? { sujetId } : {}) });
    // Du plus récent au plus ancien : quatre articles du même sujet, puis deux sujets seuls.
    const liste = [a('g1', 'Reuters', 'g'), a('g2', 'Reuters', 'g'), a('g3', 'Reuters', 'g'), a('g4', 'Le Monde', 'g'), a('s1', 'AP', 's1'), a('s2', 'AP')];
    expect(choisirArticlesBriefing(liste, 3).map((x) => x.id)).toEqual(['g1', 's1', 's2']);
    // Une autre source passe avant le deuxième article de Reuters.
    expect(choisirArticlesBriefing(liste, 4).map((x) => x.id)).toEqual(['g1', 'g4', 's1', 's2']);
  });
});

describe('références du briefing écrites en noms de source', () => {
  const articles = [
    { id: '1', source: 'BBC World', url: 'https://bbc.co.uk/aden', titre: 'Houthis close in on Aden', resume: 'Government forces redeploy', publieLe: '2026-11-17T08:00:00Z' },
    { id: '2', source: 'BBC World', url: 'https://bbc.co.uk/estonie', titre: 'Estonia closes Russia border', resume: 'Sabotage of drone maker', publieLe: '2026-11-17T08:00:00Z' },
    { id: '3', source: 'Reuters – World', url: 'https://reuters.com/r', titre: 'Missiles fired at Riyadh', resume: '', publieLe: '2026-11-17T08:00:00Z' },
  ];
  const { refs } = promptBriefing({ date: '2026-11-17', articles, dossiers: [] });
  it('relie [Nom] à l’article de cette source le plus proche de la phrase', () => {
    expect(resoudreReferences('- Estonia border closed after sabotage [BBC World][Reuters – World].\n- Aden threatened by Houthis [BBC World].', refs)).toBe(
      '- Estonia border closed after sabotage [BBC World](https://bbc.co.uk/estonie).\n- Aden threatened by Houthis [BBC World](https://bbc.co.uk/aden).',
    );
  });
  it('retire la citation quand aucun article de la source ne parle du fait', () => {
    expect(resoudreReferences('- Ebola spreads in Congo [BBC World].', refs)).toBe('- Ebola spreads in Congo.');
  });
  it('laisse les crochets inconnus et les liens déjà résolus', () => {
    expect(resoudreReferences('Voir [note] et [a1].', refs)).toBe('Voir [note] et [BBC World](https://bbc.co.uk/aden).');
  });
  it('envoie le briefing de la veille sans ses liens', () => {
    const p = promptBriefing({ date: '2026-11-17', articles, dossiers: [], briefingPrecedent: '- Fait [BBC World](https://bbc.co.uk/x)[RFI](https://rfi.fr/y).' });
    expect(p.message).toContain('- Fait.');
    expect(p.message).not.toContain('https://bbc.co.uk/x');
  });
  it('sansLiens', () => {
    expect(sansLiens('A [x](https://a.fr) b [y](https://b.fr).')).toBe('A b.');
  });
});

describe('briefing sans dossier', () => {
  const articles = [{ id: '1', source: 'RFI', url: 'https://rfi.fr/1', titre: 'T1', resume: '', publieLe: '2026-11-14T08:00:00Z' }];
  it('ne demande pas de section « Dossiers suivis » quand il n’y en a aucun', () => {
    const sans = promptBriefing({ date: '2026-11-14', articles, dossiers: [] });
    expect(sans.systeme).not.toContain('## Dossiers suivis');
    expect(sans.systeme).toContain('AUCUN dossier');
    expect(sans.message).not.toContain('Dossiers suivis');
    const avec = promptBriefing({ date: '2026-11-14', articles, dossiers: [{ id: 'd1', titre: 'Sahel', motsCles: ['sahel'], etat: 'Retrait français acté.' }] });
    expect(avec.systeme).toContain('## Dossiers suivis');
    expect(avec.message).toContain('### Sahel');
  });
  it('retire une section inventée, séparateur compris', () => {
    const texte = '## L\'essentiel\n* a\n\n---\n\n## Dossiers suivis\n### Inventé\n- x\n\n---\n\n## Signaux faibles\n* b';
    expect(retirerSection(texte, 'Dossiers suivis')).toBe('## L\'essentiel\n* a\n\n---\n\n## Signaux faibles\n* b');
    expect(retirerSection('## A\nx', 'Dossiers suivis')).toBe('## A\nx');
  });
});

describe('thèse et indicateurs', () => {
  const articles = [{ id: '1', source: 'RFI', url: 'https://rfi.fr/1', titre: 'T1', resume: '', publieLe: '2026-11-14T08:00:00Z' }];
  const dossier = { id: 'd1', titre: 'Ukraine', motsCles: ['kyiv'], etat: 'Front figé.', these: 'Gel sans accord.', indicateurs: ['Force européenne acceptée', 'Aide US suspendue'] };

  it('le briefing reçoit la thèse et les indicateurs numérotés, et sait les signaler', () => {
    const p = promptBriefing({ date: '2026-11-14', articles, dossiers: [dossier] });
    expect(p.message).toContain('Sa thèse :\nGel sans accord.');
    expect(p.message).toContain('I2. Aide US suspendue');
    expect(p.systeme).toContain('⚑ Indicateur');
  });

  it('« Le fond » demande acteurs, enjeux et N.B. historiques, et trace la mémoire du modèle', () => {
    const p = promptFond({
      front: { libelle: 'Guerre en Ukraine', depuis: 'février 2022' },
      analyses: articles,
      affaires: [{ ...articles[0]!, id: '2', url: 'https://rfi.fr/2', titre: 'Pourparlers' }],
      chronologie: [{ date: '2022-02-24', texte: 'Invasion à grande échelle', majeur: true }],
      aujourdhui: '2026-11-16',
    });
    for (const section of ['## Les acteurs', '**Ligne rouge**', '## Les enjeux', '## N.B. historiques', '*Aujourd\'hui :*', '(mémoire)']) expect(p.systeme).toContain(section);
    expect(p.message).toMatch(/## Analyses de fond[^#]*\[a1\][^#]*## Actualité récente[^#]*\[a2\] .*Pourparlers/s);
    expect(p.message).toContain('2022-02-24 : Invasion à grande échelle (grand moment)');
    expect([...p.refs.keys()]).toEqual(['a1', 'a2']);
  });

  it('« L’essentiel » ne confronte à sa lecture que si un dossier est rattaché', () => {
    const base = { front: { libelle: 'Guerre en Ukraine' }, affaires: [], analyses: articles, chronologie: [], aujourdhui: '2026-11-16' };
    const sans = promptEssentiel(base);
    expect(sans.systeme).not.toContain('Face à ta lecture');
    expect(sans.message).not.toContain('Sa lecture');
    const avec = promptEssentiel({ ...base, dossiers: [dossier] });
    expect(avec.systeme).toContain('## Face à ta lecture');
    expect(avec.systeme).toContain('**A vieilli**');
    expect(avec.systeme).toContain('## Ses indicateurs');
    expect(avec.message).toContain('Gel sans accord.');
    const sansIndicateurs = promptEssentiel({ ...base, dossiers: [{ ...dossier, indicateurs: [] }] });
    expect(sansIndicateurs.systeme).not.toContain('## Ses indicateurs');
  });

  it('« Qu’est-ce que j’oublie ? » passe la grille et la couverture des sources', () => {
    const couverture = decrireCouverture([
      { source: 'BBC', langue: 'en', type: 'media' },
      { source: 'BBC', langue: 'en', type: 'media' },
      { source: 'RFI', langue: 'fr', type: 'media' },
    ]);
    expect(couverture).toContain('3 article(s), 2 source(s).');
    expect(couverture).toContain('Langues : en 2, fr 1.');
    expect(couverture).toContain('aucun : revue, think-tank, institution');
    expect(decrireCouverture([])).toBe('Aucun article sélectionné.');
    const p = promptAtelier({ action: 'oublis', titre: 'Kyiv', these: 'x', brouillon: '', notes: [], articles, couverture, dossiers: [dossier] });
    expect(p.systeme).toContain('Politique intérieure et opinions');
    expect(p.systeme).toContain("## À combler d'abord");
    expect(p.message).toContain('## Couverture de sa sélection');
    expect(p.message).toContain('Gel sans accord.');
    expect(promptAtelier({ action: 'plan', titre: 'Kyiv', these: '', brouillon: '', notes: [], articles }).message).not.toContain('Couverture');
  });
});

describe('appelerGeminiExigeant', () => {
  const ok = (t: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] }));
  it('redonne un tour aux modèles forts après une pause avant d’accepter le léger', async () => {
    const appels: string[] = [];
    const pauses: number[] = [];
    const faux: typeof fetch = async (url) => {
      const m = String(url).match(/models\/([^:]+)/)![1]!;
      appels.push(m);
      // fort : 503 au premier essai, répond au second tour
      if (m === 'fort' && appels.filter((a) => a === 'fort').length === 1) return new Response('{"error":{"message":"high demand"}}', { status: 503 });
      return ok(m);
    };
    const r = await appelerGeminiExigeant({ cle: 'k', modeles: ['fort', 'modele-lite'], systeme: 's', message: 'm', fetch: faux, secondTourApresMs: 60_000, attendre: async (ms) => void pauses.push(ms) });
    expect(r.modele).toBe('fort');
    expect(appels).toEqual(['fort', 'fort']);
    expect(pauses).toEqual([60_000]);
    expect(r.echecs).toEqual(['fort : HTTP 503 high demand']);
  });
  it('tombe sur le léger, puis le secours, si les forts échouent deux fois', async () => {
    const appels: string[] = [];
    const faux: typeof fetch = async (url) => {
      const m = String(url).match(/models\/([^:]+)/)![1]!;
      appels.push(m);
      return m === 'fort' ? new Response('{}', { status: 429 }) : ok(m);
    };
    const r = await appelerGeminiExigeant({ cle: 'k', modeles: ['fort', 'modele-lite'], systeme: 's', message: 'm', fetch: faux, secondTourApresMs: 1, attendre: async () => {}, secours: async () => ({ texte: 'x', modele: 'secours' }) });
    expect(r.modele).toBe('modele-lite');
    expect(appels).toEqual(['fort', 'fort', 'fort', 'modele-lite']);
    expect(r.echecs).toHaveLength(3);
  });
  it('se comporte comme appelerGemini sans modèle léger dans la liste', async () => {
    const r = await appelerGeminiExigeant({ cle: 'k', modeles: ['fort'], systeme: 's', message: 'm', fetch: async () => ok('fort') });
    expect(r).toEqual({ texte: 'fort', modele: 'fort' });
  });
});

describe('filtrerDesaccords', () => {
  it('la consigne écarte les bilans qui montent et les arrondis', () => {
    const { systeme } = promptBriefing({ date: '2026-12-14', articles: [], dossiers: [] });
    expect(systeme).toContain('un bilan qui monte au fil des heures');
    expect(systeme).toContain('conversions de devises');
  });
  const essentiel = "## L'essentiel\n- Fait [Le Monde](https://a.fr/1).";
  const debut = `${essentiel}\n\n## Désaccords entre sources\n`;
  const fin = '\n\n## Angles possibles\n- Piste.';
  it('retire une puce qui ne cite qu’une seule source, même deux fois', () => {
    const texte = `${debut}- Trump contre Vance [The Guardian](https://g.com/1) ; Vance nuance [The Guardian](https://g.com/1).${fin}`;
    const r = filtrerDesaccords(texte);
    expect(r).not.toContain('Désaccords');
    expect(r).toContain('## Angles possibles');
  });
  it('garde une puce qui oppose deux sources, sous-puces comprises', () => {
    const bonne = '- Bilan des frappes :\n  - 12 morts selon [Reuters](https://r.com/1)\n  - 30 selon [Al Jazeera](https://aj.com/1)';
    const r = filtrerDesaccords(`${debut}${bonne}\n- Seul [BBC](https://b.com/1) le dit.${fin}`);
    expect(r).toContain(bonne);
    expect(r).not.toContain('Seul');
    expect(r).toContain('## Angles possibles');
  });
  it('ne touche pas un texte sans la section', () => {
    expect(filtrerDesaccords(essentiel)).toBe(essentiel);
  });
});

describe('appelerGemini', () => {
  it('écarte un modèle qui dépasse le délai et passe au suivant', async () => {
    const faux: typeof fetch = async (url, init) => {
      if (String(url).includes('lent'))
        return new Promise<Response>((_, refuser) => init?.signal?.addEventListener('abort', () => refuser(init.signal!.reason)));
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }));
    };
    const r = await appelerGemini({ cle: 'k', modeles: ['lent', 'vif'], systeme: 's', message: 'm', fetch: faux, delaiMs: 20 });
    expect(r).toEqual({ texte: 'ok', modele: 'vif', echecs: ['lent : délai dépassé (0 s)'] });
  });
  it('au bout du budget de temps : plus aucun modèle ni second tour, mais le secours répond', async () => {
    const appels: string[] = [];
    const pauses: number[] = [];
    const muet: typeof fetch = (url, init) => {
      appels.push(String(url));
      return new Promise<Response>((_, refuser) => init?.signal?.addEventListener('abort', () => refuser(init.signal!.reason)));
    };
    const commun = { cle: 'k', modeles: ['a', 'b'], systeme: 's', message: 'm', fetch: muet, delaiMs: 10_000, budgetMs: 200, secondTourApresMs: 1_000, attendre: async (ms: number) => void pauses.push(ms) };
    const r = await appelerGemini({ ...commun, secours: async () => ({ texte: 'ok', modele: 'secours' }) });
    expect(r).toEqual({ texte: 'ok', modele: 'secours', echecs: ['a : délai dépassé (0 s)', 'b : pas essayé (temps épuisé)'] });
    await expect(appelerGemini(commun)).rejects.toThrow(/temps épuisé/);
    expect(appels).toHaveLength(2);
    expect(pauses).toEqual([]);
  });
  it('passe au modèle suivant en cas de quota épuisé', async () => {
    const appels: string[] = [];
    const faux: typeof fetch = async (url) => {
      appels.push(String(url));
      if (String(url).includes('modele-a')) return new Response('{"error":{"message":"quota"}}', { status: 429 });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }));
    };
    const r = await appelerGemini({ cle: 'k', modeles: ['modele-a', 'modele-b'], systeme: 's', message: 'm', fetch: faux });
    expect(r).toEqual({ texte: 'ok', modele: 'modele-b', echecs: ['modele-a : HTTP 429 quota'] });
    expect(appels).toHaveLength(2);
  });
  it('s’arrête net sur une clé invalide', async () => {
    const faux: typeof fetch = async () => new Response('{}', { status: 403 });
    await expect(
      appelerGemini({ cle: 'k', modeles: ['a', 'b'], systeme: 's', message: 'm', fetch: faux }),
    ).rejects.toThrow(/a : HTTP 403/);
  });
  it('passe au secours quand tous les modèles Gemini échouent, avant le second tour', async () => {
    const pauses: number[] = [];
    const demandes: unknown[] = [];
    const faux: typeof fetch = async () => new Response('{"error":{"message":"quota"}}', { status: 429 });
    const r = await appelerGemini({
      cle: 'k',
      modeles: ['a'],
      systeme: 's',
      message: 'm',
      json: true,
      fetch: faux,
      secondTourApresMs: 60_000,
      attendre: async (ms) => void pauses.push(ms),
      secours: async (d) => (demandes.push(d), { texte: ' {"ok":1} ', modele: 'workers-ai' }),
    });
    expect(r).toEqual({ texte: '{"ok":1}', modele: 'workers-ai', echecs: expect.any(Array) });
    expect(demandes).toEqual([{ systeme: 's', message: 'm', json: true }]);
    expect(pauses).toEqual([]);
  });
  it('secours en échec : second tour quand même, et l’erreur le mentionne', async () => {
    const faux: typeof fetch = async () => new Response('{}', { status: 503 });
    await expect(
      appelerGemini({ cle: 'k', modeles: ['a'], systeme: 's', message: 'm', fetch: faux, secondTourApresMs: 1, attendre: async () => {}, secours: async () => { throw new Error('quota neurones'); } }),
    ).rejects.toThrow(/secours : quota neurones.*2e tour, a : HTTP 503/);
  });
  it('pas de secours pour une demande avec fichier joint', async () => {
    let appele = false;
    const faux: typeof fetch = async () => new Response('{}', { status: 503 });
    await expect(
      appelerGemini({ cle: 'k', modeles: ['a'], systeme: 's', message: 'm', fichiers: [{ mimeType: 'application/pdf', donnees: 'eA==' }], fetch: faux, secours: async () => ((appele = true), { texte: 'x', modele: 'y' }) }),
    ).rejects.toThrow();
    expect(appele).toBe(false);
  });
  it('refait un tour après une pause si tous les modèles sont saturés', async () => {
    let n = 0;
    const pauses: number[] = [];
    const faux: typeof fetch = async () =>
      ++n <= 2
        ? new Response('{"error":{"message":"high demand"}}', { status: 503 })
        : new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }));
    const attendre = async (ms: number) => void pauses.push(ms);
    const r = await appelerGemini({ cle: 'k', modeles: ['a', 'b'], systeme: 's', message: 'm', fetch: faux, secondTourApresMs: 60_000, attendre });
    expect(r.modele).toBe('a');
    expect(pauses).toEqual([60_000]);
    expect(n).toBe(3);
  });
  it('sans second tour demandé, ou sur une clé invalide, pas de pause', async () => {
    const pauses: number[] = [];
    const attendre = async (ms: number) => void pauses.push(ms);
    const sature: typeof fetch = async () => new Response('{}', { status: 503 });
    await expect(appelerGemini({ cle: 'k', modeles: ['a'], systeme: 's', message: 'm', fetch: sature, attendre })).rejects.toThrow(/a : HTTP 503/);
    const refuse: typeof fetch = async () => new Response('{}', { status: 403 });
    await expect(
      appelerGemini({ cle: 'k', modeles: ['a'], systeme: 's', message: 'm', fetch: refuse, secondTourApresMs: 1, attendre }),
    ).rejects.toThrow(/a : HTTP 403/);
    expect(pauses).toEqual([]);
    await expect(
      appelerGemini({ cle: 'k', modeles: ['a'], systeme: 's', message: 'm', fetch: sature, secondTourApresMs: 1, attendre }),
    ).rejects.toThrow(/2e tour, a : HTTP 503/);
  });
  it('remonte les tokens comptés par Gemini', async () => {
    const faux: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'ok' }] }, finishReason: 'STOP' }],
          usageMetadata: { promptTokenCount: 41000, candidatesTokenCount: 2100 },
        }),
      );
    const r = await appelerGemini({ cle: 'k', modeles: ['a'], systeme: 's', message: 'm', fetch: faux });
    expect(r.jetons).toEqual({ entree: 41000, sortie: 2100 });
    expect(r.fin).toBe('STOP');
  });
});

describe('sigles anglais', () => {
  it('« US » en majuscules compte, « us » pronom non', () => {
    expect(classer('Migrant caravan heads to US from Mexico').regions).toContain('amerique-nord');
    expect(classer('Let us talk about it').regions).toEqual([]);
  });
});

import { lireReponseApports, motsPorteurs as motsSujet, promptApports, regrouper } from '../src/index.ts';

describe('regroupement en sujets', () => {
  const h = (heures: number) => new Date(Date.UTC(2026, 10, 14, heures)).toISOString();
  const lot = [
    { id: 'a', sourceId: 'bbc', titre: 'US floats Nato membership for Donbas withdrawal, Zelensky says', resume: '', publieLe: h(1) },
    { id: 'b', sourceId: 'ft', titre: 'Zelenskyy: US suggested Ukraine could give up Donbas for NATO membership', resume: '', publieLe: h(2) },
    { id: 'c', sourceId: 'rfi', titre: 'Zelensky : Washington propose le Donbass contre une adhésion à l’Otan', resume: '', publieLe: h(3) },
    { id: 'd', sourceId: 'bbc', titre: 'Microsoft says services restored after global outage', resume: '', publieLe: h(2) },
    { id: 'e', sourceId: 'dw', titre: 'Pope Leo XIV welcomed in Chiclayo, Peru', resume: '', publieLe: h(4) },
  ];

  it('unifie les graphies françaises et anglaises courantes', () => {
    expect(motsSujet('Les États-Unis et l’OTAN')).toEqual(['usa', 'nato']);
    expect(motsSujet('Russian strikes')).toEqual(['russia', 'strike']);
  });

  it('rassemble le même événement, y compris entre langues, et sépare le reste', () => {
    const r = regrouper(lot);
    expect(r.get('b')).toBe('a');
    expect(r.get('c')).toBe('a');
    expect(r.get('d')).toBe('d');
    expect(r.get('e')).toBe('e');
  });

  it('ne déplace jamais un article déjà rattaché et rattache les nouveaux aux sujets existants', () => {
    const r = regrouper([{ ...lot[0]!, sujetId: 'ancien' }, lot[1]!, { ...lot[3]!, sujetId: 'autre' }]);
    expect(r.has('a')).toBe(false);
    expect(r.get('b')).toBe('ancien');
  });

  it('ferme un sujet resté sans nouvel article au-delà de la fenêtre', () => {
    const r = regrouper([lot[0]!, { ...lot[1]!, publieLe: h(1 + 100) }]);
    expect(r.get('b')).toBe('b');
  });
});

describe('apports de Gemini', () => {
  const art = (id: string) => ({ id, source: 'BBC', titre: `Titre ${id}`, resume: '', publieLe: '2026-11-14T10:00:00Z' });
  const prompt = promptApports([{ id: 'sujet1', connus: [art('x1')], nouveaux: [art('x2'), art('x3')] }], [{ id: 'sujet2', titre: 'Autre' }]);

  it('numérote sujets et articles', () => {
    expect(prompt.message).toContain('### S1');
    expect(prompt.message).toContain('[a2] (BBC, 2026-11-14 10:00) Titre x2');
    expect(prompt.message).toContain('[S2] Autre');
  });

  it('lit la réponse, y compris entourée de texte, et ignore les références inventées', () => {
    const texte = '```json\n{"sujets":[{"ref":"S1","titre":"Donbass contre OTAN.","meme_que":"S2","apports":[{"ref":"a2","neuf":"Chiffre inédit"},{"ref":"a3","neuf":null},{"ref":"a99","neuf":"x"}]},{"ref":"S7","titre":"?"}]}\n```';
    const r = lireReponseApports(texte, prompt);
    expect(r.titres.get('sujet1')).toBe('Donbass contre OTAN');
    expect(r.apports.get('x2')).toBe('Chiffre inédit');
    expect(r.apports.get('x3')).toBeNull();
    expect(r.apports.size).toBe(2);
    expect(r.fusions.get('sujet1')).toBe('sujet2');
  });

  it('renvoie une réponse vide sur un JSON illisible', () => {
    expect(lireReponseApports('pas de json', prompt).apports.size).toBe(0);
  });
});

describe('réponse Gemini imparfaite', () => {
  const art = (id: string) => ({ id, source: 'BBC', titre: id, resume: '', publieLe: '2026-11-14T10:00:00Z' });
  const prompt = promptApports([{ id: 's', connus: [art('x1')], nouveaux: [art('x2')] }]);
  it('corrige \\\' , les retours à la ligne bruts et retire les références', () => {
    const texte = '{"sujets":[{"ref":"S1","titre":"L\\\'OTAN","apports":[{"ref":"a2","neuf":"Ligne un\nligne deux [a2]."},]}]}';
    const r = lireReponseApports(texte, prompt);
    expect(r.titres.get('s')).toBe("L'OTAN");
    expect(r.apports.get('x2')).toBe('Ligne un ligne deux.');
  });
});

describe('réponse Gemini cassée', () => {
  const art = (id: string) => ({ id, source: 'BBC', titre: id, resume: '', publieLe: '2026-11-14T10:00:00Z' });
  const prompt = promptApports([{ id: 's', connus: [art('x1')], nouveaux: [art('x2'), art('x3'), art('x4')] }]);
  it('récupère tout sauf l’objet abîmé', () => {
    const texte =
      '{"sujets":[{"ref":"S1","titre":"Titre \\"cité\\"","meme_que":null,"apports":[{"ref":"a2","neuf":"Fait A [a2]."},{"ref><suppressed due to overlap>","neuf":"x"},{"ref":"a4","neuf":null}]}]}';
    const r = lireReponseApports(texte, prompt);
    expect(r.titres.get('s')).toBe('Titre "cité"');
    expect(lireReponseApports('{"sujets":[{"ref":"S1","titre":"T","apports":[{"ref":"a3","neuf":"HORS_SUJET"}]}]}', prompt).horsSujet.has('x3')).toBe(true);
    expect(r.apports.get('x2')).toBe('Fait A.');
    expect(r.apports.has('x3')).toBe(false);
    expect(r.apports.get('x4')).toBeNull();
  });
});

import { estRevueDePresse, lireReponseTri, nettoyerApport, promptTri, sujetsVoisins } from '../src/index.ts';

describe('sujets : faux regroupements', () => {
  const a = (id: string, sourceId: string, titre: string, h: number) => ({
    id, sourceId, titre, resume: '', publieLe: `2026-11-14T${String(h).padStart(2, '0')}:00:00Z`,
  });
  it('reconnaît les revues de presse, pas les articles à énumération', () => {
    expect(estRevueDePresse('Rugby, réunion Trump-Xi-Poutine et Léon XIV au Pérou : les informations de la nuit')).toBe(true);
    expect(estRevueDePresse('Paul Biya mobilise le RDPC, Dangote… Les 5 infos qu’il ne fallait pas manquer')).toBe(true);
    expect(estRevueDePresse('Ukraine war latest: Ex-PM press secretary injured in Moscow')).toBe(true);
    expect(estRevueDePresse('Lichfield quoted in a Reuters on the midterm impact')).toBe(true);
    expect(estRevueDePresse('Lithium, or, uranium… Face à la Chine, la contre-offensive des États-Unis')).toBe(false);
    expect(estRevueDePresse('À la Une: démission de Jensen Huang, patron de Nvidia')).toBe(false);
  });
  it('une revue de presse reste seule et rien ne s’y rattache', () => {
    const r = regrouper([
      a('1', 'ci', 'Léon XIV au Pérou, sommet Trump-Xi : les informations de la nuit', 1),
      a('2', 'bbc', 'Pope Leo XIV in Peru: Chiclayo welcomes Léon XIV', 2),
      a('3', 'nyt', 'Pope Leo XIV returns to Chiclayo, Peru', 3),
    ]);
    expect(r.get('1')).toBe('1');
    expect(r.get('2')).toBe(r.get('3'));
    expect(r.get('2')).not.toBe('1');
  });
  it('deux articles d’une même source demandent plus de mots rares en commun', () => {
    const r = regrouper([
      a('1', 'sipri', 'SIPRI hosts discussion on human security and AI', 1),
      a('2', 'sipri', 'SIPRI co-hosts side events at UN First Committee', 2),
    ]);
    expect(r.get('2')).toBe('2');
  });
});

describe('sujets voisins', () => {
  it('relie un même événement en français et en anglais, pas les sujets sans nom commun', () => {
    const v = sujetsVoisins([
      { id: 'fr', textes: ['Meta écope d’une amende de 805 millions en Italie'] },
      { id: 'en', textes: ['Italy hits Meta with €805m fine over privacy'] },
      { id: 'x', textes: ['Ebola : le Kenya lance le compte à rebours'] },
      { id: 'y', textes: ['Starship : SpaceX échoue à récupérer le premier étage'] },
    ]);
    expect(v.get('fr')).toEqual(['en']);
    expect(v.has('x')).toBe(false);
  });
  it('les signale à Gemini sous le sujet', () => {
    const art = (id: string) => ({ id, source: 'BBC', titre: `Titre ${id}`, resume: '', publieLe: '2026-11-14T10:00:00Z' });
    const p = promptApports([{ id: 's1', connus: [art('x1')], nouveaux: [art('x2')], voisins: ['s2'] }], [{ id: 's2', titre: 'Autre' }]);
    expect(p.message).toContain('Sujets proches à comparer pour "meme_que" : S2');
    expect(p.message).toContain('[S2] Autre');
  });
});

describe('nettoyage des apports', () => {
  it('retire le « me » parasite et les références, garde le reste', () => {
    expect(nettoyerApport('Kallas interpelle Israël sur l’accès de l’aide. me')).toBe('Kallas interpelle Israël sur l’accès de l’aide.');
    expect(nettoyerApport('Selon [a3] le bilan monte. me')).toBe('Selon le bilan monte.');
    expect(nettoyerApport('Il cite un mot de la langue me')).toBe('Il cite un mot de la langue me');
  });
});

describe('tri géopolitique', () => {
  const articles = [
    { id: 'id-eurovision', source: 'BBC', titre: 'Philippines wins Eurovision Asia', resume: '' },
    { id: 'id-ukraine', source: 'RFI', titre: 'Pourparlers sur l’Ukraine', resume: 'x'.repeat(400) },
  ];
  it('numérote les articles et tronque les extraits', () => {
    const p = promptTri(articles);
    expect(p.refs.get('a1')).toBe('id-eurovision');
    expect(p.message).toContain('[a2] (RFI) Pourparlers');
    expect(p.message).not.toContain('x'.repeat(221));
  });
  it('ne retient que les références connues', () => {
    const p = promptTri(articles);
    expect(lireReponseTri('```json\n{"hors_champ":["a1","a9","[a1]"]}\n```', p)).toEqual(new Set(['id-eurovision']));
    expect(lireReponseTri('{"hors_champ":[]}', p)).toEqual(new Set());
  });
  it('renvoie null sur une réponse illisible : rien n’est décidé', () => {
    const p = promptTri(articles);
    expect(lireReponseTri('pas de json', p)).toBeNull();
    expect(lireReponseTri('{"autre":1}', p)).toBeNull();
    expect(lireReponseTri('{"a":["a1"],"b":["a2"]}', p)).toBeNull();
  });
  it('tolère une liste nue, une clé renommée ou des objets', () => {
    const p = promptTri(articles);
    const eurovision = new Set(['id-eurovision']);
    expect(lireReponseTri('["a1"]', p)).toEqual(eurovision);
    expect(lireReponseTri('{"horsChamp":["a1"]}', p)).toEqual(eurovision);
    expect(lireReponseTri('{"hors_champ":[{"ref":"a1","raison":"concours"}]}', p)).toEqual(eurovision);
  });
});

describe('catalogue', () => {
  it('croise les familles (ET) et additionne dans une famille (OU)', async () => {
    const { CATALOGUE, filtresSelection } = await import('../src/catalogue.ts');
    const prendre = (...ids: string[]) => CATALOGUE.filter((c) => ids.includes(c.id));
    const f = filtresSelection(prendre('chine', 'taiwan', 'semi-conducteurs', 'r-europe', 't-climat'));
    expect(f.regions).toEqual(['europe']);
    expect(f.themes).toEqual(['climat']);
    expect(f.mots).toHaveLength(2);
    expect(f.mots[0]).toContain('taipei');
    expect(f.mots[1]).toContain('nvidia');
  });

  it('a des identifiants uniques et des mots-clés valides pour la recherche', async () => {
    const { CATALOGUE } = await import('../src/catalogue.ts');
    const { requeteFts } = await import('../src/texte.ts');
    expect(new Set(CATALOGUE.map((c) => c.id)).size).toBe(CATALOGUE.length);
    for (const c of CATALOGUE) for (const m of c.mots ?? []) expect(requeteFts(m.includes(' ') ? `"${m}"` : m), `${c.id} : ${m}`).not.toBeNull();
  });
});

describe('traduction', () => {
  it('relie les références aux articles et ignore les entrées vides ou inventées', () => {
    const prompt = promptTraduction([
      { id: 'x1', titre: 'NATO summit', resume: 'Leaders meet.' },
      { id: 'x2', titre: 'Gaza truce', resume: '' },
    ]);
    expect(prompt.message).toContain('"ref":"a2"');
    const r = lireReponseTraduction(
      'Voici : {"traductions":[{"ref":"a1","titre":"Sommet de l’OTAN","resume":"Les dirigeants se réunissent."},{"ref":"a2","titre":""},{"ref":"a9","titre":"Inventé"}]}',
      prompt,
    );
    expect([...r]).toEqual([['x1', { titre: 'Sommet de l’OTAN', resume: 'Les dirigeants se réunissent.' }]]);
    expect(lireReponseTraduction('pas de json', prompt).size).toBe(0);
  });
});

describe('profondeur historique', async () => {
  const { correspondMots, frontsDe } = await import('../src/catalogue.ts');
  const { dateJalonSchema, lireReponseJalons, lireReponsePropositions, lireReponseRattrapage, promptJalons, promptRattrapage } = await import('../src/index.ts');

  it('applique aux textes la règle des mots-clés de la recherche', () => {
    expect(correspondMots('Les Ukrainiens résistent', ['ukrain'])).toBe(true);
    expect(correspondMots('Indépendance de l’Inde', ['"inde"'])).toBe(true);
    expect(correspondMots('Indépendance proclamée', ['"inde"'])).toBe(false);
    expect(correspondMots('La flotte fantôme russe', ['flotte fantome'])).toBe(true);
    expect(correspondMots('Les semi-conducteurs chinois', ['semi-conducteur'])).toBe(true);
    expect(correspondMots('La flotte russe, fantôme', ['flotte fantome'])).toBe(false);
    expect(frontsDe(['Frappes sur Kyiv']).map((f) => f.id)).toEqual(['f-ukraine']);
    // Un seul extrait qui cite l'Ukraine en passant ne suffit pas.
    expect(frontsDe(['Sommet du G20'], ['Il a aussi parlé de l’Ukraine.'])).toEqual([]);
  });

  it('rattrapage : jalons ancrés sur les titres cités, sans titre connu écartés', () => {
    const prompt = promptRattrapage({ libelle: 'Guerre en Ukraine' }, [{ date: '2024-08-06', texte: 'Incursion dans Koursk', aVerifier: true }], [
      { mois: '2025-03', titres: [{ date: '2025-03-12', source: 'Le Monde', titre: 'Kiev accepte le cessez-le-feu proposé par Washington', lien: 'https://exemple.fr/a' }] },
      { mois: '2025-04', titres: [] },
    ]);
    expect(prompt.systeme).toContain('2025-03 à 2025-04');
    expect(prompt.message).toContain('[t1] (2025-03-12, Le Monde) Kiev accepte');
    expect(prompt.message).toContain('## 2025-04\n(aucun titre)');
    expect(prompt.message).toContain('2024-08-06 : Incursion dans Koursk');
    const jalons = lireReponseRattrapage(
      '{"jalons":[{"date":"2025-03-11","texte":"Kiev accepte une trêve de 30 jours","titres":["t1"],"majeur":true},{"date":"2025-04","texte":"Sans titre cité","titres":["t9"]},{"date":"mars","texte":"abc","titres":["t1"]}]}',
      prompt,
    );
    expect(jalons).toEqual([{ date: '2025-03-11', texte: 'Kiev accepte une trêve de 30 jours', portee: '', majeur: true, lien: 'https://exemple.fr/a' }]);
    expect(lireReponseRattrapage('pas du json', prompt)).toBeNull();
  });

  it('dates de jalon à la précision connue', () => {
    for (const d of ['2022', '2022-02', '2022-02-24']) expect(dateJalonSchema.safeParse(d).success).toBe(true);
    for (const d of ['22', '2022-13', '2022-02-30x', 'février 2022']) expect(dateJalonSchema.safeParse(d).success).toBe(false);
  });

  it('lit les jalons du modèle et ignore les références inconnues', () => {
    const prompt = promptJalons([
      {
        id: 'f-ukraine',
        libelle: 'Guerre en Ukraine',
        depuis: 'février 2022',
        recents: [{ date: '2022-02-24', texte: 'Invasion', aVerifier: true }],
        sujets: [{ id: 'su1', titre: 'Trêve', nbSources: 3, articles: [{ id: 'a', source: 'RFI', titre: 'Trêve signée', resume: '', publieLe: '2026-11-14T08:00:00Z' }] }],
      },
    ]);
    expect(prompt.message).toContain('2022-02-24 : Invasion (non vérifié)');
    expect(prompt.message).toContain('[S1] Trêve (3 sources)');
    const jalons = lireReponseJalons(
      '{"jalons":[{"dossier":"F1","sujet":"S1","date":"2026-11-14","texte":"Trêve signée","portee":"Première"},{"dossier":"F9","date":"2026-11-14","texte":"x y z"},{"dossier":"F1","date":"hier","texte":"abc"}]}',
      prompt,
    );
    expect(jalons).toEqual([{ front: 'f-ukraine', sujetId: 'su1', date: '2026-11-14', texte: 'Trêve signée', portee: 'Première' }]);
    expect(lireReponseJalons('pas de json', prompt)).toBeNull();
    expect(lireReponsePropositions('{"jalons":[{"date":"2014","texte":"Crimée annexée"},{"date":"?","texte":"x"}]}')).toEqual([{ date: '2014', texte: 'Crimée annexée', portee: '', majeur: false }]);
  });
});

describe('lienArchive', () => {
  const instantane = (url: string) => `https://archive.ph/newest/${url}`;
  it('garde l’adresse publiée, sans paramètres', () => {
    expect(lienArchive('https://www.ft.com/content/675941c1?syn-25a6b1a6=1')).toBe(instantane('https://www.ft.com/content/675941c1'));
    expect(lienArchive('https://asia.nikkei.com/economy/x')).toBe(instantane('https://asia.nikkei.com/economy/x'));
    expect(lienArchive('https://www.washingtonpost.com/world/2026/11/16/x/')).toBe(instantane('https://www.washingtonpost.com/world/2026/11/16/x/'));
  });
  it('rétablit le www et le slash final perdus par les anciennes collectes', () => {
    expect(lienArchive('https://nytimes.com/2026/11/16/world/x.html')).toBe(instantane('https://www.nytimes.com/2026/11/16/world/x.html'));
    expect(lienArchive('https://washingtonpost.com/world/2026/11/16/x')).toBe(instantane('https://www.washingtonpost.com/world/2026/11/16/x/'));
    expect(lienArchive('https://foreignpolicy.com/2026/11/16/x')).toBe(instantane('https://foreignpolicy.com/2026/11/16/x/'));
  });
});

describe('lienArchive : sites retenus seulement', () => {
  it('aucun lien pour un site sans instantané lisible', () => {
    expect(lienArchive('https://www.lemonde.fr/international/article/2026/11/16/x.html')).toBeUndefined();
    expect(lienArchive('https://economist.com/international/2026/11/12/x')).toBeUndefined();
    expect(lienArchive('pas une url')).toBeUndefined();
  });
});

describe('nettoyerUrl', () => {
  it('retire le pistage mais garde le www et le slash final', () => {
    expect(nettoyerUrl('http://www.Liberation.fr/a/b/?utm_source=rss#x')).toBe('https://www.liberation.fr/a/b/');
  });
});

describe('géographie des grands dossiers', () => {
  it('donne une zone à chaque grand dossier, sans doublon', () => {
    expect(ZONES.map((z) => z.id).sort()).toEqual(FRONTS.map((f) => f.id).sort());
    for (const z of ZONES) {
      expect(z.pays.length).toBeGreaterThan(0);
      expect(Math.abs(z.centre[0])).toBeLessThanOrEqual(180);
      expect(Math.abs(z.centre[1])).toBeLessThanOrEqual(90);
    }
  });

  it('points chauds : identifiants uniques, distincts des grands dossiers, coordonnées et mots valides', () => {
    const ids = POINTS_CHAUDS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of POINTS_CHAUDS) {
      expect(ZONES.some((z) => z.id === p.id), p.id).toBe(false);
      expect(Math.abs(p.point[0])).toBeLessThanOrEqual(180);
      expect(Math.abs(p.point[1])).toBeLessThanOrEqual(90);
      expect(p.mots.length, p.id).toBeGreaterThan(0);
      expect(['guerre', 'tension']).toContain(p.niveau);
    }
  });

  it('lieux stratégiques : identifiants uniques, distincts des autres, coordonnées et mots valides', () => {
    const autres = new Set([...ZONES.map((z) => z.id), ...POINTS_CHAUDS.map((p) => p.id)]);
    const ids = LIEUX_STRATEGIQUES.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const l of LIEUX_STRATEGIQUES) {
      expect(autres.has(l.id), l.id).toBe(false);
      expect(Math.abs(l.point[0])).toBeLessThanOrEqual(180);
      expect(Math.abs(l.point[1])).toBeLessThanOrEqual(90);
      expect(l.mots.length, l.id).toBeGreaterThan(0);
      expect(l.enjeu.length, l.id).toBeGreaterThan(0);
    }
  });

  it('mesure l’accélération contre la moyenne quotidienne de la semaine', () => {
    expect(acceleration(6, 14)).toBe(3);
    expect(acceleration(2, 14)).toBe(1);
    expect(acceleration(3, 6)).toBeNull(); // semaine trop maigre pour conclure
  });
});

describe('lecture de la semaine', () => {
  const art = (id: string, source: string) => ({ id, source, url: `https://${source.toLowerCase()}.fr/${id}`, titre: `Titre ${id}`, resume: 'Extrait', publieLe: '2026-11-12T08:00:00Z' });

  it('ne demande les rubriques dossiers et analyses en cours que si elles existent', () => {
    const base = { semaine: { debut: '2026-11-09', fin: '2026-11-15' }, affaires: [], analyses: [art('x1', 'IRIS')], publiees: [] };
    const nu = promptHebdo({ ...base, dossiers: [], enCours: [] });
    expect(nu.systeme).not.toContain('## Pour tes dossiers');
    expect(nu.systeme).not.toContain('## Pour tes analyses en cours');
    const plein = promptHebdo({ ...base, dossiers: [{ id: 'd', titre: 'Ukraine', etat: 'Je sais', motsCles: ['ukraine'] }], enCours: [{ titre: 'Sahel', these: 'T', statut: 'plan' }] });
    expect(plein.systeme).toContain('## Pour tes dossiers');
    expect(plein.message).toContain('- Sahel (plan) : T');
    expect(plein.refs.get('a1')?.id).toBe('x1');
  });

  it('sépare la lecture des angles, résout les références et écarte l’invention', () => {
    const refs = new Map([
      ['a1', art('id00000000000001', 'RFI')],
      ['a2', art('id00000000000002', 'IRIS')],
    ]);
    const texte = `## Ce qui relie la semaine
- **Le Golfe arbitre** [a1][a9].

## Angles
\`\`\`json
{"angles":[{"titre":"Le Golfe, nouveau courtier","these":"Riyad gagne à la médiation","pourquoi":"Trois rencontres [a2]","contrePied":"On y voit un suiveur","refs":["a1","[a2]","a9","a1"]},{"titre":"","these":"vide"}]}
\`\`\``;
    const { contenu, angles } = lireReponseHebdo(texte, refs);
    expect(contenu).toBe('## Ce qui relie la semaine\n- **Le Golfe arbitre** [RFI](https://rfi.fr/id00000000000001).');
    expect(angles).toEqual([
      {
        titre: 'Le Golfe, nouveau courtier',
        these: 'Riyad gagne à la médiation',
        pourquoi: 'Trois rencontres [IRIS](https://iris.fr/id00000000000002)',
        contrePied: 'On y voit un suiveur',
        articleIds: ['id00000000000001', 'id00000000000002'],
      },
    ]);
  });

  it('synthèse des visiteurs : forme Diploweb, dates en lettres, aucune référence ni titre', () => {
    expect(dateEnLettres('2026-12-01')).toBe('1er décembre 2026');
    expect(dateEnLettres('2026-11-29')).toBe('29 novembre 2026');
    const p = promptSynthese({ semaine: { debut: '2026-11-29', fin: '2026-12-05' }, affaires: [], analyses: [art('x1', 'IRIS')] });
    expect(p.systeme).toContain('du 29 novembre 2026 au 5 décembre 2026');
    expect(p.systeme).toContain('## Bonnes nouvelles');
    expect(p.systeme).toContain('Au sommaire');
    expect(p.message).toContain('[a1] (IRIS');
    expect(lireReponseSynthese('# Synthèse\nAu Chili, un vote [a1][a2] , puis [a3, a4].\n\n\n## Bonnes nouvelles\nBravo !')).toBe('Au Chili, un vote, puis.\n\n## Bonnes nouvelles\nBravo !');
  });

  it('garde la lecture si le JSON est cassé', () => {
    const r = lireReponseHebdo('## Signaux faibles\n- Rien.\n\n```json\n{"angles":[\n```', new Map());
    expect(r).toEqual({ contenu: '## Signaux faibles\n- Rien.', angles: [] });
  });
});

import { ageFiche, moisFiche, blocRisques, lireReponseRisque, plafonnerPoints, promptAtelier as promptAtelierR, promptBriefing as promptBriefingR, promptEssentiel as promptEssentielR } from '../src/index.ts';

describe('risque pays', () => {
  it('lit la fiche, normalise le code et refuse ce qui n’est pas une fiche', () => {
    const r = lireReponseRisque('```json\n{"pays":"irn","nom":"Iran","dateFiche":"2025-13","notes":[{"libelle":"OCDE","valeur":"7/7"},{"libelle":"","valeur":"x"}],"points":["a"]}\n```');
    expect(r).toEqual({ ok: true, fiche: { pays: 'IRN', nom: 'Iran', organisme: 'Bpifrance', dateFiche: '', notes: [{ libelle: 'OCDE', valeur: '7/7' }], tendance: '', points: ['a'] } });
    expect(lireReponseRisque('{"erreur":"un menu de restaurant"}')).toMatchObject({ ok: false, erreur: expect.stringContaining('menu') });
    expect(lireReponseRisque('{"pays":"Iran"}').ok).toBe(false);
    expect(lireReponseRisque('pas du json').ok).toBe(false);
  });

  it('plafonne les points à 600 caractères en tout', () => {
    const points = plafonnerPoints(Array.from({ length: 5 }, () => 'x'.repeat(250)));
    expect(points.join('').length).toBeLessThanOrEqual(600);
    expect(points.at(-1)).toMatch(/…$/);
  });

  it('âge de la fiche et mention « ANCIENNE » dans les prompts', () => {
    expect(ageFiche('2026-11', '2026-11-16')).toBe(15);
    expect(ageFiche('', '2026-11-16')).toBeNull();
    // Cas réels des briefings du 12 au 14/12 : 18, 21 et 19 mois affichés à tort.
    expect(moisFiche('2025-07', '2026-12-14')).toBe(17);
    expect(moisFiche('2025-04', '2026-12-12')).toBe(20);
    expect(moisFiche('2025-06-20', '2026-12-13')).toBe(17);
    expect(moisFiche('', '2026-12-14')).toBeNull();
    const fiche = { nom: 'Iran', organisme: 'Bpifrance', dateFiche: '2025-01', notes: [{ libelle: 'OCDE', valeur: '7/7' }], tendance: '', points: ['Sanctions.'] };
    const bloc = blocRisques([fiche], '2026-11-16');
    expect(bloc).toContain('ANCIENNE');
    expect(bloc).toContain('OCDE : 7/7');
    expect(bloc).toContain('(22 mois)');

    const brief = promptBriefingR({ date: '2026-11-16', articles: [], dossiers: [], risques: bloc });
    expect(brief.message).toContain('Évaluations de risque pays');
    expect(brief.systeme).toContain('pas une source de faits');
    expect(promptBriefingR({ date: '2026-11-16', articles: [], dossiers: [] }).systeme).not.toContain('risque pays');

    const ess = promptEssentielR({ front: { libelle: 'Iran' }, affaires: [], analyses: [], chronologie: [], aujourdhui: '2026-11-16', risques: bloc });
    expect(ess.systeme).toContain('## Face au risque pays');
    expect(promptEssentielR({ front: { libelle: 'Iran' }, affaires: [], analyses: [], chronologie: [], aujourdhui: '2026-11-16' }).systeme).not.toContain('Face au risque');

    const at = promptAtelierR({ action: 'oublis', titre: 't', these: '', brouillon: '', notes: [], articles: [], risques: bloc });
    expect(at.message).toContain('Iran (Bpifrance');
  });
});

describe('risque pays : réponse imparfaite', () => {
  it('accepte une virgule finale et signale un JSON tronqué', () => {
    expect(lireReponseRisque('{"pays":"DZA","nom":"Algérie","points":["a",],}').ok).toBe(true);
    const r = lireReponseRisque('{"pays":"DZA","nom":"Algérie","points":["a"');
    expect(r).toMatchObject({ ok: false, erreur: expect.stringContaining('tronqué') });
  });
});

describe('pays des fiches risque par grand dossier', () => {
  it('chaque entrée vise une zone de la carte, en codes ISO alpha-3, sans doublon avec le théâtre', () => {
    for (const [id, pays] of Object.entries(PAYS_RISQUE)) {
      const zone = ZONES.find((z) => z.id === id);
      expect(zone, id).toBeDefined();
      for (const p of pays) expect(p).toMatch(/^[A-Z]{3}$/);
      expect(pays.filter((p) => zone!.pays.includes(p)), id).toEqual([]);
    }
  });
});

describe('joursFraicheurFond', () => {
  it('étale le délai du fond : deux grands dossiers par jour, de 13 à 18, puis en boucle', () => {
    const delais = FRONTS.map((f) => joursFraicheurFond(f.id));
    expect(delais.slice(0, 4)).toEqual([13, 13, 14, 14]);
    expect(delais.every((d) => d >= 13 && d <= 18)).toBe(true);
    // Rangs 12 et plus (grands dossiers ajoutés) : la boucle reprend à 13.
    const ajout = { ...FRONTS[0]!, id: 'f-ajout-test' };
    FRONTS.push(...Array.from({ length: 12 - FRONTS.length }, (_, i) => ({ ...ajout, id: `f-bourrage-${i}` })), ajout);
    try {
      expect(joursFraicheurFond('f-ajout-test')).toBe(13);
    } finally {
      FRONTS.splice(FRONTS.findIndex((f) => f.id.startsWith('f-bourrage-') || f.id === 'f-ajout-test'));
    }
  });
});
