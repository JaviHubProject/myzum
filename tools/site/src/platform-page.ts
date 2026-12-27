/** Lo que se ve al poner en marcha la plataforma (ADR 0038). Formularios y nada más: sin JavaScript. */
import { createHash } from 'node:crypto';
import { escapeHtml } from './pages.ts';
import { LOGIN, manifestFor, MAX_PEOPLE, PLATFORM } from './platform.ts';
import type { Platform, Status } from './platform.ts';

/** Un trozo de HTML ya seguro. Lo demás se escapa siempre. */
class Html {
  readonly text: string;
  constructor(text: string) {
    this.text = text;
  }
}
type Piece = Html | string | number | null | readonly Html[];
const text = (v: Piece): string =>
  v === null
    ? ''
    : v instanceof Html
      ? v.text
      : Array.isArray(v)
        ? v.map((x: Html) => x.text).join('')
        : escapeHtml(String(v));
const html = (parts: TemplateStringsArray, ...values: Piece[]): Html =>
  new Html(parts.map((p, i) => p + (i < values.length ? text(values[i] ?? null) : '')).join(''));

const STYLE = `
:root{color-scheme:dark}
body{margin:0;background:#120a1e;color:#fff;font:1.05rem/1.55 system-ui,sans-serif}
main{max-width:42rem;margin:0 auto;padding:2.5rem 1.25rem 4rem;display:grid;gap:1.25rem}
h1{font-size:2rem;margin:0;line-height:1.15}h2{font-size:1.2rem;margin:0 0 .5rem}p,ul{margin:0}
section{background:#1a1420;border-radius:1rem;padding:1.25rem;display:grid;gap:.9rem;justify-items:start}
a{color:#ffd24a}ul{padding-left:1.2rem;display:grid;gap:.3rem}
button{font:inherit;font-weight:600;color:#120a1e;background:#ffd24a;border:0;border-radius:2rem;padding:.7rem 1.3rem;cursor:pointer}
button:focus-visible,a:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid #fff;outline-offset:3px}
textarea{font:inherit;width:100%;box-sizing:border-box;min-height:5rem;border-radius:.7rem;border:1px solid #6b5f7a;background:#120a1e;color:#fff;padding:.7rem}
form{display:grid;gap:.9rem;justify-items:start;width:100%}label{display:block}
.warn{border-left:4px solid #ffd24a;padding-left:.9rem}.soft{color:#cfc6da}
`;
const styleHash = createHash('sha256').update(STYLE).digest('base64');

/** Solo esta página puede mandar un formulario a GitHub, y decirle de dónde viene. */
export const PLATFORM_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'none'",
    `style-src 'sha256-${styleHash}'`,
    "form-action 'self' https://github.com",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
  'Referrer-Policy': 'strict-origin',
} as const;

export interface PageOptions {
  csrf: string;
  /** Para proponer un nombre a la App: en GitHub no puede haber dos iguales. */
  slug: string;
}

function steps(s: Status, platform: Platform, o: PageOptions): Html {
  const post = (action: string, label: string, inside: Html | null = null) =>
    html`<form method="post" action="${PLATFORM}/${action}">
      <input type="hidden" name="csrf" value="${o.csrf}" />${inside}<button>${label}</button>
    </form>`;

  if (s.doing) {
    return html`<section role="status">
      <h2>${s.doing}…</h2>
      <p>Tarda un par de minutos. Esta página se actualiza sola.</p>
    </section>`;
  }
  const failed = s.why
    ? html`<section role="alert">
        <h2>No ha salido bien</h2>
        <p class="warn">${s.why}</p>
        ${
          s.half
            ? html`<p>La App ya está creada en GitHub: solo falta terminar de conectarla.</p>`
            : null
        }
        ${
          s.step === 'github' && !s.half
            ? html`<p>
                Si la App ha llegado a crearse, bórrala en
                <a href="https://github.com/settings/apps">tu GitHub</a> antes de repetirlo.
              </p>`
            : null
        }
        ${s.half || s.step === 'ready' ? post('reintentar', 'Volver a intentarlo') : null}
      </section>`
    : null;
  if (s.half) return html`${failed}`;
  if (s.step === 'no-site') {
    return html`<section>
      <h2>Antes, publica tu página</h2>
      <p>
        La plataforma se pone en tu misma cuenta de Cloudflare. Hazlo desde
        <a href="/editar">tu editor</a>, con el botón de publicar, y vuelve aquí.
      </p>
    </section>`;
  }
  if (s.step === 'prepare') {
    return html`${failed}
      <section>
        <h2>1 de 2 · Cloudflare</h2>
        <p>En tu cuenta, y dentro del plan gratuito, se va a crear:</p>
        <ul>
          <li>Una base de datos llamada <b>myzum-index</b>.</li>
          <li>
            Un Worker llamado <b>myzum</b>, en <b>https://${s.host}</b>. Si ya tuvieras uno con ese
            nombre, lo sustituiría.
          </li>
        </ul>
        <p>Tu página de siempre no se toca y sigue en su dirección.</p>
        ${post('preparar', 'Crear en Cloudflare')}
      </section>`;
  }
  if (s.step === 'github') {
    const lost = s.lost
      ? html`<section role="alert">
          <h2>La App se quedó a medias</h2>
          <p class="warn">
            Este equipo se reinició antes de entregar sus claves a Cloudflare, y GitHub no las
            repite. Borra <b>${s.app?.slug ?? ''}</b> en
            <a href="https://github.com/settings/apps">tu GitHub</a> y crea otra aquí.
          </p>
        </section>`
      : null;
    const manifest = JSON.stringify(manifestFor(s.host, `Myzum ${o.slug}`.slice(0, 34).trim()));
    return html`${failed}${lost}
      <section>
        <h2>2 de 2 · GitHub</h2>
        <p>
          Falta la App con la que la gente entra y conecta sus repositorios. Ya va rellena: en
          GitHub solo tienes que pulsar <b>Create GitHub App</b>. Si el nombre está cogido,
          cámbialo.
        </p>
        <p class="soft">
          Solo lectura de resultados de CI y de alertas. No puede leer el código de nadie.
        </p>
        <form method="post" action="https://github.com/settings/apps/new?state=${platform.trip()}">
          <input type="hidden" name="manifest" value="${manifest}" /><button>
            Crear la App en GitHub
          </button>
        </form>
      </section>`;
  }
  const owner = s.app?.owner.login ?? '';
  return html`${failed}
    <section>
      <h2>En marcha</h2>
      <p><a href="https://${s.host}/">https://${s.host}</a></p>
      <p>
        Entra con tu cuenta de GitHub (<b>${owner}</b>), crea tu ciudad y conecta tus repositorios.
        Las mejoras de Myzum se ponen solas.
      </p>
      <p>
        ¿Quieres allí la ciudad que ya tienes? En <a href="/editar">este editor</a>, pestaña Copia,
        descárgala; en el nuevo, en la misma pestaña, cárgala. El CV en PDF se sube aparte.
      </p>
    </section>
    <section>
      <h2>Quién puede crear su ciudad</h2>
      <p>Ver las ciudades puede cualquiera. Esto es para tener una propia.</p>
      ${post(
        'personas',
        'Guardar',
        html`<label
            ><input type="radio" name="open" value="no" ${s.open ? null : new Html('checked')} />
            Solo tú y estas personas</label
          >
          <label for="people" class="soft">Sus nombres de usuario en GitHub, uno por línea</label>
          <textarea id="people" name="people" spellcheck="false" autocapitalize="off">
${s.people.map((p) => p.login).join('\n')}</textarea>
          <label
            ><input type="radio" name="open" value="si" ${s.open ? new Html('checked') : null} />
            Cualquiera con cuenta de GitHub, hasta 200 ciudades</label
          >`,
      )}
    </section>`;
}

export function platformPage(platform: Platform, o: PageOptions): string {
  const s = platform.status();
  const page = html`<!doctype html>
    <html lang="es">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width" />
        ${s.doing ? html`<meta http-equiv="refresh" content="4;url=${PLATFORM}" />` : null}
        <title>Poner en marcha Myzum</title>
        ${new Html(`<style>${STYLE}</style>`)}
      </head>
      <body>
        <main>
          <h1>Myzum para más gente</h1>
          <p>
            Tu propia plataforma: cada persona entra con GitHub, prepara su ciudad, recibe los
            eventos de sus repositorios y reparte códigos para verlos en directo.
          </p>
          ${steps(s, platform, o)}
          <p><a href="/editar">Volver al editor</a></p>
        </main>
      </body>
    </html>`;
  return page.text;
}

/** Los nombres que se han escrito, o por qué no valen. */
export function loginsIn(typed: string): string[] | { why: string } {
  const names = typed.split(/[\s,;]+/).flatMap((n) => (n ? [n.replace(/^@/, '')] : []));
  const bad = names.find((n) => !LOGIN.test(n));
  if (bad !== undefined) return { why: `"${bad.slice(0, 40)}" no es un usuario de GitHub` };
  return names.length > MAX_PEOPLE ? { why: `Como mucho, ${MAX_PEOPLE} personas` } : names;
}
