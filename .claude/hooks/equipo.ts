/**
 * Cuenta a tu Myzum qué están haciendo tus agentes de IA (ADR 0045, 0052).
 *
 *   node equipo.mjs enlazar https://tu-myzum CODIGO   conecta esta carpeta; el código lo da el editor
 *   node equipo.mjs proponer codex myzum-oficina.json manda la oficina que propone la IA
 *   node equipo.mjs avisar codex                      lo que ejecutan los hooks
 *   node equipo.mjs desconectar                       deja de contar lo de esta carpeta
 *
 * La IA da a cada hook lo que hace el agente entero: órdenes, código, rutas. **Aquí se queda.** Solo
 * sale el puesto, qué clase de cosa hace y cómo le va. Sin dependencias, y sin esperar ni molestar: si
 * algo falla, no se dice nada y el agente sigue.
 *
 * Myzum sirve este mismo archivo, sin los tipos, en /assets/equipo.mjs.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

type Doing = 'thinking' | 'reading' | 'writing' | 'running' | 'searching' | 'delegating';
type State = 'working' | 'waiting' | 'trouble' | 'done';
export interface Beat {
  page: string;
  post: string;
  run: string;
  doing: Doing;
  state: State;
  title?: string;
}
type Ai = 'claude' | 'codex' | 'cursor' | 'gemini' | 'copilot';
type Input = Record<string, unknown>;
interface Link {
  site: string;
  /** La dirección de su ciudad allí: `ciudad-ada`. */
  page: string;
  /** La de Claude Code, y la de cada una de las demás que trabajen en la misma carpeta. */
  key: string;
  others?: Partial<Record<Ai, string>>;
  /** Mandar también el título corto de cada encargo. */
  titles: boolean;
}
/** Lo último que se contó de un encargo. */
interface Last {
  at: number;
  doing: Doing;
  state: State;
  failures: number;
}
interface Memory {
  runs: Record<string, Last>;
  /** Títulos de encargos recién dados, hasta que empieza quien los lleva. */
  titles: Record<string, string>;
}

const TOOLS: Record<string, Doing> = {
  ...{ Read: 'reading', Glob: 'reading', Grep: 'reading', LS: 'reading', NotebookRead: 'reading' },
  ...{ Edit: 'writing', Write: 'writing', MultiEdit: 'writing', NotebookEdit: 'writing' },
  ...{ Bash: 'running', PowerShell: 'running', BashOutput: 'running' },
  ...{ WebFetch: 'searching', WebSearch: 'searching', ToolSearch: 'searching' },
  ...{ Agent: 'delegating', Task: 'delegating' },
  // Codex y Cursor.
  ...{ apply_patch: 'writing', Delete: 'writing', Shell: 'running', spawn_agent: 'delegating' },
  // Gemini.
  ...{ read_file: 'reading', read_many_files: 'reading', list_directory: 'reading' },
  ...{ glob: 'reading', grep_search: 'reading', search_file_content: 'reading' },
  ...{ write_file: 'writing', replace: 'writing', run_shell_command: 'running' },
  ...{ google_web_search: 'searching', web_fetch: 'searching' },
};
/** Como mucho un aviso cada tanto por encargo si solo cambia lo que hace. */
const EVERY_MS = 10_000;
/** Y uno de vez en cuando aunque no cambie nada: diez minutos callado es haber terminado. */
const STILL_MS = 120_000;
/** Un fallo es normal; varios seguidos son un problema. */
const TROUBLE = 3;
const FORGET_MS = 60 * 60_000;

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
/** `anthropic-skills:Revisor` → `anthropic-skills-revisor`: el puesto que admite Myzum. */
const postOf = (type: string): string =>
  type
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

const CURSOR: Record<string, string> = {
  beforeSubmitPrompt: 'UserPromptSubmit',
  subagentStart: 'SubagentStart',
  subagentStop: 'SubagentStop',
  preToolUse: 'PreToolUse',
  postToolUseFailure: 'PostToolUseFailure',
  stop: 'Stop',
};
const GEMINI: Record<string, string> = {
  BeforeAgent: 'UserPromptSubmit',
  BeforeTool: 'PreToolUse',
  AfterTool: 'PostToolUse',
  AfterAgent: 'Stop',
};
const objectOf = (v: unknown): Input => (typeof v === 'object' && v !== null ? (v as Input) : {});

/** Cada IA cuenta lo mismo a su manera: aquí se pone como lo cuenta Claude Code. */
export function translate(ai: Ai, input: Input): Input {
  const event = text(input['hook_event_name']);
  if (ai === 'cursor') {
    // Al acabar, Cursor no dice cuál de los dos del mismo tipo era: se distinguen por su tipo.
    const who = event.startsWith('subagent') ? text(input['subagent_type']) || 'subagente' : '';
    const roots = input['workspace_roots'];
    const root = text(input['cwd']) || text(Array.isArray(roots) ? roots[0] : '');
    return {
      tool_name: input['tool_name'],
      hook_event_name:
        event === 'stop' && input['status'] === 'error' ? 'StopFailure' : CURSOR[event],
      session_id:
        text(input['parent_conversation_id']) ||
        text(input['conversation_id']) ||
        text(input['session_id']),
      // En Windows llega como `/c:/Users/…`.
      cwd: root.replace(/^\/(?=[a-z]:)/i, ''),
      ...(who && { agent_type: who, agent_id: who }),
    };
  }
  if (ai === 'gemini') {
    const failed = event === 'AfterTool' && objectOf(input['tool_response'])['error'];
    const asks = event === 'Notification' && input['notification_type'] === 'ToolPermission';
    return {
      ...input,
      hook_event_name: failed ? 'PostToolUseFailure' : asks ? 'PermissionRequest' : GEMINI[event],
    };
  }
  if (ai === 'copilot' && event.startsWith('Subagent')) {
    const who = text(input['agent_type']) || text(input['agent_name']);
    return { ...input, agent_type: who, agent_id: who };
  }
  return input;
}

/** De lo que da Claude Code a lo que se cuenta, o nada. Pura: aquí se decide todo lo que sale. */
export function beatFrom(input: Input, memory: Memory, link: Link, now: number): Beat | null {
  const event = text(input['hook_event_name']);
  const type = text(input['agent_type']);
  const agent = text(input['agent_id']);
  const post = agent || event.startsWith('Subagent') ? postOf(type) : 'jefe';
  const session = text(input['session_id']);
  if (!post || !session) return null;
  // Con la llave de por medio: el identificador de la sesión no se puede deducir de este.
  const run = createHmac('sha256', link.key)
    .update(`${session}:${agent}`)
    .digest('base64url')
    .slice(0, 22);
  const last = memory.runs[run];
  const tool = text(input['tool_name']);
  let doing: Doing = last?.doing ?? 'thinking';
  let state: State = 'working';
  let failures = last?.failures ?? 0;
  switch (event) {
    case 'SubagentStart':
    case 'UserPromptSubmit':
      [doing, failures] = ['thinking', 0];
      break;
    case 'PreToolUse':
      doing = (Object.hasOwn(TOOLS, tool) && TOOLS[tool]) || 'thinking';
      if (failures >= TROUBLE) state = 'trouble';
      if (link.titles && doing === 'delegating') {
        const args = objectOf(input['tool_input']);
        const title = text(args['description']).replace(/\s+/g, ' ').trim().slice(0, 60);
        if (title) memory.titles[postOf(text(args['subagent_type']))] = title;
      }
      break;
    case 'PostToolUse':
      // Solo interesa si con esto se ha salido de un problema.
      if (failures < TROUBLE) {
        if (last) last.failures = 0;
        return null;
      }
      failures = 0;
      break;
    case 'PostToolUseFailure':
      failures += 1;
      if (failures >= TROUBLE) state = 'trouble';
      break;
    case 'PermissionRequest':
      state = 'waiting';
      break;
    case 'StopFailure':
      state = 'trouble';
      break;
    case 'SubagentStop':
    case 'Stop':
      state = 'done';
      break;
    default:
      return null;
  }
  const quiet = now - (last?.at ?? 0);
  const news = !last || last.state !== state || (last.doing !== doing && quiet >= EVERY_MS);
  memory.runs[run] = {
    failures,
    ...(news || quiet >= STILL_MS
      ? { at: now, doing, state }
      : { at: last.at, doing: last.doing, state: last.state }),
  };
  if (!news && quiet < STILL_MS) return null;
  const title = event === 'SubagentStart' ? memory.titles[post] : undefined;
  if (title) Reflect.deleteProperty(memory.titles, post);
  return { page: link.page, post, run, doing, state, ...(title && { title }) };
}

// --- Este equipo ---------------------------------------------------------------------------------

const HOME = () => join(process.env['XDG_CONFIG_HOME'] || join(homedir(), '.config'), 'myzum');
const LINKS = () => join(HOME(), 'equipo.json');
/** La copia que se queda en este equipo, y la que ejecutan los hooks. */
const COPY = () => join(HOME(), 'equipo.mjs');
const SELF = fileURLToPath(import.meta.url);

function read<T>(file: string, otherwise: T): T {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch {
    return otherwise;
  }
}
/** De golpe y solo para quien lo usa: varios hooks a la vez no lo dejan a medias. */
function write(file: string, value: unknown, mode = 0o600): void {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const draft = `${file}.${randomBytes(6).toString('hex')}`;
  writeFileSync(draft, `${JSON.stringify(value, null, 2)}\n`, { mode, flag: 'wx' });
  renameSync(draft, file);
}

/** La llave de la carpeta en la que se trabaja, o de la que la contiene más de cerca. */
export function linkFor(cwd: string, links: Record<string, Link>): Link | null {
  // En Windows, `c:\\x` y `C:\\X` son la misma carpeta.
  const fold = (path: string) => (process.platform === 'win32' ? path.toLowerCase() : path);
  const here = fold(resolve(cwd));
  const under = (dir: string) =>
    here === dir || here.startsWith(dir.endsWith(sep) ? dir : dir + sep);
  const [best] = Object.keys(links)
    .filter((dir) => under(fold(dir)))
    .sort((a, b) => b.length - a.length);
  return best === undefined ? null : (links[best] ?? null);
}

export const fingerprint = (key: string): string => createHash('sha256').update(key).digest('hex');

/** Las sesiones que terminaron hace un día no dejan nada. */
function forgetOld(dir: string, now: number): void {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const old = join(dir, name);
    if (now - statSync(old).mtimeMs > 24 * FORGET_MS) rmSync(old, { force: true });
  }
}

async function heard(): Promise<string> {
  let raw = '';
  for await (const chunk of process.stdin) raw += String(chunk);
  return raw;
}

const post = (site: string, path: string, body: unknown, key?: string, ms = 3000) =>
  fetch(`${site}/api/equipo${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(key && { Authorization: `Bearer ${key}` }) },
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(ms),
  });

/** Un aviso de un hook. `ai` falta en los del repo de Myzum, que son de Claude Code. */
async function tell(ai: Ai | undefined): Promise<void> {
  // Cursor y Gemini esperan un JSON; vacío, no cambia nada de lo que iban a hacer.
  if (ai === 'cursor' || ai === 'gemini') console.log('{}');
  const raw = await heard();
  // Con los hooks puestos en todo el equipo, los del repo contarían lo mismo dos veces.
  if (!ai && isOurs(read<Settings>(HOOKS.claude.file(), {}))) return;
  const input = translate(ai ?? 'claude', JSON.parse(raw) as Input);
  const found = linkFor(text(input['cwd']) || process.cwd(), read(LINKS(), {}));
  const key = !ai || ai === 'claude' ? found?.key : found?.others?.[ai];
  if (!found || !key) return;
  const link = { ...found, key };
  const now = Date.now();
  // Un archivo por sesión: dos a la vez no se pisan.
  const session = fingerprint(`${key}:${text(input['session_id'])}`).slice(0, 24);
  const dir = join(HOME(), 'sesiones');
  const file = join(dir, `${session}.json`);
  if (!existsSync(file)) forgetOld(dir, now);
  const memory = read<Memory>(file, { runs: {}, titles: {} });
  for (const [run, last] of Object.entries(memory.runs)) {
    if (now - last.at > FORGET_MS) Reflect.deleteProperty(memory.runs, run);
  }
  const beat = beatFrom(input, memory, link, now);
  write(file, memory);
  if (!beat) return;
  if (!ai || ai === 'claude') {
    await post(link.site, '', beat, key);
    return;
  }
  // Las demás esperan a que el hook acabe: lo manda otro proceso, y la IA sigue ya. La llave va por su
  // entrada, no en la orden, que la vería cualquiera en la lista de procesos.
  const child = spawn(process.execPath, [SELF, 'mandar'], {
    detached: true,
    stdio: ['pipe', 'ignore', 'ignore'],
    windowsHide: true,
  });
  await new Promise<void>((done) => {
    child.on('error', () => done());
    child.stdin.on('error', () => done());
    child.stdin.end(JSON.stringify({ site: link.site, key, beat }), () => done());
  });
  child.unref();
}

async function send(): Promise<void> {
  const { site, key, beat } = JSON.parse(await heard()) as Record<string, string>;
  await post(text(site), '', beat, text(key));
}

// --- Los hooks de cada IA ------------------------------------------------------------------------

type Settings = { version?: number; hooks?: Record<string, unknown> } & Input;
const under = (variable: string, folder: string, file: string) => () =>
  join(process.env[variable] || join(homedir(), folder), file);
/** Dónde los tiene, cuáles hacen falta y cómo se escribe cada uno. */
const HOOKS: Record<
  Ai,
  { file: () => string; version?: number; events: string[]; entry: (command: string) => unknown }
> = {
  claude: {
    file: under('CLAUDE_CONFIG_DIR', '.claude', 'settings.json'),
    events: [
      ...['UserPromptSubmit', 'SubagentStart', 'SubagentStop', 'PreToolUse', 'PostToolUse'],
      ...['PostToolUseFailure', 'PermissionRequest', 'Stop', 'StopFailure'],
    ],
    entry: (command) => ({ hooks: [{ type: 'command', command, async: true, timeout: 10 }] }),
  },
  codex: {
    file: under('CODEX_HOME', '.codex', 'hooks.json'),
    events: [
      ...['UserPromptSubmit', 'SubagentStart', 'SubagentStop'],
      ...['PreToolUse', 'PermissionRequest', 'Stop'],
    ],
    entry: (command) => ({ hooks: [{ type: 'command', command, timeout: 10 }] }),
  },
  cursor: {
    file: () => join(homedir(), '.cursor/hooks.json'),
    version: 1,
    events: Object.keys(CURSOR),
    entry: (command) => ({ command, timeout: 10 }),
  },
  gemini: {
    file: () => join(homedir(), '.gemini/settings.json'),
    events: [...Object.keys(GEMINI), 'Notification'],
    // Este va en milisegundos.
    entry: (command) => ({ hooks: [{ name: 'myzum', type: 'command', command, timeout: 10_000 }] }),
  },
  copilot: {
    file: under('COPILOT_HOME', '.copilot', 'hooks/myzum.json'),
    version: 1,
    events: [
      ...['UserPromptSubmit', 'SubagentStart', 'SubagentStop'],
      ...['PreToolUse', 'PostToolUseFailure', 'Stop'],
    ],
    entry: (command) => ({ type: 'command', command, timeoutSec: 10 }),
  },
};
const isAi = (v: string | undefined): v is Ai => v !== undefined && Object.hasOwn(HOOKS, v);
const isOurs = (what: unknown): boolean => JSON.stringify(what).includes('myzum/equipo.mjs');

/** Lo mismo que había, sin los nuestros y, si se dice cuál, con los suyos puestos una sola vez. */
export function withHooks(had: Settings, ai: Ai, command: string | null): Settings {
  const { events, entry, version } = HOOKS[ai];
  const hooks: Record<string, unknown> = {};
  for (const [event, list] of Object.entries(had.hooks ?? {})) {
    // Lo que no sea una lista es un ajuste suyo, como apagarlos todos: se copia tal cual.
    const theirs = Array.isArray(list) ? list.filter((one) => !isOurs(one)) : list;
    if (!Array.isArray(theirs) || theirs.length) hooks[event] = theirs;
  }
  for (const e of command ? events : []) {
    const theirs = hooks[e];
    hooks[e] = [...(Array.isArray(theirs) ? (theirs as unknown[]) : []), entry(command ?? '')];
  }
  return { ...(version && { version }), ...had, hooks };
}

/** Cambia los ajustes de esa IA. `false` si no se entienden: entonces no se tocan. */
function setHooks(ai: Ai, command: string | null): boolean {
  const file = HOOKS[ai].file();
  if (!existsSync(file)) {
    if (command) write(file, withHooks({}, ai, command));
    return true;
  }
  // Puede ser un enlace a otra carpeta: se cambia el de verdad.
  const real = realpathSync(file);
  let had: unknown;
  try {
    had = JSON.parse(readFileSync(real, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    return false;
  }
  const isMap = (v: unknown) => typeof v === 'object' && v !== null && !Array.isArray(v);
  if (!isMap(had) || !isMap((had as Settings).hooks ?? {})) return false;
  if (command || isOurs(had)) {
    write(real, withHooks(had as Settings, ai, command), statSync(real).mode & 0o777);
  }
  return true;
}

// --- Lo que se ejecuta a mano --------------------------------------------------------------------

const stop = (why: string): void => {
  console.error(why);
  process.exitCode = 1;
};
const slashes = (path: string) => path.replaceAll('\\', '/');
const order = (what: string) => `node "${slashes(COPY())}" ${what}`;
const NAMES: Record<Ai, string> = {
  ...{ claude: 'Claude Code', codex: 'Codex', cursor: 'Cursor' },
  ...{ gemini: 'Gemini CLI', copilot: 'GitHub Copilot CLI' },
};

async function connect(where = '', code = '', titles = false): Promise<void> {
  const url = URL.canParse(where) ? new URL(where) : null;
  const local = url?.hostname === 'localhost' || url?.hostname === '127.0.0.1';
  if (!url || (url.protocol !== 'https:' && !local) || !/^[\w-]{43}$/.test(code)) {
    return stop('Uso: enlazar https://tu-myzum CODIGO. El código lo da el editor de Myzum.');
  }
  if (!SELF.endsWith('.mjs')) return stop('Usa la copia que sirve tu Myzum: /assets/equipo.mjs');
  // Va entre comillas en los ajustes de la IA: con estos caracteres sería otra orden.
  if (/["$`%\r\n]/.test(COPY())) return stop(`No se puede instalar en ${HOME()}`);
  if (![HOME(), ...Object.values(HOOKS).map((h) => h.file())].every((f) => isAbsolute(f))) {
    return stop(
      'Una variable de entorno apunta a una carpeta sin su ruta completa. Corrígela antes.',
    );
  }
  const here = resolve(process.cwd());
  // Vale para todo lo que cuelga: desde aquí se contaría lo de todos los proyectos.
  if (here === resolve(homedir()) || here === dirname(here)) {
    return stop('Ejecútalo dentro de la carpeta del proyecto, no en tu carpeta personal.');
  }
  const key = randomBytes(32).toString('base64url');
  const res = await post(url.origin, '/enlazar', { code, hash: fingerprint(key) }, '', 15_000);
  if (res.status === 409) return stop('Hay demasiados equipos conectados: anula alguno en Myzum.');
  if (!res.ok) return stop('Ese código no vale o ya ha caducado. Pide otro en el editor de Myzum.');
  const { page, ai } = (await res.json()) as { page?: string; ai?: string };
  if (!page || !/^[a-z0-9-]{3,32}$/.test(page) || !isAi(ai))
    return stop('Myzum no ha contestado bien.');

  const links = read<Record<string, Link>>(LINKS(), {});
  const had = links[here];
  // Las llaves de las demás IA siguen valiendo si van al mismo sitio.
  const kept = had?.site === url.origin && had.page === page ? had : null;
  links[here] = {
    ...{ site: url.origin, page, titles },
    key: ai === 'claude' ? key : (kept?.key ?? ''),
    others: { ...kept?.others, ...(ai !== 'claude' && { [ai]: key }) },
  };
  write(LINKS(), links);
  if (SELF !== COPY()) copyFileSync(SELF, COPY());
  const command = order(`avisar ${ai}`);
  const file = HOOKS[ai].file();
  console.log(
    setHooks(ai, command)
      ? `Conectado: ${NAMES[ai]} contará en ${url.origin}/p/${page} lo que haga en ${here}`
      : `Conectado, pero no entiendo ${file} y no lo he tocado. Añade esto a mano:
${JSON.stringify(withHooks({}, ai, command), null, 2)}`,
  );
  console.log(`
Sale: qué agente es, si piensa, lee, escribe, ejecuta o busca, y cómo le va.
${titles ? 'También sale el título corto de cada encargo.\n' : ''}No sale: lo que le pides, lo que contesta, el código, las órdenes ni las rutas.
Se ha guardado en ${slashes(HOME())} y en ${slashes(file)}. Se nota en la próxima sesión.${
    ai === 'codex'
      ? '\nCodex pide aprobar los hooks nuevos: díselo a su dueño, se hace con /hooks.'
      : ''
  }

Para mandar la oficina:  ${order(`proponer ${ai} myzum-oficina.json`)}
Para dejar de contarlo:  ${order('desconectar')}`);
  // El que se descargó en el proyecto ya no hace falta.
  if (SELF === join(here, 'myzum-equipo.mjs')) rmSync(SELF, { force: true });
}

async function propose(ai: string | undefined, file = ''): Promise<void> {
  const link = linkFor(process.cwd(), read(LINKS(), {}));
  if (!isAi(ai) || !existsSync(file)) {
    return stop(`Uso: proponer ${Object.keys(HOOKS).join('|')} myzum-oficina.json`);
  }
  const key = ai === 'claude' ? link?.key : link?.others?.[ai];
  if (!link || !key) return stop(`${NAMES[ai]} no está conectada en esta carpeta.`);
  let plan: unknown;
  try {
    plan = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    return stop(`${file} no es un JSON válido.`);
  }
  const res = await post(link.site, '/oficina', { page: link.page, plan }, key, 15_000);
  if (res.status === 400) {
    const { where } = (await res.json()) as { where?: unknown };
    // Esto lo lee la IA: solo pasan nombres de campos, no un texto que alguien quiera decirle.
    const fields = (Array.isArray(where) ? where.slice(0, 20) : []).filter((w) =>
      /^plan(?:\.\w{1,20}){0,4}$/.test(String(w)),
    );
    return stop(`Myzum no lo acepta. Revisa: ${fields.join(', ')}`);
  }
  if (!res.ok) return stop(`Myzum no lo ha aceptado (${res.status}).`);
  if (basename(file) === 'myzum-oficina.json') rmSync(file, { force: true });
  console.log('Enviado. Tu dueño lo tiene ya en el editor de Myzum, y decide él si lo guarda.');
}

function disconnect(): void {
  const links = read<Record<string, Link>>(LINKS(), {});
  // También desde una subcarpeta: se borra la llave que se estaba usando.
  const link = linkFor(process.cwd(), links);
  const [dir] = Object.entries(links).find(([, one]) => one === link) ?? [];
  if (dir === undefined) return console.log('Esta carpeta no estaba conectada.');
  Reflect.deleteProperty(links, dir);
  write(LINKS(), links);
  // Sin ninguna carpeta conectada, tampoco quedan hooks.
  if (!Object.keys(links).length)
    for (const ai of Object.keys(HOOKS)) if (isAi(ai)) setHooks(ai, null);
  console.log(`Este equipo ya no cuenta nada de ${dir}. Anúlalo también en Myzum.`);
}

const isMain =
  process.argv[1] !== undefined &&
  existsSync(process.argv[1]) &&
  realpathSync(process.argv[1]) === realpathSync(SELF);
if (isMain) {
  const [what, ...rest] = process.argv.slice(2);
  const [first, second] = rest.filter((a) => !a.startsWith('--'));
  const { env } = process;
  if ((env['HTTPS_PROXY'] ?? env['https_proxy']) && !env['NODE_USE_ENV_PROXY']) {
    // Detrás de un proxy, `fetch` solo lo usa si se dice al arrancar.
    const again = {
      env: { ...env, NODE_USE_ENV_PROXY: '1', NODE_NO_WARNINGS: '1' },
      stdio: 'inherit' as const,
    };
    const { status } = spawnSync(process.execPath, process.argv.slice(1), again);
    // Un hook que acaba mal puede parar a la IA: los avisos acaban bien siempre.
    process.exitCode = what === 'avisar' || what === 'mandar' ? 0 : (status ?? 1);
  } else if (what === 'enlazar') {
    await connect(first, second, rest.includes('--titulos')).catch(() =>
      stop('No se llega a Myzum.'),
    );
  } else if (what === 'proponer')
    await propose(first, second).catch(() => stop('No se llega a Myzum.'));
  else if (what === 'desconectar') disconnect();
  // Pase lo que pase, el agente sigue y no ve nada.
  else if (what === 'avisar') await tell(isAi(first) ? first : undefined).catch(() => undefined);
  else if (what === 'mandar') await send().catch(() => undefined);
  else console.error('Órdenes: enlazar <dirección> <código> [--titulos], proponer, desconectar');
}
