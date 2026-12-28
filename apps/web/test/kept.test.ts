import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { starter } from '../src/edit/draft.ts';
import { dropDraft, keepDraft, keptDraft, purgeDraft } from '../src/kept.ts';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const draft = starter('ada', 'Uno');

it('lo que se edita vuelve tal cual, solo a su dueña y sobre la misma versión', () => {
  expect(keptDraft('ada', 0)).toBeNull();
  expect(keepDraft('ada', 3, draft)).toBe(true);
  expect(keptDraft('ada', 3)).toEqual(draft);
  // Otra cuenta en el mismo navegador no lo ve, y no se queda ahí.
  expect(keptDraft('bea', 3)).toBeNull();
  expect(store.size).toBe(0);
  // Se ha guardado desde otro sitio: esto pisaría lo nuevo.
  keepDraft('ada', 3, draft);
  expect(keptDraft('ada', 4)).toBeNull();
  keepDraft('ada', 3, draft);
  dropDraft();
  expect(keptDraft('ada', 3)).toBeNull();
});

it('a la semana, o si no se entiende, como si no estuviera', () => {
  vi.useFakeTimers();
  keepDraft('ada', 0, draft);
  purgeDraft();
  expect(store.size).toBe(1);
  vi.advanceTimersByTime(7 * 24 * 60 * 60 * 1000);
  purgeDraft();
  expect(store.size).toBe(0);
  for (const bad of ['{', 'null', '[]', '{"login":"ada","revision":0}']) {
    store.set('myzum-borrador', bad);
    expect(keptDraft('ada', 0), bad).toBeNull();
  }
  for (const bad of [{ projects: null }, { projects: [null] }, { page: undefined }]) {
    keepDraft('ada', 0, { ...draft, ...bad } as never);
    expect(keptDraft('ada', 0)).toBeNull();
  }
});

it('sin sitio donde guardar, se dice', () => {
  vi.stubGlobal('localStorage', undefined);
  expect(keepDraft('ada', 0, draft)).toBe(false);
  expect(keptDraft('ada', 0)).toBeNull();
  dropDraft();
});
