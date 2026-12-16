# Política de seguridad

La seguridad, la privacidad y el aislamiento entre usuarios son parte del producto, no un
añadido. Gracias por ayudar a mantener Myzum seguro.

## Versiones soportadas

Hasta la versión 1.0 solo se corrigen fallos en la última versión publicada (`main`).

| Versión          | Soporte |
| ---------------- | ------- |
| última `0.x`     | ✅      |
| anteriores `0.x` | ❌      |

## Cómo reportar una vulnerabilidad

**No abras un issue público.** El canal principal es el formulario de reporte privado de
vulnerabilidades de GitHub:

**<https://github.com/JaviHubProject/myzum/security/advisories/new>**

(También se llega desde la pestaña _Security_ → _Report a vulnerability_ del repositorio.)
El reporte solo lo ven los mantenedores hasta que se publique el aviso. Incluye:

- Qué componente se ve afectado (worker, Durable Object, frontend, GitHub App, CI…).
- Pasos para reproducirlo, o una prueba de concepto mínima.
- Impacto que estimas (p. ej. "un visitante en modo seguro puede ver nombres de ramas").

### Plazos orientativos

| Paso                           | Plazo                       |
| ------------------------------ | --------------------------- |
| Acuse de recibo                | 3 días hábiles              |
| Evaluación inicial y severidad | 7 días hábiles              |
| Corrección de severidad alta   | 30 días                     |
| Divulgación coordinada         | tras publicar la corrección |

Se reconocerá tu aportación en el aviso de seguridad, salvo que prefieras el anonimato.

## Alcance

Especialmente interesantes:

- Fugas entre usuarios (leer o modificar datos de otra página Myzum).
- Datos que un modo no permite y que llegan al cliente (modo **seguro** o **simulación**),
  incluidos side channels de temporización.
- Saltarse la verificación HMAC de webhooks, replay de entregas o confusión de instalaciones
  de la GitHub App.
- Enlaces compartidos: adivinar, reutilizar tras revocación o caducidad, o escalar de modo.
- XSS, inyección en nombres de visitante, suplantación del dueño o de usuarios verificados.
- Fallos de sesión, CSRF u OAuth.
- Cadena de suministro: dependencias, GitHub Actions, assets.

Fuera de alcance: ataques de denegación de servicio volumétricos contra Cloudflare,
ingeniería social, y los límites del plan gratuito documentados en
[docs/limites-plan-gratuito.md](docs/limites-plan-gratuito.md).

## Puerto seguro

No emprenderemos acciones contra investigaciones de buena fe que respeten esta política,
no accedan a datos de otras personas más allá de lo imprescindible para demostrar el fallo
y no degraden el servicio. Si autoalojas tu propia instancia, prueba contra ella.

## Más información

- [THREAT_MODEL.md](THREAT_MODEL.md): amenazas, mitigaciones y riesgos residuales.
- [docs/adr/](docs/adr/): decisiones de arquitectura y seguridad con su porqué.
