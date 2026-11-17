// Types des liaisons disponibles dans les tests (cloudflare:workers).
type EnvVeille = import('../src/env.ts').Env;
type ModuleVeille = typeof import('../src/index.ts');

declare namespace Cloudflare {
  interface Env extends EnvVeille {}
  interface GlobalProps {
    mainModule: ModuleVeille;
  }
}

/** Import d'un fichier en texte brut (Vite), pour relire wrangler.jsonc dans les tests. */
declare module '*?raw' {
  const texte: string;
  export default texte;
}
