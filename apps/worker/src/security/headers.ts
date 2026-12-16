import { isSafeHost } from './host.ts';

/**
 * Cabeceras de seguridad de TODAS las respuestas (ADR 0010). `host` es el host ya
 * validado contra la lista blanca, o `null` si la petición se rechazó (421).
 */
export interface SecurityContext {
  host: string | null;
  /** La petición llegó por https (en producción, siempre). */
  secure: boolean;
  /** Dominio propio configurado: solo entonces se envía HSTS. */
  hstsHost: string | null;
}

export const PERMISSIONS_POLICY = [
  'accelerometer=()',
  'browsing-topics=()',
  'camera=()',
  'display-capture=()',
  'geolocation=()',
  'gyroscope=()',
  'magnetometer=()',
  'microphone=()',
  'payment=()',
  'usb=()',
].join(', ');

export const HSTS_VALUE = 'max-age=31536000';

/** CSP exacta del ADR 0010. */
export function buildCsp(ctx: SecurityContext): string {
  let connect = "'self'";
  if (ctx.host) {
    // Defensa en profundidad: aunque el host ya pasó la lista blanca, nunca se
    // interpola nada que no sea un nombre de host.
    if (!isSafeHost(ctx.host)) throw new Error('host inseguro en la CSP');
    connect += ` ${ctx.secure ? 'wss' : 'ws'}://${ctx.host}`;
  }
  return [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src ${connect}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // En local (http) subir a https rompería el servidor de desarrollo.
    ...(ctx.secure ? ['upgrade-insecure-requests'] : []),
    "require-trusted-types-for 'script'",
    "trusted-types 'none'",
  ].join('; ');
}

export function securityHeaders(ctx: SecurityContext): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Security-Policy': buildCsp(ctx),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': PERMISSIONS_POLICY,
  };
  if (ctx.secure && ctx.hstsHost !== null && ctx.host === ctx.hstsHost) {
    headers['Strict-Transport-Security'] = HSTS_VALUE;
  }
  return headers;
}
