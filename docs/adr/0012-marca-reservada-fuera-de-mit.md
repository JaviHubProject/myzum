# ADR 0012: Código MIT y marca reservada

- **Estado:** Aceptada
- **Fecha:** 2026-12-16

## Contexto

Myzum es open source y cualquiera puede autoalojar su propia instancia. Si el nombre y el
logo también fueran MIT, una instancia ajena (o un fork con otro comportamiento de
privacidad) podría presentarse como la oficial. Las personas que la visitaran confiarían en
garantías ("el modo seguro no filtra datos") que esa instancia quizá no cumple. La
identidad visual es, en la práctica, una **señal de confianza**.

## Decisión

- El **código y la documentación** siguen bajo **MIT**.
- El nombre "Myzum", el logo y el icono (`assets/brand/`) quedan **reservados**:
  - `LICENSE` lleva un aviso que los excluye de MIT.
  - `TRADEMARK.md` define los usos permitidos (referirse al proyecto sin modificar la
    marca) y los prohibidos (productos derivados, instancias que se presenten como la
    oficial, marcas modificadas o confundibles).
- En `ASSETS_LICENSES.md` llevan el identificador `LicenseRef-Myzum-Trademark`.
  `assets:check` solo acepta esa etiqueta para rutas bajo `assets/brand/`. Si no, servir
  de comodín para colar assets con licencias restrictivas.

## Alternativas consideradas

- **Todo MIT**: es lo más simple, pero permite la suplantación descrita.
- **Licencia no libre para todo el repo**: rompería el objetivo open source y la
  posibilidad de autoalojar.

## Consecuencias

- Es el modelo habitual en proyectos open source con identidad propia (código libre,
  marca protegida).
- El despliegue debe permitir **sustituir el logo, el icono y el nombre por configuración**
  para que una instancia autoalojada cumpla `TRADEMARK.md` sin tocar el código (M8,
  documentación de autoalojamiento).
- El tema por defecto puede seguir mostrando la marca en la instancia oficial.
