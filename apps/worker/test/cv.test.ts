import { runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';
import { pageIdBySlug } from '../src/db/index.ts';
import { DAILY } from '../src/page/page-do.ts';
import { pageStub } from '../src/page/page-stub.ts';
import { Browser, ours, person } from './browser.ts';
import { validConfig } from './fixtures.ts';

const bytes = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16));
/** Un JPEG mínimo: cabecera, medidas y una imagen de `mark` bytes para distinguirlo. */
const jpeg = (mark = 1, side = '0008') =>
  bytes(
    `ffd8ffe000104a46494600010100000100010000ffc0001108${side}${side}03012200021101031101` +
      `ffda000c03010002110311003f00${'11'.repeat(mark)}ff0022ffd9`,
  );
const sheet = (text = 'Ada Demo') => ({
  width: 595,
  height: 842,
  words: [{ text, x: 50, y: 60, width: 80, height: 12 }],
});
const upload = async (b: Browser, sheets: unknown, images: (Uint8Array | string)[]) => {
  const body = new FormData();
  body.set('sheets', typeof sheets === 'string' ? sheets : JSON.stringify(sheets));
  images.forEach((image, i) =>
    body.set(`page-${i + 1}`, typeof image === 'string' ? image : new Blob([image])),
  );
  const { Origin, ...rest } = await ours(b);
  // El navegador pone el tipo del formulario, con su separador.
  const req = new Request('https://x.test', { method: 'PUT', body });
  return b.go('/api/my/cv', {
    method: 'PUT',
    headers: { Origin: Origin ?? '', ...rest, 'Content-Type': req.headers.get('Content-Type')! },
    body: await req.arrayBuffer(),
  });
};
const save = async (b: Browser, slug: string) => {
  const c = validConfig();
  const res = await b.go('/api/my/page', {
    method: 'PUT',
    headers: { ...(await ours(b)), 'If-Match': '"0"' },
    body: JSON.stringify({ ...c, page: { ...c.page, slug } }),
  });
  expect(res.status).toBe(200);
};
const get = (path: string) => new Browser().go(path);
const cvOf = async (slug: string) =>
  ((await (await get(`/api/p/${slug}`)).json()) as { page: { cvFile?: unknown } }).page.cvFile;

let ada: Browser;
let bea: Browser;
beforeAll(async () => {
  ada = await person(41, 'ada');
  bea = await person(42, 'bea');
});

describe('el CV en la plataforma (ADR 0036)', () => {
  it('sin página no hay dónde dejarlo', async () => {
    expect((await upload(ada, [sheet()], [jpeg()])).status).toBe(400);
    const mine = (await (await ada.go('/api/my/page')).json()) as object;
    expect(mine).not.toHaveProperty('cvFile');
    await save(ada, 'cv-ada');
    await save(bea, 'cv-bea');
  });

  it('se ve, se lee y se descarga; el PDF lo monta Myzum', async () => {
    expect(await cvOf('cv-ada')).toBeUndefined();
    const res = await upload(ada, [sheet(), sheet('Dos')], [jpeg(), jpeg(2)]);
    expect([res.status, await res.json()]).toEqual([200, { cvFile: { pages: 2 } }]);
    expect(await cvOf('cv-ada')).toEqual({ pages: 2 });
    const page = await get('/cv/cv-ada/2.png');
    expect(page.headers.get('Content-Type')).toBe('image/jpeg');
    expect(page.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(new Uint8Array(await page.arrayBuffer())).toEqual(jpeg(2));
    const pdf = await get('/cv/cv-ada/cv.pdf');
    expect(pdf.headers.get('Content-Type')).toBe('application/pdf');
    expect(pdf.headers.get('Content-Disposition')).toBe('attachment; filename="cv-cv-ada.pdf"');
    const text = new TextDecoder('latin1').decode(await pdf.arrayBuffer());
    expect(text).toMatch(/^%PDF-1\.4/);
    expect(text).toContain('/Count 2');
    // "Ada Demo", en hexadecimal: nada de lo escrito puede salirse de ahí.
    expect(text).toContain('<4164612044656d6f> Tj');
    // De otra persona, no hay nada.
    expect(await cvOf('cv-bea')).toBeUndefined();
    for (const path of ['/cv/cv-bea/1.png', '/cv/cv-bea/cv.pdf', '/cv/cv-ada/3.png']) {
      expect((await get(path)).status, path).toBe(404);
    }
  });

  it('solo entran imágenes JPEG y texto con su sitio', async () => {
    const huge = new Uint8Array(1_000_001);
    huge.set(jpeg());
    const bad: [string, unknown, (Uint8Array | string)[]][] = [
      ['un PDF', [sheet()], [new TextEncoder().encode('%PDF-1.4 /JavaScript')]],
      ['HTML', [sheet()], [new TextEncoder().encode('<html><script>')]],
      ['sin imagen', [sheet()], []],
      ['texto en vez de imagen', [sheet()], ['hola']],
      ['demasiado grande', [sheet()], [huge]],
      ['medidas imposibles', [sheet()], [jpeg(1, 'ffff')]],
      ['demasiadas hojas', Array(5).fill(sheet()), Array(5).fill(jpeg())],
      ['ninguna', [], []],
      ['campos de más', [{ ...sheet(), js: 'x' }], [jpeg()]],
      ['números raros', [{ ...sheet(), width: 1e9 }], [jpeg()]],
      ['no es JSON', '{roto', [jpeg()]],
      ['demasiado texto', `${' '.repeat(400_001)}${JSON.stringify([sheet()])}`, [jpeg()]],
      ['a medias', [sheet()], [jpeg().slice(0, -2)]],
      [
        'sin imagen dentro',
        [sheet()],
        [bytes('ffd8ffc0001108000800080301220002110103110' + '1ffd9')],
      ],
      [
        'en blanco y negro',
        [sheet()],
        [bytes('ffd8ffc0000b080008000801012200ffda000801010000' + '3f0011ffd9')],
      ],
    ];
    for (const [name, sheets, images] of bad) {
      expect((await upload(ada, sheets, images)).status, name).toBe(400);
    }
    // Y lo que había sigue igual.
    expect(await cvOf('cv-ada')).toEqual({ pages: 2 });
  });

  it('lo que venga escondido en la imagen no se guarda ni se sirve', async () => {
    const clean = jpeg(4);
    const [head, tail] = [clean.slice(0, 20), clean.slice(20)];
    const dirty = new Uint8Array([
      ...head,
      // Datos de la cámara y un comentario.
      ...bytes('ffe1000843414e415259'),
      ...bytes('fffe000843414e415259'),
      ...tail,
      // Un ZIP detrás.
      ...new TextEncoder().encode('PK\u0003\u0004CANARY'),
    ]);
    expect((await upload(ada, [sheet()], [dirty])).status).toBe(200);
    expect(new Uint8Array(await (await get('/cv/cv-ada/1.png')).arrayBuffer())).toEqual(clean);
    const pdf = new TextDecoder('latin1').decode(
      await (await get('/cv/cv-ada/cv.pdf')).arrayBuffer(),
    );
    expect(pdf).not.toMatch(/CANARY|PK/);
  });

  it('si una hoja no entra, se queda el CV que había', async () => {
    const stub = pageStub(env, (await pageIdBySlug(env.DB, 'cv-ada'))!);
    const before = await (await get('/cv/cv-ada/1.png')).arrayBuffer();
    await runInDurableObject(stub, async (page) => {
      // La quinta no cabe en la tabla, y las cuatro primeras ya se han escrito.
      const all = Array.from({ length: 5 }, () => ({
        sheet: sheet('Nueva'),
        jpeg: jpeg(9).buffer,
      }));
      await expect((async () => page.setCv(all))()).rejects.toThrow();
    });
    expect(await cvOf('cv-ada')).toEqual({ pages: 1 });
    expect(await (await get('/cv/cv-ada/1.png')).arrayBuffer()).toEqual(before);
  });

  it('solo lo cambia su dueña, desde nuestra web', async () => {
    const anon = new Browser();
    for (const method of ['PUT', 'DELETE']) {
      expect((await anon.go('/api/my/cv', { method })).status).toBe(401);
      expect((await ada.go('/api/my/cv', { method })).status).toBe(403);
    }
    expect((await get('/cv/no-existe/cv.pdf')).status).toBe(404);
    for (const file of ['0.png', '5.png', '1.jpg', '..%2f1.png', 'cv.pdf.js']) {
      expect((await get(`/cv/cv-ada/${file}`)).status, file).toBe(404);
    }
  });

  it('cambiarlo no deja hojas de antes, y quitarlo o borrar la cuenta lo borra', async () => {
    await upload(ada, [sheet()], [jpeg(3)]);
    expect(await cvOf('cv-ada')).toEqual({ pages: 1 });
    expect((await get('/cv/cv-ada/2.png')).status).toBe(404);
    const stub = pageStub(env, (await pageIdBySlug(env.DB, 'cv-ada'))!);
    const res = await ada.go('/api/my/cv', { method: 'DELETE', headers: await ours(ada) });
    expect(await res.json()).toEqual({ cvFile: null });
    expect(await cvOf('cv-ada')).toBeUndefined();
    const left = await runInDurableObject(stub, (_, state) =>
      state.storage.sql.exec('SELECT n FROM cv_sheets').toArray(),
    );
    expect(left).toEqual([]);
    await upload(ada, [sheet()], [jpeg()]);
    // Con el tope del día gastado ya no se cambia, pero quitarlo se puede siempre.
    const day = Math.floor(Date.now() / 86_400_000);
    await runInDurableObject(stub, (_, state) => {
      state.storage.kv.put('cv-today', { day, count: DAILY.cv });
    });
    expect((await upload(ada, [sheet()], [jpeg()])).status).toBe(400);
    expect(await cvOf('cv-ada')).toEqual({ pages: 1 });
    await ada.go('/api/my/cv', { method: 'DELETE', headers: await ours(ada) });
    expect(await cvOf('cv-ada')).toBeUndefined();
    await runInDurableObject(stub, (_, state) => void state.storage.kv.delete('cv-today'));
    await upload(ada, [sheet()], [jpeg()]);
    await ada.go('/api/my/account', { method: 'DELETE', headers: await ours(ada) });
    expect((await get('/cv/cv-ada/cv.pdf')).status).toBe(404);
  });

  it('un cuerpo enorme se corta antes de leerlo', async () => {
    const res = await bea.go('/api/my/cv', { method: 'PUT', body: new Uint8Array(4_600_000) });
    expect(res.status).toBe(413);
  });
});
