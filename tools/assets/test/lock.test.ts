import { describe, expect, it } from 'vitest';
import { LockError, loadLock, parseLock } from '../src/lib/lock.ts';
import { LOCK_PATH } from '../src/lib/paths.ts';
import { loadPresetAssets, parsePresetAssets } from '../src/lib/preset-assets.ts';
import { PRESETS_DIR } from '../src/lib/paths.ts';

const valid = () => ({
  lockVersion: 1,
  packs: [
    {
      id: 'a',
      name: 'A',
      version: '1',
      author: 'Kenney',
      license: 'CC0-1.0',
      sourcePage: 'https://kenney.nl/assets/a',
      file: 'a.zip',
      url: null,
      sha256: 'a'.repeat(64),
      modelsDir: 'Models/',
    },
  ],
});

describe('assets.lock.json', () => {
  it('el lockfile del repo es válido y solo contiene licencias permitidas', () => {
    const lock = loadLock(LOCK_PATH);
    expect(lock.packs.map((p) => p.id)).toEqual(['kenney-furniture-kit', 'kenney-mini-characters']);
    expect(lock.packs.every((p) => p.license === 'CC0-1.0')).toBe(true);
  });

  it.each([
    ['hash mal formado', (l: ReturnType<typeof valid>) => (l.packs[0]!.sha256 = 'xyz')],
    ['path traversal en file', (l: ReturnType<typeof valid>) => (l.packs[0]!.file = '../evil.zip')],
    [
      'licencia restrictiva',
      (l: ReturnType<typeof valid>) => (l.packs[0]!.license = 'CC-BY-NC-4.0'),
    ],
    [
      'URL http',
      (l: ReturnType<typeof valid>) =>
        ((l.packs[0] as { url: string | null }).url = 'http://x/a.zip'),
    ],
    ['ids repetidos', (l: ReturnType<typeof valid>) => l.packs.push({ ...l.packs[0]! })],
  ])('rechaza: %s', (_name, mutate) => {
    const lock = valid();
    mutate(lock);
    expect(() => parseLock(lock)).toThrow(LockError);
  });
});

describe('<preset>.assets.json', () => {
  it('los presets del repo son válidos y el web-app pide las animaciones del MVP', () => {
    const presets = loadPresetAssets(PRESETS_DIR);
    const web = presets.find((p) => p.preset === 'web-app');
    expect(web?.characters.animations).toEqual(
      expect.arrayContaining([
        'sit',
        'walk',
        'sprint',
        'interact-right',
        'emote-yes',
        'emote-no',
        'idle',
      ]),
    );
  });

  it('rechaza ids que podrían usarse para escapar de la carpeta', () => {
    const bad = {
      preset: 'x',
      furniture: { pack: 'p', models: ['../../etc/passwd'] },
      characters: { pack: 'p', models: [], accessories: [], animations: ['idle'] },
    };
    expect(() => parsePresetAssets(bad, 'test')).toThrow(/no permitido/);
  });
});
