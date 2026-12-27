/**
 * El servicio (ADR 0033): el editor siempre abierto, con su botón de publicar, y las mejoras de Myzum
 * puestas solas en tu web. Se ejecuta desde su propia copia del código, que nadie más toca.
 *
 *   node tools/site/src/auto.ts --install [local/<nombre>.myzum.yaml]   lo prepara, desde tu copia
 *   node tools/site/src/auto.ts <archivo>                               lo que arranca systemd
 */
import { cpSync, existsSync, mkdirSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { constants, homedir, setPriority, userInfo } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { createEditor } from './edit-app.ts';
import type { Publisher } from './edit-app.ts';
import { HOST, serverOf } from './edit-server.ts';
import { printable } from './pages.ts';
import { Platform } from './platform.ts';
import { Note, OWN_CODE, release, ROOT, runIn, samePage, settled, Shelf } from './release.ts';
import { unitOf } from './unit.ts';
import { repoOf, update } from './updates.ts';

const EVERY = 5 * 60_000;
const say = (text: string) => console.log(text.split('\n').map(printable).join('\n    '));
const stop = (why: string): never => {
  console.error(`✖ ${why}`);
  process.exit(1);
};
const reason = (error: unknown) => (error instanceof Error ? error.message : 'error desconocido');

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { install: { type: 'boolean', default: false } },
});

/** Clona, comprueba, instala y compila. Lo único que queda por hacer es de root. */
async function install(file: string): Promise<void> {
  const user = userInfo().username;
  if (process.getuid?.() === 0) stop('Lánzalo con tu usuario: el servicio no debe ser root.');
  const here = runIn(ROOT);
  const repo = repoOf(await here('git', ['remote', 'get-url', 'origin']));
  if (!repo) return stop('El origen de esta copia no es un repositorio de GitHub.');
  const url = `https://github.com/${repo}.git`;
  if (!existsSync(join(OWN_CODE, '.git'))) {
    say('· Preparando la copia del servicio…');
    mkdirSync(OWN_CODE, { recursive: true, mode: 0o700 });
    await runIn(OWN_CODE)('git', ['init', '--quiet']);
    await runIn(OWN_CODE)('git', ['remote', 'add', 'origin', url]);
  }
  // Los modelos no están en el repo; y la dirección de tu web evita que se cierre al actualizar.
  for (const own of ['vendor', 'apps/web/.site-host']) {
    const [from, to] = [join(ROOT, own), join(OWN_CODE, own)];
    if (existsSync(from)) cpSync(from, to, { recursive: true });
  }
  // Se vuelve a preparar entera: así `--install` también arregla una copia que se haya roto.
  for (const name of ['version', 'fallos']) new Note(name).write('');
  say('· Instalando y compilando. Tarda unos minutos…');
  const result = await update({ repo, exec: runIn(OWN_CODE) });
  if (result.did !== 'updated' && result.did !== 'nothing') return stop(result.why);

  const unit = unitOf({
    user,
    root: OWN_CODE,
    node: process.execPath,
    path: process.env['PATH'] ?? '',
    file,
  });
  if (!unit) return stop('El usuario o alguna ruta lleva caracteres que un servicio no admite.');
  const saved = join(homedir(), 'myzum.service');
  writeFileSync(saved, unit, { mode: 0o644 });
  console.log(`✔ Listo. Falta activarlo, una sola vez y como root:

    install -m 644 ${saved} /etc/systemd/system/ && systemctl enable myzum && systemctl restart myzum
`);
}

async function serve(file: string): Promise<void> {
  const own = existsSync(OWN_CODE) ? realpathSync(OWN_CODE) : '';
  if (realpathSync(ROOT) !== own) stop('Esto lo arranca el servicio. Para prepararlo: --install');
  const exec = runIn(ROOT);
  const repo = repoOf(await exec('git', ['remote', 'get-url', 'origin']));
  if (!repo) return stop('El origen de esta copia no es un repositorio de GitHub.');
  const [published, pending] = [new Shelf('publicado'), new Shelf('pendiente')];

  /** Publicar y actualizar usan los mismos archivos: van en fila. */
  let queue: Promise<void> = Promise.resolve();
  const line = (job: () => Promise<void>): Promise<void> => (queue = queue.then(job, job));

  let state: ReturnType<Publisher['state']> = 'idle';
  /** Lo pendiente se guarda en disco: si el servicio se reinicia a mitad, sigue por ahí. */
  const publish = () => {
    state = 'working';
    void line(async () => {
      try {
        await release(pending.files(), exec);
        state = 'idle';
        say('✔ Publicado.');
      } catch (error) {
        state = 'failed';
        say(`✖ No se ha publicado: ${reason(error)}`);
      }
      pending.clear();
    });
  };
  const publisher: Publisher = {
    state: () => state,
    current: (page) =>
      samePage(
        page,
        published.pages().find((p) => p.name === page.name),
      ),
    start: (page) => {
      // El resto de páginas siguen como están en internet.
      pending.set([...published.pages().filter((p) => p.name !== page.name), page]);
      publish();
    },
  };

  const platform = new Platform({ root: ROOT, exec, line });
  let said = '';
  let leaving = false;
  const check = async () => {
    // Va antes, y con el código que ya está en marcha: es el que se compiló en la última vuelta.
    const kept = await platform.keepUp();
    if (kept === 'updated') say('✔ La plataforma, al día.');
    if (kept === 'failed') say(`✖ Plataforma sin actualizar: ${platform.status().why}`);
    if (leaving || platform.busy()) return;
    const result = await update({ repo, exec }).catch((error: unknown) => ({
      did: 'failed' as const,
      why: reason(error),
    }));
    if (result.did === 'updated') {
      say(`✔ Myzum ${result.commit.slice(0, 7)}${result.published ? ', ya en tu web' : ''}.`);
      // systemd vuelve a arrancarlo, ya con el código nuevo. Antes, lo que se haya pedido entretanto.
      leaving = true;
      void settled(line, () => platform.busy()).then(() => process.exit(0));
      return;
    }
    // El mismo aviso cada cinco minutos solo ensucia el registro.
    const why = result.did === 'nothing' ? '' : result.why;
    if (why && why !== said) say(`· Sin actualizar: ${why}`);
    said = why;
  };
  if (pending.files().length) publish();
  const loop = () => void line(check).finally(() => setTimeout(loop, EVERY));
  loop();

  // Si el editor no puede abrirse, las actualizaciones siguen: quizá traigan el arreglo.
  try {
    const editor = createEditor(file, join(ROOT, 'apps/web/dist'), publisher, platform);
    const server = serverOf(editor.fetch);
    server.on('error', (error) => say(`✖ Editor cerrado: ${error.message}`));
    server.listen(Number(HOST.split(':')[1]), '127.0.0.1', () =>
      say(`✔ Editando ${basename(file)} en http://${HOST}/`),
    );
  } catch (error) {
    say(`✖ Editor cerrado: ${reason(error)}`);
  }
}

// Cede el paso a todo lo demás del equipo. Lo heredan los procesos que abre, que son los que pesan.
setPriority(constants.priority.PRIORITY_LOW);

const [asked] = positionals;
if (values.install) {
  const local = join(ROOT, 'local');
  const found = existsSync(local)
    ? readdirSync(local).filter((f) => f.endsWith('.myzum.yaml'))
    : [];
  if (!asked && found.length !== 1) {
    stop(found.length ? 'Hay varias páginas: di cuál.' : 'No hay ningún local/*.myzum.yaml.');
  }
  const file = asked ? resolve(asked) : join(local, found[0] ?? '');
  if (!file.endsWith('.myzum.yaml') || !existsSync(file)) stop('Ese archivo no existe.');
  await install(file).catch((error: unknown) => stop(reason(error)));
} else if (asked) await serve(resolve(asked));
else stop('Falta el archivo. Para prepararlo: --install');
