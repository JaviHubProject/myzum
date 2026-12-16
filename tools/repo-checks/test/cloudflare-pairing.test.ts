import { describe, expect, it } from 'vitest';
import { checkWorkersTypesPairing } from '../src/cloudflare-pairing.ts';

const wrangler = (types: string) => ({
  version: '4.999.0',
  dependencies: { '@cloudflare/workers-types': types },
});
const worker = (types: string) => ({ devDependencies: { '@cloudflare/workers-types': types } });

describe('pareja wrangler / workers-types', () => {
  it('pasa si coinciden', () => {
    expect(checkWorkersTypesPairing(worker('5.1'), wrangler('5.1'))).toBeNull();
  });

  it('falla si Dependabot sube solo uno de los dos', () => {
    expect(checkWorkersTypesPairing(worker('5.2'), wrangler('5.1'))).toMatch(/no coincide/);
    expect(checkWorkersTypesPairing(worker('5.1'), wrangler('5.2'))).toMatch(/súbelos juntos/);
  });

  it('falla si falta en cualquiera de los dos', () => {
    expect(checkWorkersTypesPairing({}, wrangler('5.1'))).toMatch(/no declara/);
    expect(checkWorkersTypesPairing(worker('5.1'), { version: '4' })).toMatch(/no fija/);
  });
});
