/**
 * Cuenta a Myzum qué hace tu equipo de agentes de IA (ADR 0045). Lo llaman los hooks de Claude Code:
 *
 *   node .claude/hooks/equipo.ts conectar https://tu-myzum/p/tu-ciudad   crea la llave de esta carpeta
 *   node .claude/hooks/equipo.ts avisar                        lo que ejecutan los hooks
 *   node .claude/hooks/equipo.ts desconectar                   la borra de este equipo
 *
 * Claude Code da a cada hook lo que hace el agente entero: órdenes, código, rutas. **Aquí se queda.** Solo
 * sale el puesto, qué clase de cosa hace y cómo le va. Sin dependencias, y sin esperar ni molestar: si
 * algo falla, no se dice nada y el agente sigue.
 */
import { createHash, createHmac, randomBytes } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';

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
interface Link {
  site: string;
  /** La dirección de su ciudad allí: `ciudad-ada`. */
  page: string;
  key: string;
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

/** De lo que da Claude Code a lo que se cuenta, o nada. Pura: aquí se decide todo lo que sale. */
export function beatFrom(
  input: Record<string, unknown>,
  memory: Memory,
  link: Link,
  now: number,
): Beat | null {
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
      doing = TOOLS[tool] ?? 'thinking';
      if (failures >= TROUBLE) state = 'trouble';
      if (link.titles && doing === 'delegating') {
        const args = input['tool_input'] as Record<string, unknown> | undefined;
        const title = text(args?.['description']).replace(/\s+/g, ' ').trim().slice(0, 60);
        if (title) memory.titles[postOf(text(args?.['subagent_type']))] = title;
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

const HOME = () => join(process.env['XDG_CONFIG_HOME'] ?? join(homedir(), '.config'), 'myzum');
const LINKS = () => join(HOME(), 'equipo.json');

function read<T>(file: string, otherwise: T): T {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch {
    return otherwise;
  }
}
/** De golpe y solo para quien lo usa: varios hooks a la vez no lo dejan a medias. */
function write(file: string, value: unknown): void {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const draft = `${file}.${randomBytes(6).toString('hex')}`;
  writeFileSync(draft, JSON.stringify(value), { mode: 0o600, flag: 'wx' });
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

async function tell(): Promise<void> {
  let raw = '';
  for await (const chunk of process.stdin) raw += String(chunk);
  const input = JSON.parse(raw) as Record<string, unknown>;
  const link = linkFor(text(input['cwd']) || process.cwd(), read(LINKS(), {}));
  if (!link) return;
  const now = Date.now();
  // Un archivo por sesión: dos a la vez no se pisan.
  const session = fingerprint(`${link.key}:${text(input['session_id'])}`).slice(0, 24);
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
  await fetch(`${link.site}/api/equipo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${link.key}` },
    body: JSON.stringify(beat),
    redirect: 'error',
    signal: AbortSignal.timeout(3000),
  });
}

function connect(where: string | undefined, titles: boolean): void {
  const url = URL.canParse(where ?? '') ? new URL(where ?? '') : null;
  const local = url?.hostname === 'localhost' || url?.hostname === '127.0.0.1';
  const [, page] = /^\/p\/([a-z0-9-]{3,32})\/?$/.exec(url?.pathname ?? '') ?? [];
  if (!url || !page || (url.protocol !== 'https:' && !local)) {
    console.error('Falta la dirección de tu ciudad: conectar https://tu-myzum/p/tu-ciudad');
    process.exitCode = 1;
    return;
  }
  const links = read<Record<string, Link>>(LINKS(), {});
  const key = randomBytes(32).toString('base64url');
  links[resolve(process.cwd())] = { site: url.origin, page, key, titles };
  write(LINKS(), links);
  console.log(`Llave creada para ${resolve(process.cwd())}. No sale de este equipo.

Pega esta huella en Myzum: Editar → tu edificio → Oficina → Agentes de IA en directo.

  ${fingerprint(key)}
`);
}

function disconnect(): void {
  const links = read<Record<string, Link>>(LINKS(), {});
  // También desde una subcarpeta: se borra la llave que se estaba usando.
  const link = linkFor(process.cwd(), links);
  const [dir] = Object.entries(links).find(([, one]) => one === link) ?? [];
  if (dir === undefined) return console.log('Esta carpeta no estaba conectada.');
  Reflect.deleteProperty(links, dir);
  write(LINKS(), links);
  console.log(`Este equipo ya no cuenta nada de ${dir}. Anula también su huella en Myzum.`);
}

if (import.meta.main) {
  const [order, ...rest] = process.argv.slice(2);
  if (order === 'conectar')
    connect(
      rest.find((a) => !a.startsWith('--')),
      rest.includes('--titulos'),
    );
  else if (order === 'desconectar') disconnect();
  // Pase lo que pase, el agente sigue y no ve nada.
  else if (order === 'avisar') await tell().catch(() => undefined);
  else console.error('Órdenes: conectar <dirección> [--titulos], avisar, desconectar');
}
