/** Lo que entra en el servicio sale de este equipo, pero systemd interpreta `%`, `$`, `"` y saltos. */
const PLAIN = /^[A-Za-z0-9_./:@+-]+$/;

export interface UnitOptions {
  user: string;
  root: string;
  node: string;
  path: string;
  file: string;
}

/** El servicio que deja el editor y las actualizaciones siempre en marcha, o null si algo no vale. */
export function unitOf(o: UnitOptions): string | null {
  // Un PATH con carpetas raras (o vacías, que son la actual) se queda sin ellas.
  const path = o.path.split(':').filter((p) => p.startsWith('/') && PLAIN.test(p));
  if (![o.user, o.root, o.node, o.file].every((v) => PLAIN.test(v)) || !path.length) return null;
  return `[Unit]
Description=Myzum: editor y actualizaciones (ADR 0033)
Wants=network-online.target
After=network-online.target

[Service]
User=${o.user}
WorkingDirectory=${o.root}
Environment=PATH=${path.join(':')}
ExecStart=${o.node} tools/site/src/edit.ts --auto ${o.file}
Restart=always
RestartSec=5
UMask=0077
NoNewPrivileges=yes

[Install]
WantedBy=multi-user.target
`;
}
