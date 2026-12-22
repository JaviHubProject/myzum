# Prototipos

Referencia de diseño y comportamiento. No es código para copiar: usa `importmap` a un CDN,
Google Fonts y estilos en línea, que la CSP de Myzum no permite (ADR 0010).

## `myzum/`

Lobby con dos vistas, seis oficinas y un solo zoom. Datos ficticios. Para verlo, desde la
raíz del repo: `python3 -m http.server 8000 -d prototipos/myzum` y abre
`http://localhost:8000`.

- `ciudad.js`: el distrito. Una torre por proyecto entre muelles, con tren, barcos y gente.
- `tarjetas.js`: el anillo de tarjetas en CSS 3D. Gira solo y retoma el giro al soltarlo.
- `oficina.js`: la oficina, sus agentes y los guiones de cada evento.
- `app.js`: cámara, entrada, modos de visita e interfaz. `datos.js`: los proyectos.

Qué copiar como comportamiento:

- **Entrar en una torre la abre:** un plano de corte baja planta a planta con la azotea
  encima hasta dejar la oficina al aire, y las torres vecinas bajan para no tapar.
- **Una sola cámara:** el zoom interpola la distancia (en logaritmo), el ángulo y el campo de
  visión, de 22° en la ciudad a 9° en la oficina, que ya se ve isométrica.
- **Geometría estática fusionada** en una malla por oficina y por torre. Los reflejos del
  agua son las mismas mallas en espejo, sin otro render.
- **El estado del repo se ve desde fuera:** la banda de luz de la azotea y la etiqueta.
- **Los guiones de los agentes** son funciones asíncronas sobre un reloj propio, no
  `setTimeout`: se pueden pausar y probar paso a paso.
- **Modos de visita:** en seguro, ni alertas, ni autores, ni nombres de build. Aquí lo
  filtra el navegador porque es una maqueta; en Myzum lo decide el servidor (ADR 0002).
- **Hito de TIAG:** el equipo se para en la Plan Gate y en la Merge Gate hasta que decide
  el Director.
