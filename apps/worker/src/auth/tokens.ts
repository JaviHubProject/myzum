/** Bytes aleatorios en base64url, sin relleno: 32 bytes son 43 caracteres. */
export function randomToken(bytes = 32): string {
  return base64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

const digest = async (text: string) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

export const sha256Base64url = async (text: string): Promise<string> =>
  base64url(await digest(text));

export const sha256Hex = async (text: string): Promise<string> =>
  Array.from(await digest(text), (b) => b.toString(16).padStart(2, '0')).join('');

/** Comparación en tiempo constante: se comparan los SHA-256, que miden siempre lo mismo. */
export async function sameText(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  return crypto.subtle.timingSafeEqual(x, y);
}
