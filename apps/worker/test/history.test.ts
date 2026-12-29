import { runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { HOUR_MS, pageConfig, snapshotFor } from '@myzum/shared';
import { RECENT_EVENTS } from '@myzum/shared';
import type { PageConfig, RepoSignal } from '@myzum/shared';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createAccount, createPage } from '../src/db/index.ts';
import { History, KEEP_MS, MAX_EVENTS, MAX_JOBS, STUCK_MS } from '../src/page/history.ts';
import { pageStub } from '../src/page/page-stub.ts';
import { ALL, following, REPO } from './github.ts';

const NOW = Date.UTC(2026, 11, 27, 15, 30);
const repo = { id: REPO, name: 'tienda', private: false };
const config = (options = {}): PageConfig => pageConfig.parse(following('ciudad-ada', options));
let n = 0;
const signal = (over: Partial<RepoSignal> = {}): RepoSignal => ({
  key: `run-${1000 + n++}-1-x`,
  kind: 'ci.run',
  status: 'success',
  occurredAt: NOW,
  ...over,
});
/** Un historial vacío dentro de un Durable Object de verdad. */
async function within<T>(use: (history: History) => T): Promise<T> {
  const account = await createAccount(
    env.DB,
    { githubUserId: 8000 + n++, githubLogin: 'ada' },
    NOW,
  );
  const id = await createPage(env.DB, account, `historial-${n++}`, NOW);
  return runInDurableObject(pageStub(env, id), (_, state) => use(new History(state.storage.sql)));
}

describe('el historial', () => {
  it('recuerda un número fijo de eventos y ninguno de hace más de un mes', () =>
    within((h) => {
      for (let i = 0; i < MAX_EVENTS + 20; i++) {
        h.add(config(), repo, signal({ occurredAt: NOW - i * 1000 }), NOW, NOW);
      }
      expect(h.add(config(), repo, signal({ occurredAt: NOW - KEEP_MS - 1 }), NOW, NOW)).toEqual(
        [],
      );
      expect(h.snapshot(config(), 'full', NOW).events).toMatchObject([{ at: NOW }]);
      expect(h.snapshot(config(), 'full', NOW + KEEP_MS + 1).events).toEqual([]);
    }));

  it('uno que llega tarde no se cuenta como nuevo ni tapa al último', () =>
    within((h) => {
      expect(h.add(config(), repo, signal(), NOW, NOW)).toHaveLength(1);
      const late = signal({ status: 'in_progress', occurredAt: NOW - 1 });
      expect(h.add(config(), repo, late, NOW, NOW)).toEqual([]);
      expect(h.snapshot(config(), 'full', NOW).events).toMatchObject([{ status: 'success' }]);
    }));

  it('un build que nunca acaba deja de salir y se ve el anterior', () =>
    within((h) => {
      h.add(config(), repo, signal({ occurredAt: NOW - 5000 }), NOW, NOW);
      h.add(config(), repo, signal({ status: 'in_progress' }), NOW, NOW);
      const status = (at: number) => h.snapshot(config(), 'full', at).events.map((e) => e.status);
      expect(status(NOW + STUCK_MS)).toEqual(['in_progress']);
      expect(status(NOW + STUCK_MS + 1)).toEqual(['success']);
    }));

  it('en modo seguro, cuándo deja de verse no dice la hora exacta (T10)', () =>
    within((h) => {
      h.add(config(), repo, signal({ status: 'in_progress' }), NOW, NOW);
      const count = (at: number) => h.snapshot(config(), 'safe', at).events.length;
      const rounded = NOW - (NOW % HOUR_MS);
      expect([count(rounded + STUCK_MS), count(rounded + STUCK_MS + 1)]).toEqual([1, 0]);
    }));

  it('lo que ve el modo seguro no desaparece porque lleguen otros (T10)', () =>
    within((h) => {
      const old = signal({ kind: 'ci.check', occurredAt: NOW - HOUR_MS });
      h.add(config(), repo, old, NOW, NOW);
      const seen = () => h.snapshot(config(), 'safe', NOW).events.map((e) => e.action);
      for (let i = 0; i < MAX_EVENTS + 5; i++) {
        h.add(config(), repo, signal({ occurredAt: NOW - 1000 + i }), NOW, NOW + 90_000);
        expect(seen()).toEqual(['testing']);
      }
    }));

  it('una fecha del futuro se trata como de ahora', () =>
    within((h) => {
      h.add(config(), repo, signal({ occurredAt: NOW + 1e10 }), NOW, NOW);
      expect(h.snapshot(config(), 'full', NOW).events).toMatchObject([{ at: NOW }]);
    }));

  it('el workflow que el dueño marca como release se cuenta como release', () =>
    within((h) => {
      const release = config({ source: { releaseWorkflow: 'Publicar' } });
      const [e] = h.add(release, repo, signal({ workflow: 'Publicar' }), NOW, NOW);
      expect(e).toEqual({
        mode: 'full',
        projectId: 'tienda',
        kind: 'release.published',
        status: 'success',
        at: NOW,
      });
    }));
});

describe('lo que ve cada modo', () => {
  const loud = {
    ref: 'CANARY-rama',
    sha: 'c'.repeat(40),
    message: 'CANARY-mensaje',
    actor: 'CANARY-autora',
    workflow: 'CANARY-workflow',
  };

  it('seguro: ni un dato sensible, la hora redondeada y no antes de tiempo (T4, T10)', () =>
    within((h) => {
      const open = config({ display: ALL });
      h.add(open, repo, signal(loud), NOW, NOW + 90_000);
      h.add(
        open,
        repo,
        signal({ kind: 'security.alert', status: 'opened', severity: 'critical' }),
        NOW,
        NOW,
      );
      expect(h.snapshot(open, 'safe', NOW + 89_999).events).toEqual([]);
      const seen = h.snapshot(open, 'safe', NOW + 90_000);
      expect(seen).toEqual({
        mode: 'safe',
        events: [
          {
            mode: 'safe',
            projectId: 'tienda',
            action: 'building',
            outcome: 'ok',
            at: NOW - 30 * 60_000,
          },
        ],
      });
    }));

  it('completo: cada dato necesita su propio permiso', () =>
    within((h) => {
      const open = config({ display: ALL });
      h.add(open, repo, signal(loud), NOW, NOW);
      h.add(
        open,
        repo,
        signal({ kind: 'security.alert', status: 'opened', severity: 'high' }),
        NOW,
        NOW,
      );
      const told = (display: object) =>
        h
          .snapshot(config({ display }), 'full', NOW)
          .events.flatMap((e) =>
            Object.keys(e).filter(
              (k) => !['mode', 'projectId', 'kind', 'status', 'at'].includes(k),
            ),
          );
      expect(told({})).toEqual([]);
      expect(told({ branches: true })).toEqual(['stage', 'ref', 'sha', 'workflow']);
      expect(told({ commitMessages: true })).toEqual(['message']);
      expect(told({ authors: true })).toEqual(['actor']);
      expect(told({ securityDetails: true })).toEqual(['severity']);
    }));

  it('de un análisis de seguridad, sin su permiso, no sale ni que ha existido (ADR 0048)', () =>
    within((h) => {
      const scan = signal({ workflow: 'CodeQL', status: 'failure' });
      const quiet = config({ display: { ...ALL, securityDetails: false } });
      expect(h.add(quiet, repo, scan, NOW, NOW)).toEqual([]);
      const open = config({ display: ALL });
      expect(h.add(open, repo, scan, NOW, NOW)).toMatchObject([{ stage: 'scan' }]);
      // Lo que ya estaba guardado tampoco, desde que se quita el permiso.
      expect(h.snapshot(quiet, 'full', NOW).events).toEqual([]);
      h.tidy(quiet, NOW);
      expect(h.snapshot(open, 'full', NOW).events).toEqual([]);
      expect(JSON.stringify(h.snapshot(open, 'safe', NOW))).not.toMatch(/stage|scan|CodeQL/);
    }));

  it('quien llega ve los pasos de los últimos cambios, sin repetir ninguno', () =>
    within((h) => {
      const open = config({ display: ALL });
      const step = (n: number, workflow: string, status: 'in_progress' | 'success', sha: string) =>
        h.add(
          open,
          repo,
          signal({
            key: `run-${n}00000-${status}`,
            workflow,
            status,
            sha,
            occurredAt: NOW - 90 + n,
          }),
          NOW,
          NOW,
        );
      const [a, b] = ['a'.repeat(40), 'b'.repeat(40)];
      step(1, 'CI', 'in_progress', a);
      step(2, 'CodeQL', 'in_progress', a);
      step(3, 'CI', 'success', a);
      step(4, 'CI', 'in_progress', b);
      const { events } = h.snapshot(open, 'full', NOW);
      const seen = events.map((e) => 'sha' in e && [e.workflow, e.status, e.sha?.[0]].join(' '));
      expect(seen).toEqual(['CodeQL in_progress a', 'CI success a', 'CI in_progress b']);
      for (let n = 5; n < 30; n++) step(n, `W${n}`, 'success', b);
      expect(h.snapshot(open, 'full', NOW).events.length).toBeLessThanOrEqual(RECENT_EVENTS);
    }));

  it('si el proyecto se oculta o el repo privado pierde el permiso, dejan de salir (T16)', () =>
    within((h) => {
      const secret = { ...repo, private: true };
      h.add(config({ source: { privateOptIn: true } }), secret, signal(), NOW, NOW);
      const seen = (c: PageConfig) =>
        (['full', 'safe'] as const).map((mode) => h.snapshot(c, mode, NOW).events.length);
      expect(seen(config({ source: { privateOptIn: true } }))).toEqual([1, 1]);
      expect(seen(config())).toEqual([0, 0]);
      expect(
        seen(config({ source: { privateOptIn: true }, project: { visibility: 'hidden' } })),
      ).toEqual([0, 0]);
    }));

  it('cualquier evento, con cualquier permiso, cumple el esquema estricto de su modo', () =>
    within((h) => {
      const text = fc.string({ minLength: 1, maxLength: 100 });
      const signals = fc.record(
        {
          kind: fc.constantFrom('ci.run', 'ci.check', 'security.alert'),
          status: fc.constantFrom('queued', 'success', 'failure', 'opened', 'resolved'),
          occurredAt: fc.integer({ min: NOW - KEEP_MS, max: NOW + HOUR_MS }),
          ref: text,
          message: text,
          workflow: text,
          severity: fc.constantFrom('low', 'critical'),
        },
        { requiredKeys: ['kind', 'status', 'occurredAt'] },
      );
      const display = fc.record({
        branches: fc.boolean(),
        commitMessages: fc.boolean(),
        authors: fc.boolean(),
        securityDetails: fc.boolean(),
      });
      fc.assert(
        fc.property(signals, display, display, (s, then, today) => {
          h.add(config({ display: then }), repo, signal(s as Partial<RepoSignal>), NOW, NOW);
          for (const mode of ['full', 'safe'] as const) {
            const seen = h.snapshot(config({ display: today }), mode, NOW);
            expect(snapshotFor[mode].safeParse(seen).success).toBe(true);
          }
        }),
        { numRuns: 200 },
      );
    }));

  it('los trabajos no echan a los demás avisos, y el modo seguro no sabe que existen (ADR 0049)', () =>
    within((h) => {
      const open = config({ display: ALL });
      const add = (over: Partial<RepoSignal>) => h.add(open, repo, signal(over), NOW, NOW);
      add({ key: 'run-1-1-queued', workflow: 'CI', status: 'queued', occurredAt: NOW - 9000 });
      // El primero ya no es lo último que ve el modo seguro: solo lo guarda su sitio.
      add({ key: 'run-9-1-success', workflow: 'Docs', occurredAt: NOW - 9500 });
      add({ kind: 'ci.check', occurredAt: NOW - 8000 });
      const before = JSON.stringify(h.snapshot(open, 'safe', NOW));
      const job = (i: number) => {
        const told = { key: `job-${i}-success`, job: `lote ${i}`, run: 1 };
        return add({ kind: 'ci.job', occurredAt: NOW - 7000 + i, ...told });
      };
      expect(job(0)).toMatchObject([{ kind: 'ci.job', job: 'lote 0', workflow: 'CI' }]);
      for (let i = 1; i < MAX_JOBS + 20; i++) job(i);
      const { events } = h.snapshot(open, 'full', NOW);
      expect(events.map((e) => e.kind)).toContain('ci.check');
      expect(events.map((e) => e.workflow)).toEqual(expect.arrayContaining(['CI', 'Docs']));
      expect(JSON.stringify(events)).not.toMatch(/"run"/);
      expect(JSON.stringify(h.snapshot(open, 'safe', NOW))).toBe(before);
    }));
});
