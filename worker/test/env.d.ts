// Types des liaisons disponibles dans les tests (cloudflare:workers).
type EnvVeille = import('../src/env.ts').Env;
type ModuleVeille = typeof import('../src/index.ts');

declare namespace Cloudflare {
  interface Env extends EnvVeille {}
  interface GlobalProps {
    mainModule: ModuleVeille;
  }
}
