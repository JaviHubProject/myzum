# Registro de decisiones de arquitectura (ADR)

Cada ADR recoge una decisión relevante de arquitectura o seguridad: contexto, decisión,
alternativas y consecuencias. Para añadir una, copia [0000-plantilla.md](0000-plantilla.md)
con el siguiente número libre. Las decisiones no se borran: si cambian, se marcan como
sustituidas por la nueva.

| ADR                                                              | Decisión                                                                                |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| [0001](0001-durable-object-por-pagina.md)                        | Un Durable Object por página, con el pageId sacado de la sesión                         |
| [0002](0002-redaccion-en-servidor-con-lista-blanca.md)           | Redacción por modo en el servidor, con proyecciones de lista blanca                     |
| [0003](0003-minimizar-al-recibir.md)                             | Minimizar los datos al recibirlos                                                       |
| [0004](0004-token-de-enlace-en-el-fragmento.md)                  | Tokens de enlace en el fragmento de la URL, guardados como hash                         |
| [0005](0005-simulador-en-cliente.md)                             | El simulador se ejecuta solo en el navegador                                            |
| [0006](0006-websockets-con-hibernation.md)                       | Tiempo real con WebSockets y la Hibernation API                                         |
| [0007](0007-github-app-sin-contents-read.md)                     | La GitHub App no pide `Contents: read`                                                  |
| [0008](0008-cadena-de-suministro-pnpm.md)                        | Endurecimiento de la cadena de suministro con pnpm 12                                   |
| [0009](0009-meshopt-en-vez-de-draco.md)                          | meshopt y WebP en vez de Draco                                                          |
| [0010](0010-csp-y-trusted-types.md)                              | CSP estricta con Trusted Types y sin sumideros de HTML                                  |
| [0011](0011-webhooks-extraccion-y-cpu.md)                        | Webhooks: extraer la lista blanca antes de validar, en 10 ms de CPU                     |
| [0012](0012-marca-reservada-fuera-de-mit.md)                     | Código MIT y marca reservada                                                            |
| [0013](0013-codeql-excepcion-por-archivo.md)                     | Excepción de CodeQL como alerta descartada, sin excluir reglas ni rutas                 |
| [0014](0014-lista-blanca-de-host.md)                             | Lista blanca de Host con 421 antes de cualquier ruta                                    |
| [0015](0015-pagina-publica-lista-blanca-y-cache.md)              | Página pública: lista blanca en el DO, caché privada y modo decidido por el servidor    |
| [0016](0016-siembra-local-con-punto-de-entrada-de-desarrollo.md) | Siembra local con un punto de entrada solo de desarrollo                                |
| [0017](0017-adopcion-de-tiag.md)                                 | Adopción del Modelo TIAG y permisos de los agentes                                      |
| [0024](0024-threejs-para-lobby-y-oficinas.md)                    | Lobby con dos vistas y Three.js para la ciudad y las oficinas (0018 a 0023, reservados) |
| [0025](0025-html-por-el-worker-y-assets-directos.md)             | El HTML sale del Worker, con la CSP; `/assets/*`, directo y gratis                      |
| [0026](0026-enlaces-y-tecnologias.md)                            | Enlaces externos y tecnologías: solo https, tipos cerrados y texto puesto por Myzum     |
| [0028](0028-entrar-con-github-y-sesiones.md)                     | Entrar con GitHub: PKCE, sesión en cookie y solo con invitación                         |
| [0027](0027-sitio-personal-sin-base-de-datos.md)                 | Sitio personal: páginas ya proyectadas, sin D1, Durable Objects ni escrituras           |
| [0029](0029-aspecto-de-lista-cerrada.md)                         | Aspecto de torres y agentes: listas cerradas, sin subir nada                            |
| [0030](0030-la-pagina-de-quien-esta-dentro.md)                   | La página de quien está dentro: sin ids en la petición y con revisión al guardar        |
| [0031](0031-ciudad-en-anillos-y-cv.md)                           | Ciudad en anillos y CV en el proyector central                                          |
| [0032](0032-editor-en-tu-equipo.md)                              | Editor en tu equipo, solo en `localhost`                                                |
| [0033](0033-actualizacion-automatica.md)                         | La web se actualiza sola desde `main`, con la CI en verde                               |
| [0034](0034-eventos-reales-por-webhook.md)                       | Eventos reales de GitHub solo por webhook, sin clave privada                            |
| [0035](0035-codigos-de-invitado-y-directo.md)                    | Los eventos reales, solo con un código que da el dueño                                  |
| [0036](0036-cv-en-pdf-en-la-plataforma.md)                       | El CV en PDF, convertido en el navegador de su dueño                                    |
| [0037](0037-vecinos-y-moderacion.md)                             | Vecinos: salir en Explorar es una decisión, y quien opera puede moderar                 |
| [0038](0038-puesta-en-marcha.md)                                 | Poner en marcha la plataforma con dos botones                                           |
| [0039](0039-construir-desde-github.md)                           | Construir la ciudad desde tus repos públicos                                            |
| [0040](0040-lista-de-repos-al-entrar.md)                         | La lista de repos se lee al entrar, y lo que editas no se pierde                        |
| [0041](0041-oficina-a-medida.md)                                 | La oficina se monta con las salas de cada proyecto                                      |
| [0042](0042-datos-de-los-repos-conectados.md)                    | Rellenar un edificio con los datos de su repo                                           |
| [0043](0043-mas-edificios-y-accesorios.md)                       | Más formas de edificio y accesorios que se combinan                                     |
| [0044](0044-muebles-a-mano.md)                                   | Los muebles de cada sala se colocan a mano                                              |
| [0045](0045-equipo-de-agentes-en-directo.md)                     | El equipo de agentes de IA, en directo en la oficina                                    |
| [0046](0046-real-simulado-o-en-calma-por-edificio.md)            | Real, simulado o en calma, edificio a edificio                                          |
| [0047](0047-catalogo-grande-de-muebles.md)                       | Catálogo grande de muebles y personajes                                                 |
| [0048](0048-departamentos-y-recorrido-reales.md)                 | Departamentos y recorrido reales de cada proyecto                                       |
| [0049](0049-trabajos-de-cada-workflow.md)                        | Los trabajos dentro de cada workflow                                                    |
| [0050](0050-anadir-repos-privados.md)                            | Añadir un proyecto privado desde la lista                                               |
| [0051](0051-la-oficina-la-propone-tu-ia.md)                      | La oficina la propone tu IA                                                             |
| [0052](0052-conectar-cualquier-ia-con-un-mensaje.md)             | Conectar cualquier IA con un mensaje                                                    |
| [0053](0053-salas-como-departamentos.md)                         | Las salas son departamentos                                                             |
