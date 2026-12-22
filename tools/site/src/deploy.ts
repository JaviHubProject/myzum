/**
 * `pnpm site:deploy`: publica en tu cuenta de Cloudflare lo que preparó `site:build`. Usa tu
 * sesión de `wrangler login`; aquí no se pide ni se guarda ninguna credencial.
 *
 *   --dry-run        compila y comprueba, sin subir nada
 *   --yes            sin preguntar
 *   --host <host>    si usas un dominio propio en vez de *.workers.dev, o si has cambiado de
 *                    cuenta o de subdominio
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { pageSlug } from '@myzum/shared';
import { isSafeHost } from '../../../apps/worker/src/security/host.ts';
import { hostFrom } from './pages.ts';
import { Approved } from './release.ts';

const WORKER = fileURLToPath(new URL('../../../apps/worker/', import.meta.url));
const SITE = fileURLToPath(new URL('../../../apps/web/.site.json', import.meta.url));
/** Dirección del último despliegue correcto (ignorado por git; `site:build` no lo toca). */
const HOST = fileURLToPath(new URL('../../../apps/web/.site-host', import.meta.url));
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

const { home, files } = JSON.parse(readFileSync(SITE, 'utf8')) as {
  home?: unknown;
  files?: string[];
};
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
      // Hay que leer lo que imprime, así que Wrangler no puede preguntar nada.
      stdio: ['ignore', 'pipe', 'inherit'],
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
    },
  );
  process.stdout.write(run.stdout);
  if (run.status !== 0) {
    stop(
      'Wrangler ha fallado. Lo habitual la primera vez:\n' +
        '    · sin sesión: `pnpm site:login`\n' +
        '    · sin subdominio workers.dev: entra una vez en Cloudflare → Workers & Pages',
    );
  }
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
    `Se va a publicar en internet todo lo de arriba, con "${slugText}" de portada, en el Worker\n` +
      '"myzum-portfolio" de tu cuenta de Cloudflare. ¿Seguir? [s/N] ',
  );
  ask.close();
  if (!/^s[ií]?$/i.test(answer.trim())) stop('Cancelado: no se ha subido nada.');
}

// Solo la primera vez, cuando aún no se sabe la dirección, se sube cerrado (todo da 421) y
// después se abre. Desde entonces se sube directamente abierto: la web no se cae al actualizar.
let saved = '';
try {
  saved = readFileSync(HOST, 'utf8').trim();
} catch {
  // Aún no se ha desplegado nunca desde aquí.
}
const known = values.host ?? (isSafeHost(saved) ? saved : null);
const host = known ?? hostFrom(deploy(''));
if (!host) stop('No encuentro la dirección en la salida de Wrangler: repite con --host.');
else {
  const real = hostFrom(deploy(host));
  // Otra cuenta u otro subdominio: el sitio nuevo está cerrado y el viejo sigue en internet.
  // Con un dominio propio no se compara: Wrangler imprime siempre el de workers.dev.
  if (host.endsWith('.workers.dev') && real && real !== host) {
    stop(
      `Has desplegado en ${real}, no en ${host}.\n` +
        `    · Para abrir el nuevo: \`pnpm site:deploy --host ${real}\`\n` +
        `    · El de ${host} sigue publicado: bórralo en la cuenta donde esté.`,
    );
  }
  writeFileSync(HOST, `${host}\n`);
  // Quien ha dicho que sí a esto lo ha dado por bueno: las próximas mejoras de Myzum saldrán con lo
  // mismo, aunque después se empiece a cambiar otra cosa (ADR 0033).
  const approved = new Approved();
  const own = (files ?? []).filter((f) => !f.startsWith(approved.dir));
  if (own.length) approved.set(own);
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
