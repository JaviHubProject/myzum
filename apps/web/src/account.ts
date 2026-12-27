/** Quién está dentro. El token contra CSRF hay que devolverlo en lo que cambie algo. */
export interface User {
  login: string;
  csrf: string;
  /** Dirección de su página, si ya tiene. */
  slug: string | null;
  /** Quien opera la instancia ha retirado su ciudad. */
  blocked?: boolean;
  /** Puede moderar. */
  admin?: boolean;
}
export interface Me {
  /** Esta instancia permite entrar (tiene su GitHub App). */
  canSignIn: boolean;
  user: User | null;
  /** El editor de tu propio equipo: guarda en un archivo, sin cuenta ni GitHub (ADR 0032). */
  local?: boolean;
  /** Ese editor también puede publicar (ADR 0033). */
  publish?: boolean;
  /** Y poner en marcha la plataforma (ADR 0038). */
  platform?: boolean;
}

/** Null si no se ha podido saber. */
export async function loadMe(get: typeof fetch = fetch): Promise<Me | null> {
  try {
    const res = await get('/api/me', { headers: { Accept: 'application/json' } });
    return res.ok ? ((await res.json()) as Me) : null;
  } catch {
    return null;
  }
}

/** Cierra la sesión. También vale si ya estaba cerrada. */
export async function signOut(user: User, get: typeof fetch = fetch): Promise<boolean> {
  try {
    const headers = { 'X-Myzum-CSRF': user.csrf };
    const { status } = await get('/auth/logout', { method: 'POST', headers });
    return status === 204 || status === 401;
  } catch {
    return false;
  }
}
