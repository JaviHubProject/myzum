import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { pageIdBySlug } from '../src/db/index.ts';
import { KEEP_MS, MAX_FOLLOWERS } from '../src/page/history.ts';
import { DAILY } from '../src/page/page-do.ts';
import { pageStub } from '../src/page/page-stub.ts';
import { ours, person } from './browser.ts';
import type { Browser } from './browser.ts';
import {
  ALL,
  codeAlert,
  deliver,
  following,
  REPO,
  repository,
  sign,
  WEBHOOK_SECRET,
  workflowJob,
  workflowRun,
} from './github.ts';

let ada: Browser;
let bea: Browser;
const revisions = new Map<Browser, number>();
const save = async (b: Browser, config: unknown) => {
  const res = await b.go('/api/my/page', {
    method: 'PUT',
    headers: { ...(await ours(b)), 'If-Match': `"${revisions.get(b) ?? 0}"` },
    body: JSON.stringify(config),
  });
  expect(res.status).toBe(200);
  revisions.set(b, ((await res.json()) as { revision: number }).revision);
};
const stubOf = async (slug: string) => {
  const id = await pageIdBySlug(env.DB, slug);
  if (!id) throw new Error(`falta ${slug}`);
  return pageStub(env, id);
};
/** Lo guardado de verdad en el Durable Object, sin pasar por ninguna proyección. */
const stored = async (slug: string): Promise<string> =>
  runInDurableObject(await stubOf(slug), (_, state) =>
    state.storage.sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'history'").toArray().length
      ? JSON.stringify(state.storage.sql.exec('SELECT * FROM history').toArray())
      : '',
  );
const repos = async (b: Browser) =>
  ((await (await b.go('/api/my/repos')).json()) as { repos: { name: string }[] }).repos;
const rows = async () =>
  (await env.DB.prepare('SELECT count(*) AS n FROM github_repos').first<{ n: number }>())?.n;

beforeAll(async () => {
  ada = await person(41, 'ada');
  bea = await person(42, 'bea');
});
beforeEach(async () => {
  await env.DB.prepare('DELETE FROM github_repos').run();
  await save(ada, following('ciudad-ada', { display: ALL }));
  await save(bea, following('ciudad-bea', { display: ALL }));
  for (const slug of ['ciudad-ada', 'ciudad-bea']) {
    await runInDurableObject(await stubOf(slug), (_, state) => {
      state.storage.sql.exec('DROP TABLE IF EXISTS history');
      state.storage.kv.delete('events-today');
      state.storage.kv.delete('strangers-today');
      void state.storage.deleteAlarm();
    });
  }
});

const installation = (action: string, extra: object = {}, owner = 41) => ({
  action,
  installation: { id: 55, account: { id: owner, type: 'User', login: 'CANARY' } },
  ...extra,
});

describe('la firma', () => {
  it('sin secreto configurado, la ruta no existe', async () => {
    const res = await deliver('ping', {}, { vars: { GITHUB_WEBHOOK_SECRET: undefined } });
    expect(res.status).toBe(404);
  });

  it('sin firma, con la de otro secreto o con el cuerpo cambiado: 401 y no entra nada', async () => {
    const body = JSON.stringify(workflowRun());
    const good = await sign(body);
    for (const bad of [
      '',
      'sha256=',
      `sha256=${'0'.repeat(64)}`,
      good.toUpperCase(),
      good.replace('sha256', 'sha1'),
      await sign(body, `${WEBHOOK_SECRET}x`),
      await sign(`${body} `),
    ]) {
      const res = await deliver('workflow_run', body, { headers: { 'X-Hub-Signature-256': bad } });
      expect(res.status, bad).toBe(401);
    }
    expect(await stored('ciudad-ada')).toBe('');
  });

  it('un cuerpo enorme se corta antes de comprobar nada', async () => {
    expect((await deliver('workflow_run', 'x'.repeat(512 * 1024 + 1))).status).toBe(413);
    // Y el tope de siempre sigue en las demás rutas.
    const res = await ada.go('/api/my/page', { method: 'PUT', body: 'x'.repeat(300 * 1024) });
    expect(res.status).toBe(413);
  });
});

describe('a qué página va', () => {
  it('a la de la persona dueña del repo, aunque otra ponga ese repo en su config (T1)', async () => {
    expect((await deliver('workflow_run', workflowRun())).status).toBe(202);
    expect(await stored('ciudad-ada')).toContain('rama-secreta');
    expect(await stored('ciudad-bea')).toBe('');
  });

  it('de una organización, de alguien sin cuenta o sin invitación no se guarda nada', async () => {
    const before = await rows();
    for (const body of [
      { repository: repository(41, { owner: { id: 41, type: 'Organization' } }) },
      { repository: repository(43) },
    ]) {
      expect((await deliver('workflow_run', workflowRun({}, body))).status).toBe(202);
    }
    // Invitada, pero sin cuenta todavía.
    await deliver('workflow_run', workflowRun({}, { repository: repository(44) }), {
      vars: { INVITED_GITHUB_IDS: '41,42,44' },
    });
    // Y si se retira la invitación, dejan de entrar.
    await deliver('workflow_run', workflowRun({}, { repository: repository(41, { id: 9 }) }), {
      vars: { INVITED_GITHUB_IDS: '42' },
    });
    expect(await rows()).toBe(before);
  });

  it('un proyecto oculto o de un repo que nadie sigue no guarda nada', async () => {
    await save(ada, following('ciudad-ada', { project: { visibility: 'hidden' } }));
    await deliver('workflow_run', workflowRun());
    expect(await stored('ciudad-ada')).toBe('');
    await save(ada, following('ciudad-ada'));
    await deliver('workflow_run', workflowRun({}, { repository: repository(41, { id: 5 }) }));
    expect(await stored('ciudad-ada')).toBe('');
  });
});

describe('lo que se guarda', () => {
  it('nunca lleva nada fuera de la lista blanca (canarios, T4)', async () => {
    await deliver('workflow_run', workflowRun());
    await deliver('code_scanning_alert', codeAlert());
    const all = await stored('ciudad-ada');
    for (const shown of ['rama-secreta', 'autora-real', 'fix: mensaje privado', 'high']) {
      expect(all, shown).toContain(shown);
    }
    expect(all).not.toMatch(/CANARY|@/);
  });

  it('sin activar nada, ni ramas ni mensajes ni autores ni alertas llegan a escribirse', async () => {
    await save(ada, following('ciudad-ada'));
    await deliver('workflow_run', workflowRun());
    await deliver('code_scanning_alert', codeAlert());
    const all = await stored('ciudad-ada');
    expect(all).toContain('ci.run');
    expect(all).not.toMatch(/rama-secreta|aaaa|mensaje|autora|"CI"|security|high/);
  });

  it('al dejar de enseñar algo, se borra también de lo guardado', async () => {
    await deliver('workflow_run', workflowRun());
    await deliver('code_scanning_alert', codeAlert());
    await save(ada, following('ciudad-ada', { display: { branches: true } }));
    const all = await stored('ciudad-ada');
    expect(all).toContain('rama-secreta');
    expect(all).not.toMatch(/mensaje|autora|security/);
    // Y al desconectar el repo, todo.
    await save(ada, following('ciudad-ada', { project: { sources: [] } }));
    expect(await stored('ciudad-ada')).toBe('[]');
  });

  it('un repo que GitHub dice que es privado necesita permiso, diga lo que diga la config (T16)', async () => {
    const body = { repository: repository(41, { private: true }) };
    await deliver('workflow_run', workflowRun({}, body));
    expect(await stored('ciudad-ada')).toBe('');
    await save(ada, following('ciudad-ada', { source: { privateOptIn: true } }));
    await deliver('workflow_run', workflowRun({}, body));
    expect(await stored('ciudad-ada')).toContain('ci.run');
  });

  it('de lo que lanza un desconocido solo se sabe si ha ido bien o mal', async () => {
    for (const run of [
      { head_repository: { id: 1 } },
      { event: 'issue_comment' },
      { event: null },
    ]) {
      await deliver('workflow_run', workflowRun(run));
    }
    const all = await stored('ciudad-ada');
    expect(all.match(/success\\"/g)).toHaveLength(6);
    expect(all).not.toMatch(/rama|mensaje|autora|aaaa|"CI/);
  });

  it('de cada trabajo de un build se guarda el nombre y cómo ha ido, y nada más (ADR 0049)', async () => {
    await deliver(
      'workflow_run',
      workflowRun({ id: 501, conclusion: null }, { action: 'requested' }),
    );
    await deliver(
      'workflow_job',
      workflowJob(501, { conclusion: null }, { action: 'in_progress' }),
    );
    await deliver('workflow_job', workflowJob(501, { name: 'tests', conclusion: 'failure' }));
    // En cola aún no pasa nada.
    await deliver('workflow_job', workflowJob(501, { name: 'en-cola' }, { action: 'queued' }));
    const all = await stored('ciudad-ada');
    for (const shown of ['gitleaks', 'in_progress', 'tests', 'failure']) {
      expect(all, shown).toContain(shown);
    }
    expect(all).not.toMatch(/CANARY|@|cccc|en-cola/);
  });

  it('de un build que no se conoce o que es de un desconocido no se guarda ni un trabajo (ADR 0049)', async () => {
    await deliver('workflow_job', workflowJob(601));
    expect(await stored('ciudad-ada')).toBe('');
    await deliver('workflow_run', workflowRun({ id: 602, head_repository: { id: 1 } }));
    await deliver('workflow_job', workflowJob(602, { name: 'insulto' }));
    // Ni el de otro cuyo número empieza igual.
    await deliver('workflow_run', workflowRun({ id: 6033 }));
    await deliver('workflow_job', workflowJob(603, { name: 'insulto' }));
    expect(await stored('ciudad-ada')).not.toMatch(/ci\.job|insulto/);
  });

  it('los trabajos piden los dos permisos: sin uno, el que falta se sabría por descarte (ADR 0049)', async () => {
    const jobs = async () => {
      await deliver('workflow_run', workflowRun({ id: 701 }));
      await deliver('workflow_job', workflowJob(701));
      await deliver('workflow_job', workflowJob(701, { name: 'tests' }));
      return stored('ciudad-ada');
    };
    const start = async (display: object) => {
      await save(ada, following('ciudad-ada', { project: { sources: [] } }));
      await save(ada, following('ciudad-ada', { display: { ...ALL, ...display } }));
    };
    for (const off of [{ branches: false }, { securityDetails: false }]) {
      await runInDurableObject(await stubOf('ciudad-ada'), (_, state) => {
        state.storage.kv.delete('jobs-today');
      });
      await start(off);
      expect(await jobs(), JSON.stringify(off)).toContain('ci.run');
      expect(await stored('ciudad-ada')).not.toMatch(/ci\.job|gitleaks|tests/);
      // Ni gastan el cupo de los que sí se cuentan.
      await runInDurableObject(await stubOf('ciudad-ada'), (_, state) => {
        expect(state.storage.kv.get('jobs-today')).toBeUndefined();
      });
      await start({});
      expect(await jobs()).toMatch(/gitleaks[^]*tests|tests[^]*gitleaks/);
      // Al apagar uno de los dos, se borran.
      await save(ada, following('ciudad-ada', { display: { ...ALL, ...off } }));
      expect(await stored('ciudad-ada')).not.toMatch(/ci\.job|gitleaks|tests/);
    }
  });

  it('un build con muchísimos trabajos no gasta el cupo de los demás avisos', async () => {
    const day = Math.floor(Date.now() / 86_400_000);
    await deliver('workflow_run', workflowRun({ id: 801 }));
    await runInDurableObject(await stubOf('ciudad-ada'), (_, state) => {
      state.storage.kv.put('jobs-today', { day, count: DAILY.jobs });
    });
    await deliver('workflow_job', workflowJob(801));
    expect(await stored('ciudad-ada')).not.toContain('ci.job');
    await deliver('workflow_run', workflowRun({ id: 802 }));
    expect(await stored('ciudad-ada')).toContain('run-802-');
  });

  it('un repo que pasa a privado deja de enseñar también lo de antes (T16)', async () => {
    await deliver('workflow_run', workflowRun());
    expect(await stored('ciudad-ada')).toContain('rama-secreta');
    const now = { repository: repository(41, { private: true }) };
    await deliver('repository', { ...workflowRun({}, now), action: 'privatized' });
    expect(await stored('ciudad-ada')).toBe('[]');
  });

  it('se entera también si ya no está invitada, por si vuelve; y aunque falle el índice (T16)', async () => {
    const hidden = { repository: repository(41, { private: true }) };
    const privatized = { ...workflowRun({}, hidden), action: 'privatized' };
    await deliver('workflow_run', workflowRun());
    await deliver('repository', privatized, { vars: { INVITED_GITHUB_IDS: '42' } });
    expect(await stored('ciudad-ada')).toBe('[]');

    // El índice deja de admitir escrituras: por ejemplo, por la cuota del día.
    const full = {
      prepare: (sql: string) => {
        if (/^\s*(INSERT|DELETE|UPDATE)/.test(sql)) throw new Error('cuota agotada');
        // eslint-disable-next-line no-restricted-syntax -- pasa la consulta tal cual
        return env.DB.prepare(sql);
      },
    };
    for (const [event, body] of [
      ['repository', privatized],
      ['repository', { ...workflowRun(), action: 'deleted' }],
      ['installation', installation('deleted')],
    ] as const) {
      await deliver('workflow_run', workflowRun());
      expect(await stored('ciudad-ada'), event).toContain('ci.run');
      await deliver(event, body, { vars: { DB: full } });
      expect(await stored('ciudad-ada'), event).toBe('[]');
    }
  });

  it('un desconocido que no para no deja mudo el directo de nadie', async () => {
    const day = Math.floor(Date.now() / 86_400_000);
    await runInDurableObject(await stubOf('ciudad-ada'), (_, state) => {
      state.storage.kv.put('strangers-today', { day, count: DAILY.strangers });
    });
    await deliver('workflow_run', workflowRun({ event: 'issue_comment' }));
    await deliver('workflow_run', workflowRun({ head_repository: { id: 1 } }));
    const suite = { id: 7, app: { slug: 'vercel' }, conclusion: 'failure', head_branch: null };
    const updated_at = new Date().toISOString();
    await deliver('check_suite', { ...workflowRun(), check_suite: { ...suite, updated_at } });
    expect(await stored('ciudad-ada')).toBe('');
    await deliver('workflow_run', workflowRun());
    expect(await stored('ciudad-ada')).toContain('ci.run');
  });

  it('de fuera de GitHub solo cuentan los builds conocidos, no un análisis de seguridad', async () => {
    const suite = (slug: string) => ({
      ...workflowRun(),
      check_suite: {
        id: 7,
        app: { slug },
        conclusion: 'failure',
        updated_at: new Date().toISOString(),
      },
    });
    for (const slug of ['github-actions', 'github-advanced-security', 'CANARY']) {
      await deliver('check_suite', suite(slug));
    }
    expect(await stored('ciudad-ada')).toBe('');
    await deliver('check_suite', suite('vercel'));
    expect(await stored('ciudad-ada')).toContain('ci.check');
  });

  it('un repo que siguen muchos proyectos, o que no para, no gasta la cuota de todos', async () => {
    const one = following('ciudad-ada').projects[0]!;
    const projects = Array.from({ length: 12 }, (_, i) => ({ ...one, id: `p-${i}` }));
    await save(ada, { ...following('ciudad-ada'), projects });
    await deliver('workflow_run', workflowRun());
    expect((await stored('ciudad-ada')).match(/project_id/g)).toHaveLength(MAX_FOLLOWERS);
    await runInDurableObject(await stubOf('ciudad-ada'), (_, state) => {
      const day = Math.floor(Date.now() / 86_400_000);
      state.storage.kv.put('events-today', { day, count: DAILY.events });
    });
    const full = await stored('ciudad-ada');
    await deliver('workflow_run', workflowRun());
    expect(await stored('ciudad-ada')).toBe(full);
    await runInDurableObject(await stubOf('ciudad-ada'), (_, state) => {
      state.storage.kv.put('events-today', { day: 1, count: DAILY.events });
    });
    await deliver('workflow_run', workflowRun());
    expect(await stored('ciudad-ada')).not.toBe(full);
  });

  it('lo de hace un mes se borra solo, aunque no pase nada más', async () => {
    await deliver('workflow_run', workflowRun());
    const stub = await stubOf('ciudad-ada');
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await stored('ciudad-ada')).toContain('ci.run');
    vi.useFakeTimers({ now: Date.now() + KEEP_MS + 1, toFake: ['Date'] });
    await runDurableObjectAlarm(stub);
    vi.useRealTimers();
    expect(await stored('ciudad-ada')).toBe('[]');
    expect(await runDurableObjectAlarm(stub)).toBe(false);
  });

  it('el mismo aviso dos veces cuenta una', async () => {
    const twice = workflowRun();
    await deliver('workflow_run', twice);
    const once = await stored('ciudad-ada');
    await deliver('workflow_run', twice);
    expect(await stored('ciudad-ada')).toBe(once);
  });

  it('lo que no tiene la forma esperada se ignora sin escribirlo en el registro', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    for (const bad of [
      '{roto',
      'null',
      workflowRun({ id: { CANARY: 1 } }),
      workflowRun({ updated_at: 'CANARY-ayer' }),
      workflowRun({ head_sha: 'CANARY-sha' }),
      { ...workflowRun(), installation: null },
    ]) {
      expect((await deliver('workflow_run', bad)).status).toBe(202);
    }
    expect(await stored('ciudad-ada')).toBe('');
    expect(log).toHaveBeenCalledTimes(6);
    expect(JSON.stringify(log.mock.calls)).not.toContain('CANARY');
    log.mockRestore();
  });

  it('los avisos que no interesan se reciben y ya está', async () => {
    for (const event of ['ping', 'push', 'constructor', '']) {
      expect((await deliver(event, workflowRun())).status, event).toBe(202);
    }
    expect(await stored('ciudad-ada')).toBe('');
  });
});

describe('los repos que se pueden conectar', () => {
  const list = [
    { id: 11, name: 'zeta', private: true },
    { id: 12, name: 'Alfa', private: false },
  ];

  it('aparecen al instalar la App, solo para su dueña, y se van al quitarla', async () => {
    await deliver('workflow_run', workflowRun());
    await deliver('installation', installation('created', { repositories: list }));
    expect(await repos(ada)).toMatchObject([
      { name: 'Alfa' },
      { name: 'tienda' },
      { name: 'zeta' },
    ]);
    expect((await repos(bea)).map((r) => r.name)).not.toContain('zeta');
    // Otra persona no puede hacer que desaparezcan.
    const removed = { repositories_removed: list };
    await deliver('installation_repositories', installation('removed', removed, 42));
    expect(await repos(ada)).toHaveLength(3);
    await deliver('installation_repositories', installation('removed', removed));
    expect(await repos(ada)).toMatchObject([{ name: 'tienda' }]);
    expect(await stored('ciudad-ada')).toContain('ci.run');
    // Quitar la App borra también lo guardado, incluso si ya no se está en la lista de invitados.
    await deliver('installation', installation('deleted'), { vars: { INVITED_GITHUB_IDS: '' } });
    expect(await rows()).toBe(0);
    expect(await stored('ciudad-ada')).toBe('[]');
  });

  it('un repo que cambia de manos se olvida en casa de quien lo tenía', async () => {
    await deliver('workflow_run', workflowRun());
    await deliver('repository', {
      ...workflowRun({}, { repository: repository(9, { owner: { id: 9, type: 'Organization' } }) }),
      action: 'transferred',
      changes: { owner: { from: { user: { id: 41 } } } },
    });
    expect(await rows()).toBe(0);
    expect(await stored('ciudad-ada')).toBe('[]');
  });

  it('un cambio de nombre o de visibilidad se nota con el siguiente aviso', async () => {
    const renamed = repository(41, { name: 'tienda-nueva', private: true });
    await deliver('repository', { ...workflowRun({}, { repository: renamed }), action: 'renamed' });
    expect(await repos(ada)).toEqual([{ id: REPO, name: 'tienda-nueva', private: true }]);
    await deliver('repository', { ...workflowRun(), action: 'deleted' });
    expect(await repos(ada)).toEqual([]);
  });

  it('sin sesión no se ven, y al borrar la cuenta se borran', async () => {
    const { Browser: Other } = await import('./browser.ts');
    expect((await new Other().go('/api/my/repos')).status).toBe(401);
    await deliver('installation', installation('created', { repositories: list }, 42));
    expect(await repos(bea)).toHaveLength(2);
    await bea.go('/api/my/account', { method: 'DELETE', headers: await ours(bea) });
    const left = await env.DB.prepare(
      'SELECT count(*) AS n FROM github_repos WHERE github_user_id = 42',
    ).first('n');
    expect(left).toBe(0);
  });
});
