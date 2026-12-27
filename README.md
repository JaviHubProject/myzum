<p align="center">
  <img src="assets/brand/myzum-icon.jpg" alt="Myzum" width="120">
</p>

# Myzum

**Myzum (my zoom): haz zoom en tu trabajo y enseña cómo funcionan tus proyectos por dentro, en directo, en modo seguro o en simulación.**

[![CI](https://github.com/JaviHubProject/myzum/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/JaviHubProject/myzum/actions/workflows/ci.yml)
[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-blue)](LICENSE)

Myzum es una plataforma open source donde cada persona tiene su portfolio como un **hub
interactivo** en una URL propia. Cada proyecto es una **oficina 3D isométrica** con agentes
que trabajan, van a por café y **reaccionan en tiempo real** a lo que pasa en el proyecto:
builds, despliegues, alertas de seguridad. Quien abre el enlace solo puede mirar; editar es
cosa del dueño.

![La ciudad: un anillo de torres, una por proyecto, alrededor de un proyector que enseña el CV](docs/img/ciudad.webp)

![Dentro de una torre: la oficina del proyecto, con los agentes en sus salas y el panel lateral](docs/img/oficina.webp)

_Datos de ejemplo. Los muebles y los personajes son de [Kenney](https://kenney.nl) (CC0)._

## Estado

Se puede usar de dos formas, las dos gratis en tu propia cuenta de Cloudflare:

- **Tu portfolio**, sin base de datos: la ciudad, las oficinas en 3D, tu CV y una actividad simulada que
  se presenta como tal.
- **La plataforma**, para ti y para quien invites: cada persona entra con GitHub, monta su ciudad con un
  editor visual, conecta sus repositorios y reparte **códigos de invitado** para que se vean sus eventos
  reales en directo.

| Hito   | Contenido                                                                              | Estado               |
| ------ | -------------------------------------------------------------------------------------- | -------------------- |
| M1, M2 | Esquemas, motor, Worker, D1 y `PageDO`, con CSP y cabeceras de seguridad               | Hecho                |
| M3, M4 | Proyecciones por modo, canarios, simulador, ciudad, oficinas, modo texto y dos idiomas | Hecho, sin el filtro |
| M5, M6 | Login, editor, GitHub App, webhooks firmados, códigos de invitado y WebSockets         | Hecho                |
| M7a    | Explorar otras ciudades, denuncias, moderación, privacidad y límites                   | Hecho                |
| M7     | Ver a otros visitantes y emotes                                                        | Pendiente            |
| M8     | Presupuesto de rendimiento y releases firmadas (SBOM y SLSA)                           | Pendiente            |

"Hecho" quiere decir probado: más de 700 tests, unos 40 de ellos en un Chrome de verdad con un GitHub
simulado. La plataforma todavía no se ha estrenado con una cuenta de GitHub real. Lo que falta y lo que se ha aceptado como riesgo está en [docs/DEUDA.md](docs/DEUDA.md) y en el
[modelo de amenazas](THREAT_MODEL.md).

## Modos de visitante

| Modo           | Qué ve quien visita                                                                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Completo**   | Con un código: eventos reales en directo, con lo que el dueño decida mostrar.                                                                         |
| **Seguro**     | Con un código: eventos reales, pero el **servidor** elimina lo relacionado con seguridad y los datos sensibles; los agentes hacen acciones genéricas. |
| **Simulación** | Sin código: el entorno completo con eventos **sintéticos generados en tu navegador**. Ningún dato real sale del servidor.                             |

Un distintivo siempre visible indica el modo. La actividad simulada nunca se presenta como
real.

## Arquitectura

100% gratuita sobre el plan Workers Free de Cloudflare.

```
            ┌─────────────── Cloudflare ───────────────┐
Navegador ──┤ Static assets (hub, oficinas, modelos)    │
   │        │                                           │
   ├─HTTPS──┤ Worker (Hono) ── D1: índice global        │
   │        │      │           (cuentas, slugs, repos) │
   └─WSS────┤      ▼                                    │
            │  PageDO × página (SQLite propio):         │
            │  config · eventos · redacción por modo ·  │
            │  conexiones de visitantes (Hibernation)   │
            └──────▲────────────────────────────────────┘
GitHub App ─webhook┘  (firma HMAC verificada, lista blanca de campos)
```

```
apps/web            Vite + TS: hub (CSS 3D), paneles, modo texto; Three.js en las oficinas
apps/worker         Worker + Durable Objects + D1
packages/shared     esquemas zod compartidos
packages/engine     motor del hub y de las oficinas (escena, agentes, A*, presets)
packages/simulator  escenarios sintéticos (solo navegador)
tools/assets        obtención verificada y optimización de los modelos de Kenney
```

Las decisiones y su porqué están en [docs/adr/](docs/adr/).

## Desarrollo local

Requisitos: Node.js ≥ 24 y pnpm 12.29 (`npm i -g pnpm@12.29.0`).

```bash
pnpm install --frozen-lockfile
pnpm check          # lint + formato + tipos + tests + licencias de assets
pnpm test:e2e       # la web en un Chrome de verdad, con la CSP de producción
```

Modelos 3D (imprescindibles para las oficinas): coloca los zips de
Kenney en `vendor/kenney/` (ver [docs/assets.md](docs/assets.md)) y ejecuta:

```bash
pnpm assets:fetch   # verifica el SHA-256 de cada pack
pnpm assets:build   # genera apps/web/public/assets/kenney/
```

Para ver Myzum en local hace falta un token de siembra en `apps/worker/.dev.vars`
([local/README.md](local/README.md)). Después:

```bash
pnpm dev:worker                       # compila la web y arranca el Worker
pnpm seed examples/demo.myzum.yaml    # en otra terminal: carga la página de ejemplo
```

La página de ejemplo está en <http://localhost:8787/p/ada-demo>. Para entrar en las oficinas en
3D hacen falta los modelos (arriba); sin ellos, Myzum ofrece el modo texto. `pnpm seed` sin argumentos
carga tus propias configs de `local/`.

## Publicar tu portfolio (gratis)

Con una cuenta gratuita de Cloudflare, sin base de datos ni tarjeta
([ADR 0027](docs/adr/0027-sitio-personal-sin-base-de-datos.md)):

```bash
cp examples/demo.myzum.yaml local/mi-portfolio.myzum.yaml   # y pon tus proyectos
pnpm assets:build                                           # modelos 3D, solo la primera vez
pnpm site:login                                             # tu sesión de Cloudflare (sin navegador en el equipo: añade --device)
pnpm site:deploy                                            # enseña qué se publica y pregunta
```

Si prefieres hacerlo con clics, abre el editor sobre ese mismo archivo. Cambias los edificios, los
personajes, los colores y el CV con la ciudad delante, y guardas:

```bash
pnpm build:web
node tools/site/src/edit.ts        # y abre http://localhost:8788
```

Solo escucha en el equipo donde lo lanzas. Desde otro, antes: `ssh -L 8788:127.0.0.1:8788
usuario@equipo` (ADR 0032).

Para no volver a usar comandos, déjalo como servicio: el editor siempre abierto, con un botón
**Publicar** que te enseña antes todo lo que saldrá, y las mejoras de Myzum puestas solas en tu web
cuando han pasado la CI ([ADR 0033](docs/adr/0033-actualizacion-automatica.md)). Una sola vez:

```bash
node tools/site/src/auto.ts --install     # con tu usuario; te dice la orden que falta, como root
```

Para que el proyector enseñe tu CV, deja el PDF como `local/mi-portfolio.cv.pdf` (necesita
`poppler-utils`). Será público: si lleva tu correo o tu teléfono, `site:deploy` te avisa.

Si la cuenta es nueva, entra antes una vez en Cloudflare → Workers & Pages para que te dé tu
subdominio. Queda en `https://myzum-portfolio.<tu-subdominio>.workers.dev`. Para cambiar algo, edita el archivo y
repite `pnpm site:deploy`. Con `pnpm site:deploy --dry-run` se comprueba todo sin subir nada.

## Poner en marcha la plataforma

Con el servicio de arriba, abre <http://localhost:8788/plataforma>. Son dos botones: uno crea la base de
datos y el Worker en tu cuenta de Cloudflare, y el otro te lleva a GitHub con la App ya rellena. Las claves
pasan de GitHub a Cloudflare sin tocar el disco ([ADR 0038](docs/adr/0038-puesta-en-marcha.md)). Ahí mismo
eliges quién puede crear su ciudad.

Queda en `https://myzum.<tu-subdominio>.workers.dev`. Tu portfolio sigue donde estaba.

## Seguridad y privacidad

Son parte del producto, no un añadido:

- **Aislamiento entre usuarios por diseño**: un Durable Object por página; la API del dueño
  nunca acepta un identificador de página del cliente.
- **Redacción en el servidor con listas blancas**: el navegador nunca recibe lo que su modo
  no permite. Los tests de canarios lo comprueban.
- **Simulación sin side channels**: el servidor no genera ni temporiza eventos simulados.
- **Mínimo privilegio**: la GitHub App es de solo lectura y **no puede leer tu código**
  (sin `Contents: read`).
- **Datos mínimos**: no se guardan emails ni archivos de los commits, ni IP, ubicación o
  user-agent de los visitantes.
- **Web endurecida**: CSP estricta con Trusted Types, sin `innerHTML`; cookies
  `__Host-` httpOnly, Secure y SameSite; protección CSRF.
- **Cadena de suministro**: pnpm con espera mínima de 7 días y builds en lista blanca,
  Actions fijadas por SHA, gitleaks, CodeQL, zizmor, Dependabot y Scorecard.

Más detalle en [SECURITY.md](SECURITY.md) y [THREAT_MODEL.md](THREAT_MODEL.md).

Este proyecto se desarrolla en un contenedor aislado.

## Documentación

- [docs/](docs/): decisiones, hoja de ruta, deuda técnica, assets y límites del plan gratuito.
- [CONTRIBUTING.md](CONTRIBUTING.md) · [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
- [CREDITS.md](CREDITS.md) · [ASSETS_LICENSES.md](ASSETS_LICENSES.md)

## Licencia y marca

El código y la documentación están bajo licencia [MIT](LICENSE) © 2026 Javier Conde.

**El nombre "Myzum", el logo y el icono (`assets/brand/`) no están cubiertos por la licencia
MIT**: son una marca reservada. Puedes usarlos sin modificar para referirte al proyecto,
pero no para productos derivados ni para presentar una instancia como la oficial. Ver
[TRADEMARK.md](TRADEMARK.md).

Modelos 3D de [Kenney](https://www.kenney.nl) (CC0).
