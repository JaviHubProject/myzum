import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { assertLocalUrl, loadConfig, parseDevVars, sendSeed } from '../src/seed.ts';

const VALID = `
version: 1
page:
  slug: ada-demo
  displayName: Ada Demo
  ownerLogin: ada-demo
  title: { es: Proyectos de Ada }
visitors: { defaultMode: safe }
projects:
  - id: tienda
    name: Tienda Ficticia
    summary: { es: Una tienda de ejemplo. }
    order: 0
    preset: web-app
`;

describe('loadConfig', () => {
  const examples = new URL('../../../examples/', import.meta.url);
  const files = readdirSync(examples).filter((f) => f.endsWith('.myzum.yaml'));

  it('hay al menos un ejemplo en examples/', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files)('el ejemplo %s es una config válida', (file) => {
    const r = loadConfig(readFileSync(new URL(file, examples), 'utf8'));
    expect(r).toMatchObject({ ok: true });
  });

  it('valida y prepara el JSON original', () => {
    const r = loadConfig(VALID);
    expect(r).toMatchObject({ ok: true, slug: 'ada-demo', ownerLogin: 'ada-demo' });
    if (r.ok) expect(JSON.parse(r.json)).not.toHaveProperty('page.theme'); // sin valores por defecto
  });

  it('una config inválida no se prepara para enviar', () => {
    const r = loadConfig(VALID.replace('preset: web-app', 'preset: nave-espacial'));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.join()).toContain('projects.0.preset');
  });

  it('YAML roto o con bomba de alias', () => {
    expect(loadConfig('a: [1, 2').ok).toBe(false);
    const bomb = ['a: &a [x, x, x, x, x, x, x, x, x]']
      .concat(
        Array.from(
          { length: 8 },
          (_, i) =>
            `${'bcdefghi'[i]}: &${'bcdefghi'[i]} [${Array(9)
              .fill(i ? `*${'bcdefghi'[i - 1]}` : '*a')
              .join(', ')}]`,
        ),
      )
      .join('\n');
    expect(loadConfig(bomb).ok).toBe(false);
  });
});

describe('parseDevVars', () => {
  it('lee claves, quita comillas e ignora comentarios', () => {
    expect(parseDevVars('# c\nDEV_SEED_TOKEN="abc"\n  OTRA = x \n#X=1\n')).toEqual({
      DEV_SEED_TOKEN: 'abc',
      OTRA: 'x',
    });
  });
});

describe('assertLocalUrl', () => {
  it.each([
    'http://localhost:8787',
    'http://127.0.0.1:9000',
    'http://[::1]:8787',
    'http://LOCALHOST:8787',
  ])('admite %s', (u) => {
    expect(() => assertLocalUrl(u)).not.toThrow();
  });
  it.each([
    'https://myzum.example',
    'http://localhost.evil.test',
    'http://evil.test#@localhost',
    'http://localhost@evil.test',
    'http://user:pass@localhost:8787',
    'http://user@127.0.0.1:8787',
    'http://127.0.0.1.nip.io',
    'http://0.0.0.0:8787',
    'http://10.0.0.1',
    'https://localhost',
    'file:///etc/passwd',
  ])('rechaza %s (el token nunca sale de la máquina)', (u) => {
    expect(() => assertLocalUrl(u)).toThrow();
  });
});

type Seen = { method: string; url: string; headers: IncomingMessage['headers']; body: string };
const servers: Server[] = [];
afterEach(() => {
  for (const s of servers.splice(0)) s.close();
});

/** Servidor HTTP real en 127.0.0.1 que registra lo que recibe. */
async function serve(handler: (req: IncomingMessage, res: ServerResponse) => void) {
  const seen: Seen[] = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c: Buffer) => (body += c.toString()));
    req.on('end', () => {
      seen.push({ method: req.method ?? '', url: req.url ?? '', headers: req.headers, body });
      handler(req, res);
    });
  });
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;
  return { seen, base: new URL(`http://127.0.0.1:${port}`) };
}

const TOKEN = 'secreto-'.padEnd(64, 'x');
const CFG = { slug: 'ada-demo', ownerLogin: 'ada-demo', json: '{"version":1}' };

describe('sendSeed', () => {
  it('el token va solo en Authorization: nunca en la URL', async () => {
    const target = await serve((_q, res) => res.end('{"ok":true}'));
    const res = await sendSeed(target.base, TOKEN, CFG);
    expect(res?.status).toBe(200);
    const [req] = target.seen;
    expect(req?.url).toBe('/__dev/seed/ada-demo');
    expect(req?.url).not.toContain(TOKEN);
    expect(req?.headers.authorization).toBe(`Bearer ${TOKEN}`);
    expect(req?.body).toBe(CFG.json);
  });

  it.each([301, 302, 303, 307, 308])(
    'una redirección %i no se sigue: el otro host no recibe ni cuerpo ni token',
    async (status) => {
      const other = await serve((_q, res) => res.end('robado'));
      const first = await serve((_q, res) => {
        res.writeHead(status, { location: new URL('/captura', other.base).href }).end();
      });
      expect(await sendSeed(first.base, TOKEN, CFG)).toBeNull();
      expect(first.seen).toHaveLength(1);
      expect(other.seen).toHaveLength(0);
    },
  );

  it('se niega a enviar a un host no local aunque se le pase un URL ya construido', async () => {
    await expect(sendSeed(new URL('http://evil.test'), TOKEN, CFG)).rejects.toThrow();
  });

  it('el código nunca interpola el token salvo en la cabecera, ni lo registra', () => {
    const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
    const all = src('seed.ts') + src('main.ts');
    expect(all.match(/\$\{token\}/g)).toHaveLength(1);
    expect(src('seed.ts')).toContain('authorization: `Bearer ${token}`');
    for (const line of all.split('\n').filter((l) => /console\./.test(l))) {
      expect(line).not.toMatch(/token\b(?!\s*coincide)/);
    }
  });
});
