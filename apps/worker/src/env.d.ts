// Tipos globales de Workers: el módulo principal da tipo a `exports` de
// `cloudflare:workers` (lo que usan los tests de integración).
import type * as mainModule from './index.ts';

declare global {
  namespace Cloudflare {
    interface GlobalProps {
      mainModule: typeof mainModule;
    }
  }
}
