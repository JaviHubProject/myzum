# ADR 0017: Adopción del Modelo TIAG y permisos de los agentes

- **Estado:** Aceptada
- **Fecha:** 2026-12-17
- **Hito:** M3 (en pausa durante la adopción)

## Contexto

Myzum se desarrolla con Claude Code. Adoptamos el Modelo TIAG (Team IAGents):

- **Director:** Chito, que aprueba y ordena cada fusión.
- **Jefe:** la sesión principal.
- **Equipo:** subagentes en `.claude/agents/`.
- **Auditor externo:** otra IA en una sesión aparte.

El kit trae `.claude/settings.json` con acciones que se deniegan a los agentes. Dos de sus
reglas no encajaban con este repo:

- **`gh pr merge` estaba en `deny`.** CLAUDE.md permite fusionar cuando Chito lo pide
  explícitamente, y la skill `/ejecutar-hito` también ("cuando el Director diga
  "fusiona", hazlo"). Con `deny`, esas órdenes no se pueden cumplir y la tentación es
  sortear la regla, por ejemplo con `gh api` o desactivando el archivo.
- **Las reglas `Read` solo cubrían la raíz.** Nuestros secretos de desarrollo están en
  `apps/worker/.dev.vars`, y `Read(./.env.*)` habría bloqueado también los
  `.example`, que no son secretos.

## Decisión

- **Copia del kit:** se copian `.claude/` y las plantillas de `docs/` sin sobrescribir
  nada. CLAUDE.md fusiona los papeles y las paradas de TIAG con las reglas que ya había,
  y en caso de conflicto mandan las del repo.
- **`gh pr merge` pasa de `deny` a `ask`.** Fusionar exige dos cosas a la vez: que Chito
  lo pida en un mensaje suyo (regla de CLAUDE.md) y que lo confirme en el diálogo de
  permisos (regla del harness). Es más seguro que el estado anterior a TIAG, en el que
  solo lo frenaba el texto de CLAUDE.md: una instrucción inyectada en un archivo, un
  issue o la salida de una herramienta ya no basta para fusionar, porque hace falta un
  clic humano. Y es más honesto que `deny`, que se saltaría con la primera orden legítima
  de fusionar.
- **Lectura de secretos locales denegada a cualquier profundidad:**
  `Read(**/.dev.vars)`, `Read(**/.env)` y `Read(**/.env.local)`, además de
  `Read(./secrets/**)`. Los `.dev.vars.example` y `.env.example` siguen siendo legibles.

## Alternativas consideradas

- **Mantener `gh pr merge` en `deny` y que Chito fusione siempre desde la web:** es más
  restrictivo, pero rompe el flujo aprobado de "fusiona el #N" y no protege más, porque
  `deny` sobre un comando concreto no impide otras vías como `gh api .../merge`.
- **`Read(./.env.*)` como en el kit:** bloquearía también `.env.example` y seguiría sin
  cubrir `apps/worker/`.

## Consecuencias

- **Lo que impone de verdad que "solo el Director fusiona" es el ruleset de GitHub**
  (`docs/github-checklist.md`, milestone M0), no este archivo. `settings.json` es una
  barrera del cliente.
- **Límite de las reglas `Read`:** solo afectan a la herramienta de lectura de archivos.
  No impiden un `cat`, `grep` o `node -e` por Bash, ni que un script cargue el archivo.
  Son una red contra lecturas accidentales, no un control de acceso.
- **La protección de fondo** es que los secretos de desarrollo (`DEV_SEED_TOKEN`) son
  locales, se generan en cada máquina y no valen nada fuera de este CT: la ruta que los
  usa solo existe en el punto de entrada de desarrollo (ADR 0016) y solo habla con
  `localhost`. Los secretos de producción van con `wrangler secret put` y nunca están en
  el disco del repo (regla 8 de CLAUDE.md).
- **El ADR de proyecciones por modo de M3** pasa a ser el 0018.

## Cómo se comprueba

- `.claude/settings.json` está versionado: cualquier cambio de permisos pasa por un PR.
- **Comprobación manual en una sesión nueva:** Claude Code lee los ajustes del proyecto
  al arrancar la sesión. Con `x/.dev.vars`, `x/.env.local` y `x/.dev.vars.example`
  ficticios, la herramienta de lectura debe denegar los dos primeros y leer el tercero; y
  `gh pr merge` debe pedir confirmación. En la sesión que hizo la adopción todavía se
  podían leer, porque esa sesión arrancó antes de que existiera el archivo.
- El ruleset de la rama principal se verifica en M0.
