import type { D1Migration } from 'cloudflare:test';
import type { PageDO } from '../src/page/page-do.ts';

declare global {
  namespace Cloudflare {
    interface Env {
      DB: D1Database;
      PAGE: DurableObjectNamespace<PageDO>;
      ASSETS: Fetcher;
      TEST_MIGRATIONS: D1Migration[];
    }
  }
}
