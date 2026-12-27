/**
 * Poner en marcha la plataforma y mantenerla al día (ADR 0038), desde el servicio y con la sesión de
 * Wrangler que ya usa tu página. Aquí se decide qué se hace y en qué orden; lo que se ve está en
 * platform-page.ts.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isSafeHost } from '../../../apps/worker/src/security/host.ts';
import { HOST } from './edit-server.ts';
import { hostFrom, printable } from './pages.ts';
import { Note, STATE } from './release.ts';
import type { Run } from './release.ts';

export const PLATFORM = '/plataforma';
const WORKER = 'apps/worker';
const DATABASE = 'myzum-index';
/** Marcador de wrangler.jsonc: el identificador real no está en el repo. */
const NO_DATABASE = '00000000-0000-4000-8000-000000000000';
/** Lo que da GitHub para acabar de crear la App. */
const TRIP_MS = 60 * 60_000;
const REST_MS = 60 * 60_000;
export const MAX_PEOPLE = 50;
export const LOGIN = /^[a-z\d](?:-?[a-z\d]){0,38}$/i;

export interface Person {
  id: number;
  login: string;
}
/** Lo que se recuerda. Ninguna credencial: esas van directas a Cloudflare. */
interface Saved {
  host: string;
  database: string;
  app: { slug: string; owner: Person } | null;
  people: Person[];
  open: boolean;
}
type Secrets = Record<
  'GITHUB_CLIENT_ID' | 'GITHUB_CLIENT_SECRET' | 'GITHUB_WEBHOOK_SECRET',
  string
>;

export interface Status {
  step: 'no-site' | 'prepare' | 'github' | 'ready';
  /** Lo que se está haciendo ahora mismo, o ''. */
  doing: string;
  /** Por qué ha fallado lo último, o ''. */
  why: string;
  /** Quedan claves de GitHub por entregar a Cloudflare: basta con volver a intentarlo. */
  half: boolean;
  host: string;
  app: Saved['app'];
  people: readonly Person[];
  open: boolean;
}

export interface PlatformOptions {
  root: string;
  exec: Run;
  /** Pone algo a la cola de lo que usa la copia del código: de uno en uno. */
  line: (job: () => Promise<void>) => Promise<void>;
  state?: string;
  get?: typeof fetch;
  now?: () => number;
  /** Cuánto se espera entre cada comprobación de que ya responde. */
  pause?: number;
}

/** La configuración de Wrangler del repo, con lo que solo existe en tu cuenta. */
export function configFor(source: string, database: string): string {
  const swap = (text: string, from: string, to: string): string => {
    if (text.split(from).length !== 2) throw new Error('wrangler.jsonc no es como se esperaba');
    return text.replace(from, () => to);
  };
  const open = swap(source, '"workers_dev": false', '"workers_dev": true');
  return swap(open, NO_DATABASE, database);
}

/** La GitHub App, con los permisos del ADR 0007 y ni uno más. */
export function manifestFor(host: string, name: string) {
  return {
    name,
    url: `https://${host}/`,
    description: 'Enseña la actividad de tus proyectos en tu ciudad de Myzum. Solo lectura.',
    public: true,
    redirect_url: `http://${HOST}${PLATFORM}/github`,
    callback_urls: [`https://${host}/auth/callback`],
    setup_url: `https://${host}/editar`,
    setup_on_update: true,
    hook_attributes: { url: `https://${host}/webhooks/github`, active: true },
    default_permissions: {
      metadata: 'read',
      actions: 'read',
      checks: 'read',
      security_events: 'read',
      vulnerability_alerts: 'read',
    },
    default_events: [
      'workflow_run',
      'check_suite',
      'code_scanning_alert',
      'dependabot_alert',
      'repository',
    ],
  };
}

const reason = (error: unknown) =>
  printable(error instanceof Error ? error.message : 'error desconocido');
const isId = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;
const isText = (v: unknown): v is string => typeof v === 'string' && /^[\w.-]{1,200}$/.test(v);

export class Platform {
  readonly #o: Required<PlatformOptions>;
  readonly #note: Note;
  readonly #version: Note;
  readonly #built: Note;
  #doing = '';
  #why = '';
  #trip: { state: string; until: number } | null = null;
  /** Solo en memoria, y solo hasta que las tiene Cloudflare. */
  #secrets: Secrets | null = null;
  #tried = { version: '', until: 0 };

  constructor(options: PlatformOptions) {
    this.#o = { state: STATE, get: fetch, now: Date.now, pause: 3000, ...options };
    this.#note = new Note('plataforma', this.#o.state);
    this.#version = new Note('plataforma-version', this.#o.state);
    this.#built = new Note('compilado', this.#o.state);
  }

  #saved(): Saved | null {
    try {
      return JSON.parse(this.#note.read()) as Saved;
    } catch {
      return null;
    }
  }
  #save(saved: Saved): void {
    this.#note.write(JSON.stringify(saved));
  }

  /** `myzum.<tu subdominio>.workers.dev`, al lado de tu página, que no se toca. */
  #host(): string {
    const file = join(this.#o.root, 'apps/web/.site-host');
    const site = existsSync(file) ? readFileSync(file, 'utf8').trim() : '';
    const sub = /^[a-z0-9-]+\.([a-z0-9-]+\.workers\.dev)$/.exec(site)?.[1];
    const host = `myzum.${sub ?? ''}`;
    return sub && isSafeHost(host) ? host : '';
  }

  status(): Status {
    const saved = this.#saved();
    const host = saved?.host ?? this.#host();
    const step = !host ? 'no-site' : !saved ? 'prepare' : saved.app ? 'ready' : 'github';
    return {
      step: this.#secrets ? 'github' : step,
      doing: this.#doing,
      why: this.#why,
      half: this.#secrets !== null,
      host,
      app: saved?.app ?? null,
      people: saved?.people ?? [],
      open: saved?.open ?? false,
    };
  }

  /** Con algo a medias no se cambia de versión: se perdería lo que solo está en memoria. */
  busy(): boolean {
    const waiting = this.#trip !== null && this.#o.now() < this.#trip.until;
    return this.#doing !== '' || this.#secrets !== null || waiting;
  }

  /** De uno en uno. Falso si ya hay algo en marcha. */
  #job(doing: string, work: () => Promise<void>): boolean {
    if (this.#doing) return false;
    this.#doing = doing;
    this.#why = '';
    void this.#o.line(async () => {
      try {
        await work();
      } catch (error) {
        this.#why = reason(error);
      }
      this.#doing = '';
    });
    return true;
  }

  // --- 1. Cloudflare ---------------------------------------------------------------------------

  prepare(): boolean {
    const host = this.#host();
    if (!host || this.#saved()) return false;
    return this.#job(
      'Creando la base de datos y subiendo Myzum a tu cuenta de Cloudflare',
      async () => {
        const database = (await this.#findDatabase()) ?? (await this.#createDatabase());
        const saved: Saved = { host, database, app: null, people: [], open: false };
        await this.#deploy(saved);
        this.#save(saved);
      },
    );
  }

  #wrangler(args: readonly string[], input?: string): Promise<string> {
    const bin = join(WORKER, 'node_modules/wrangler/bin/wrangler.js');
    return this.#o.exec(process.execPath, [bin, ...args], 10, input);
  }

  async #findDatabase(): Promise<string | null> {
    const out = await this.#wrangler(['d1', 'list', '--json']);
    const list = JSON.parse(out.slice(Math.max(0, out.search(/^\[/m)))) as {
      name?: string;
      uuid?: string;
    }[];
    const uuid = list.find((d) => d.name === DATABASE)?.uuid;
    return uuid && /^[0-9a-f-]{36}$/.test(uuid) ? uuid : null;
  }
  async #createDatabase(): Promise<string> {
    await this.#wrangler(['d1', 'create', DATABASE, '--location', 'weur']);
    const made = await this.#findDatabase();
    if (!made) throw new Error('Cloudflare no enseña la base de datos recién creada');
    return made;
  }

  /** Migraciones y código. Las migraciones solo añaden: la versión de antes sigue funcionando. */
  async #deploy(saved: Saved): Promise<void> {
    const { root } = this.#o;
    // Las páginas del sitio personal se escriben en la misma carpeta: aquí no pintan nada.
    rmSync(join(root, 'apps/web/dist/pages'), { recursive: true, force: true });
    const file = join(root, WORKER, 'wrangler.platform.jsonc');
    const source = readFileSync(join(root, WORKER, 'wrangler.jsonc'), 'utf8');
    writeFileSync(file, configFor(source, saved.database), { mode: 0o600 });
    try {
      const config = ['--config', file];
      await this.#wrangler(['d1', 'migrations', 'apply', DATABASE, '--remote', ...config]);
      const owner = saved.app?.owner.id;
      const vars = {
        ALLOWED_HOSTS: saved.host,
        HSTS_HOST: saved.host,
        GITHUB_APP_SLUG: saved.app?.slug ?? '',
        ADMIN_GITHUB_IDS: owner ?? '',
        OPERATOR_LOGIN: saved.app?.owner.login ?? '',
        INVITED_GITHUB_IDS: owner ? [owner, ...saved.people.map((p) => p.id)].join(',') : '',
        OPEN_SIGNUP: saved.open ? 'si' : '',
      };
      const flags = Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`]);
      const real = hostFrom(await this.#wrangler(['deploy', ...config, ...flags]));
      if (real && real !== saved.host) {
        throw new Error(`Se ha subido a ${real}, que es otra cuenta de Cloudflare`);
      }
    } finally {
      rmSync(file, { force: true });
    }
    await this.#answers(saved.host);
    this.#version.write(this.#built.read());
  }

  /** Cloudflare tarda unos segundos en repartir la versión nueva. */
  async #answers(host: string): Promise<void> {
    for (let i = 0; i < 20; i++) {
      const res = await this.#o
        .get(`https://${host}/health`, { redirect: 'error', signal: AbortSignal.timeout(10_000) })
        .catch(() => null);
      if (res?.ok) return;
      await new Promise((next) => setTimeout(next, this.#o.pause));
    }
    throw new Error(`Está subido, pero ${host} aún no responde`);
  }

  // --- 2. GitHub -------------------------------------------------------------------------------

  /** La vuelta de GitHub solo vale si lleva lo que se mandó desde aquí. */
  trip(): string {
    const now = this.#o.now();
    if (!this.#trip || now >= this.#trip.until) {
      this.#trip = { state: randomBytes(32).toString('hex'), until: now + TRIP_MS };
    }
    return this.#trip.state;
  }

  finish(code: string | undefined, state: string | undefined): boolean {
    const trip = this.#trip;
    const [a, b] = [Buffer.from(state ?? ''), Buffer.from(trip?.state ?? '')];
    const ours = trip !== null && a.length === b.length && timingSafeEqual(a, b);
    if (!ours || this.#o.now() >= trip.until || !/^[\w-]{8,200}$/.test(code ?? '')) return false;
    const saved = this.#saved();
    if (!saved || saved.app || this.#secrets) return false;
    const started = this.#job('Conectando la App de GitHub', async () => {
      const { app, secrets } = await this.#convert(code ?? '');
      this.#secrets = secrets;
      this.#save({ ...saved, app });
      await this.#connect();
    });
    if (started) this.#trip = null;
    return started;
  }

  /** Cambia el código por los datos de la App. La clave privada que viene con ellos no se usa. */
  async #convert(code: string): Promise<{ app: NonNullable<Saved['app']>; secrets: Secrets }> {
    const res = await this.#o.get(`https://api.github.com/app-manifests/${code}/conversions`, {
      method: 'POST',
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'myzum' },
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`GitHub responde ${res.status} al pedirle los datos de la App`);
    const d = (await res.json()) as {
      slug?: unknown;
      client_id?: unknown;
      client_secret?: unknown;
      webhook_secret?: unknown;
      owner?: { id?: unknown; login?: unknown } | null;
    };
    const { slug, client_id: id, client_secret: secret, webhook_secret: hook, owner } = d;
    const [ownerId, login] = [owner?.id, owner?.login];
    if (![slug, id, secret, hook, login].every(isText) || !isId(ownerId)) {
      throw new Error('GitHub no ha dado los datos de la App que se esperaban');
    }
    return {
      app: { slug: slug as string, owner: { id: ownerId, login: login as string } },
      secrets: {
        GITHUB_CLIENT_ID: id as string,
        GITHUB_CLIENT_SECRET: secret as string,
        GITHUB_WEBHOOK_SECRET: hook as string,
      },
    };
  }

  /** Las claves entran por la entrada de Wrangler: ni en disco, ni en la lista de procesos. */
  async #connect(): Promise<void> {
    const saved = this.#saved();
    if (!saved || !this.#secrets) return;
    // Primero quién puede entrar; hasta que lleguen las claves, no entra nadie.
    await this.#deploy(saved);
    const input = JSON.stringify(this.#secrets);
    await this.#wrangler(['secret', 'bulk', '--name', 'myzum'], input).catch(() => {
      // Sin lo que haya dicho Wrangler: podría repetir lo que se le ha dado.
      throw new Error('Cloudflare no ha guardado las claves de GitHub');
    });
    this.#secrets = null;
  }

  /** Lo que se ha escrito no vale: se dice, y no se toca nada. */
  refuse(why: string): void {
    if (!this.#doing) this.#why = printable(why);
  }

  // --- 3. En marcha ----------------------------------------------------------------------------

  retry(): boolean {
    const saved = this.#saved();
    if (this.#secrets) return this.#job('Conectando la App de GitHub', () => this.#connect());
    if (!saved) return this.prepare();
    return this.#job('Volviendo a subir Myzum', () => this.#deploy(saved));
  }

  /** Quién puede entrar, por su nombre en GitHub. Se guarda su número: el nombre puede cambiar. */
  letIn(logins: readonly string[], open: boolean): boolean {
    const saved = this.#saved();
    if (!saved?.app || this.#secrets) return false;
    return this.#job('Cambiando quién puede entrar', async () => {
      const people: Person[] = [];
      for (const login of new Set(logins.map((l) => l.toLowerCase()))) {
        const known = saved.people.find((p) => p.login.toLowerCase() === login);
        const person = known ?? (await this.#person(login));
        if (person.id !== saved.app?.owner.id) people.push(person);
      }
      const next = { ...saved, people, open };
      await this.#deploy(next);
      this.#save(next);
    });
  }
  async #person(login: string): Promise<Person> {
    const res = await this.#o.get(`https://api.github.com/users/${login}`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'myzum' },
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 404) throw new Error(`En GitHub no hay nadie que se llame ${login}`);
    if (!res.ok) throw new Error(`GitHub responde ${res.status} al buscar a ${login}`);
    const found = (await res.json()) as { id?: unknown; login?: unknown };
    if (!isId(found.id) || !isText(found.login))
      throw new Error(`GitHub no dice quién es ${login}`);
    return { id: found.id, login: found.login };
  }

  /**
   * Pone en la plataforma la versión que ya está compilada en esta copia. Se llama desde la cola, ya
   * con el código nuevo en marcha. Si falla, sigue la versión de antes y se reintenta al rato.
   */
  async keepUp(): Promise<'nothing' | 'updated' | 'failed'> {
    const [saved, version] = [this.#saved(), this.#built.read()];
    if (!saved || this.busy() || !version || version === this.#version.read()) return 'nothing';
    const now = this.#o.now();
    if (this.#tried.version === version && now < this.#tried.until) return 'nothing';
    this.#tried = { version, until: now + REST_MS };
    try {
      await this.#deploy(saved);
      this.#why = '';
      return 'updated';
    } catch (error) {
      this.#why = reason(error);
      return 'failed';
    }
  }
}
