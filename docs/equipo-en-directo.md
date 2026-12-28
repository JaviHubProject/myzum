# Tu equipo de agentes, en directo

Si trabajas con Claude Code, cada agente puede ser un personaje de la oficina de ese proyecto: se le ve en su mesa, con
qué está haciendo, y en rojo si se atasca o espera un permiso. Decisión y límites: [ADR 0045](adr/0045-equipo-de-agentes-en-directo.md).

## Qué sale de tu ordenador

El puesto, un identificador del encargo, la clase de tarea (pensar, leer, escribir, ejecutar, buscar o repartir) y cómo
va. **Nunca** lo que le pides, lo que contesta, el código, las órdenes, las rutas ni los errores.

## Ponerlo en marcha

1. **En tu Myzum:** Editar → tu edificio → Oficina → «Poner a mi equipo en la oficina», y guarda.
2. **En una terminal del ordenador donde usas Claude Code, dentro de la carpeta del proyecto:**

   ```bash
   node .claude/hooks/equipo.ts conectar https://tu-myzum/p/tu-ciudad
   ```

   Enseña una huella. La llave se queda en ese ordenador, en `~/.config/myzum/equipo.json`. Con `--titulos` se manda
   también el título corto de cada encargo.

3. **En tu Myzum:** pega la huella en «Huella de tu equipo» y pulsa Conectar.

En este repositorio los hooks ya están en `.claude/settings.json`. En otro proyecto, copia allí ese bloque `hooks` y
cambia la ruta del script por la de tu copia de Myzum.

## Emparejar personajes

En cada personaje hay un campo, «Agente de IA al que representa»: es el nombre del agente en `.claude/agents/`. La
sesión principal es `jefe`. Con dos personajes del mismo puesto, dos encargos a la vez se ven por separado.

## Dejar de contarlo

Anula la llave en el editor. En el ordenador: `node .claude/hooks/equipo.ts desconectar`.

## Sesiones en la nube

Solo pueden avisar si la red de esa sesión permite la dirección de tu Myzum, y cada una necesita conectarse con su
propia huella.
