import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { favourites, toggleFavourite } from '../src/favourites.ts';

let saved: string | null = null;
beforeEach(() => {
  saved = null;
  vi.stubGlobal('localStorage', {
    getItem: () => saved,
    setItem: (_: string, value: string) => void (saved = value),
  });
});
afterEach(() => vi.unstubAllGlobals());

it('se guardan y se quitan, primero la última', () => {
  expect(toggleFavourite({ slug: 'ada', name: 'Ada' })).toBe(true);
  expect(toggleFavourite({ slug: 'bea', name: 'Bea' })).toBe(true);
  expect(favourites().map((f) => f.slug)).toEqual(['bea', 'ada']);
  expect(toggleFavourite({ slug: 'bea', name: 'Bea' })).toBe(false);
  expect(favourites().map((f) => f.slug)).toEqual(['ada']);
});

it('lo que haya roto o raro en el navegador no llega a ser un enlace', () => {
  for (const bad of ['{', '{}', '[1,null,{"slug":"../x","name":"x"},{"slug":"ada"}]']) {
    saved = bad;
    expect(favourites(), bad).toEqual([]);
  }
  vi.stubGlobal('localStorage', undefined);
  expect(favourites()).toEqual([]);
  expect(toggleFavourite({ slug: 'ada', name: 'Ada' })).toBe(false);
});
