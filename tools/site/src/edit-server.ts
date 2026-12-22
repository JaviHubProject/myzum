/** El servidor del editor: de Node a la aplicación, y solo para quien la abre bien (ADR 0032). */
import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { MAX_PDF_BYTES } from './document.ts';
import { HOST } from './edit-app.ts';

export const MAX_BODY = MAX_PDF_BYTES + 1024;

const refuse = (res: ServerResponse, status: number, body: object): void => {
  // Se cierra la conexión: lo que quede por llegar no se lee.
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'X-Content-Type-Options': 'nosniff',
    Connection: 'close',
  });
  res.end(JSON.stringify(body));
};

/** El cuerpo entero, o null en cuanto pasa del tope. */
function bodyOf(req: IncomingMessage): Promise<Buffer | null> {
  return new Promise((done, fail) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size <= MAX_BODY) return void chunks.push(chunk);
      req.pause();
      done(null);
    });
    req.on('end', () => done(Buffer.concat(chunks)));
    req.on('error', fail);
  });
}

async function answer(
  app: (request: Request) => Response | Promise<Response>,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  // Se mira la cabecera tal cual llega, y la dirección se pega detrás del host, nunca se resuelve
  // contra él: `//localhost:8788/…` sería otro host para `URL`, y con eso una web ajena que apunte
  // aquí su dominio pasaría la lista blanca.
  const path = req.url ?? '';
  if (req.headers.host !== HOST) return refuse(res, 421, { error: 'misdirected' });
  if (!path.startsWith('/') || path.startsWith('//'))
    return refuse(res, 404, { error: 'not_found' });
  if (Number(req.headers['content-length'] ?? 0) > MAX_BODY) {
    return refuse(res, 413, { error: 'too_large', why: 'pesa más de 3 MB' });
  }
  const body = await bodyOf(req);
  if (body === null) return refuse(res, 413, { error: 'too_large', why: 'pesa más de 3 MB' });
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') headers.set(name, value);
  }
  const method = req.method ?? 'GET';
  const sends = method !== 'GET' && method !== 'HEAD' && body.length > 0;
  const init = { method, headers, ...(sends && { body: new Uint8Array(body) }) };
  const reply = await app(new Request(`http://${HOST}${path}`, init));
  res.writeHead(reply.status, Object.fromEntries(reply.headers));
  res.end(Buffer.from(await reply.arrayBuffer()));
}

export function serverOf(app: (request: Request) => Response | Promise<Response>): Server {
  return createServer((req, res) => {
    answer(app, req, res).catch(() => {
      // Una petición mal formada no tumba el editor.
      if (res.headersSent) res.end();
      else refuse(res, 400, { error: 'bad_request' });
    });
  });
}
