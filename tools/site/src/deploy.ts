/**
 * `pnpm site:deploy`: publica en tu cuenta de Cloudflare lo que preparó `site:build`. Usa tu
 * sesión de `wrangler login`; aquí no se pide ni se guarda ninguna credencial.
 *
 *   --dry-run        compila y comprueba, sin subir nada
 *   --yes            sin preguntar
 *   --host <host>    si usas un dominio propio en vez de *.workers.dev
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { pageSlug } from '@myzum/shared';
import { isSafeHost } from '../../../apps/worker/src/security/host.ts';
import { hostFrom } from './pages.ts';

const WORKER = fileURLToPath(new URL('../../../apps/worker/', import.meta.url));
const SITE = fileURLToPath(new URL('../../../apps/web/.site.json', import.meta.url));
const WRANGLER = realpathSync(join(WORKER, 'node_modules/wrangler/bin/wrangler.js'));

const { values } = parseArgs({
  options: {
    'dry-run': { type: 'boolean', default: false },
    yes: { type: 'boolean', default: false },
    host: { type: 'string' },
  },
});
const stop = (why: string): never => {
  console.error(`✖ ${why}`);
  process.exit(1);
};

const { home } = JSON.parse(readFileSync(SITE, 'utf8')) as { home?: unknown };
const slug = pageSlug.safeParse(home);
if (!slug.success) stop('Falta la portada: ejecuta antes `pnpm site:build`.');
const slugText = slug.success ? slug.data : '';
if (values.host !== undefined && !isSafeHost(values.host)) stop('--host no es un dominio válido.');

/** Lanza Wrangler con los hosts permitidos y devuelve lo que imprime. */
function deploy(host: string, extra: string[] = []): string {
  const vars = [`ALLOWED_HOSTS:${host}`, `HSTS_HOST:${host}`, `HOME_SLUG:${slugText}`];
  const args = ['deploy', '--config', 'wrangler.site.jsonc', ...extra];
  const run = spawnSync(
    process.execPath,
    [WRANGLER, ...args, ...vars.flatMap((v) => ['--var', v])],
    {
      cwd: WORKER,
      encoding: 'utf8',
      // La entrada sigue siendo la terminal, por si Wrangler pregunta algo (el subdominio).
      stdio: ['inherit', 'pipe', 'inherit'],
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
    },
  );
  process.stdout.write(run.stdout);
  if (run.status !== 0) stop('Wrangler ha fallado. Si es por la sesión: `pnpm site:login`.');
  return run.stdout;
}

if (values['dry-run']) {
  deploy(values.host ?? 'ejemplo.workers.dev', ['--dry-run']);
  console.log('✔ Listo para desplegar. No se ha subido nada.');
  process.exit(0);
}

if (!values.yes) {
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await ask.question(
    `Se va a publicar en internet la página "${slugText}" y las demás de arriba. ¿Seguir? [s/N] `,
  );
  ask.close();
  if (!/^s[ií]?$/i.test(answer.trim())) stop('Cancelado: no se ha subido nada.');
}

// La primera vez no se sabe la dirección: se sube cerrado (todo da 421) y después se abre.
const host = values.host ?? hostFrom(deploy(''));
if (!host) stop('No encuentro la dirección en la salida de Wrangler: repite con --host.');
else {
  deploy(host);
  const url = `https://${host}/`;
  // Cloudflare tarda unos segundos en repartir la versión nueva.
  for (let i = 0; i < 20; i++) {
    const res = await fetch(url, { redirect: 'manual' }).catch(() => null);
    if (res?.status === 302 && res.headers.get('content-security-policy')) {
      console.log(`\n✔ Publicado: ${url}`);
      process.exit(0);
    }
    await new Promise((next) => setTimeout(next, 3000));
  }
  console.log(`\n⚠ Subido, pero ${url} aún no responde. Prueba en un par de minutos.`);
}
