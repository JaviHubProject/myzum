/**
 * `pnpm site:build [archivo…]`: escribe en la web compilada las páginas de tus
 * `local/*.myzum.yaml`, o de los archivos que le pases. No sube nada.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contactsIn } from '@myzum/shared';
import { documentOf, drawPages, readDocument } from './document.ts';
import { builtPages, readPage } from './release.ts';
import { buildPage, printable, publicText, withPreview } from './pages.ts';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const DIST = join(ROOT, 'apps/web/dist');
// Fuera de /assets/: así pasan por el Worker, con su lista de Host y su caché (ADR 0025).
const PAGES = join(DIST, 'pages');
const INDEX = join(DIST, 'index.html');

const stop = (why: string): never => {
  console.error(`✖ ${why}`);
  process.exit(1);
};

const args = process.argv.slice(2);
const files = args.length
  ? args.map((f) => resolve(process.env['INIT_CWD'] ?? process.cwd(), f))
  : readdirSync(join(ROOT, 'local'))
      .filter((f) => f.endsWith('.myzum.yaml'))
      .sort()
      .map((f) => join(ROOT, 'local', f));
if (!files.length) stop('No hay ningún local/*.myzum.yaml (ver local/README.md).');
if (!existsSync(INDEX)) stop('Falta la web compilada: usa `pnpm site:build`.');
if (!existsSync(join(DIST, 'assets/kenney/web-app/furniture.glb'))) {
  stop('Faltan los modelos 3D: `pnpm assets:build` (ver docs/assets.md).');
}

// Se trabaja sobre una copia: lo que se enseña, lo que se sube y lo que luego se da por publicado son
// los mismos bytes, aunque mientras tanto se siga editando (ADR 0033).
const source = builtPages();
source.set(files.map(readPage));

rmSync(PAGES, { recursive: true, force: true });
mkdirSync(PAGES, { recursive: true });
const shell = readFileSync(INDEX, 'utf8');
const slugs: string[] = [];
for (const file of source.files()) {
  const built = buildPage(readFileSync(file, 'utf8'));
  if (!built.ok) stop(`${basename(file)}:\n    ${built.issues.map(printable).join('\n    ')}`);
  else {
    const { slug } = built.page.page;
    if (slugs.includes(slug)) stop(`${basename(file)}: el slug "${slug}" está repetido.`);
    slugs.push(slug);
    const pdf = documentOf(file);
    const copy = join(PAGES, `${slug}.cv.pdf`);
    const doc = pdf !== file && existsSync(pdf) ? readDocument(pdf, copy) : null;
    if (doc && !doc.ok) stop(`${basename(pdf)}: ${doc.why}.`);
    if (doc?.ok) {
      built.page.page.cvFile = { pages: doc.pages };
      const drawn = drawPages(copy, doc.pages, (n) => join(PAGES, `${slug}.cv-${n}.png`));
      if (!drawn) stop(`${basename(pdf)}: no se han podido pintar sus páginas.`);
    }
    writeFileSync(join(PAGES, `${slug}.json`), JSON.stringify(built.page));
    writeFileSync(join(PAGES, `${slug}.html`), withPreview(shell, built.page));
    console.log(`✔ /p/${slug}, modo ${built.page.mode}`);
    for (const line of publicText(built.page)) console.log(`    ${line}`);
    for (const where of contactsIn(built.page.page.cv)) {
      console.log(`    ⚠ ${where} parece llevar un correo o un teléfono, y lo verá cualquiera.`);
    }
    if (doc?.ok) {
      console.log(
        `    CV en PDF: ${basename(pdf)}, ${doc.pages} pág. Cualquiera podrá descargarlo.`,
      );
      const lines = doc.text.split(/[\n\f]/).filter((line) => line.trim());
      if (lines.length) {
        console.log('    Texto que se podrá copiar, incluido lo que esté tapado en la página:');
        for (const line of lines) console.log(`      | ${printable(line)}`);
      } else {
        console.log(
          '    ⚠ No lleva texto que se pueda leer: revisa tú que no enseñe nada privado.',
        );
      }
      if (doc.contacts) {
        console.log(
          '    ⚠ EL PDF LLEVA UN CORREO O UN TELÉFONO. Una vez descargado no se puede retirar.',
        );
      }
    }
    if (built.hidden) {
      console.log(
        `    (${built.hidden} no se publican: ocultos, o de un repo privado sin privateOptIn)`,
      );
    }
  }
}
// La primera, por orden de nombre de archivo, es la portada. La usa site:deploy.
writeFileSync(join(ROOT, 'apps/web/.site.json'), JSON.stringify({ home: slugs[0] }));
