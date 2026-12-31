# Tu equipo de agentes, en directo

Cada agente de IA con el que trabajas puede ser un personaje de la oficina de ese proyecto: se le ve en su mesa, con qué
está haciendo, y en rojo si se atasca o espera un permiso. Decisión y límites: [ADR 0045](adr/0045-equipo-de-agentes-en-directo.md)
y [ADR 0052](adr/0052-conectar-cualquier-ia-con-un-mensaje.md).

## Ponerlo en marcha

1. **En tu Myzum:** Editar → tu edificio → Oficina → «Conectar mi IA». Elige cuál usas en ese proyecto y copia el mensaje.
2. **En tu IA,** abierta en la carpeta del proyecto: pégalo. Te pedirá permiso para descargar y ejecutar un archivo.
3. **En tu Myzum:** no cierres la pantalla. La oficina que proponga se coloca sola. Cámbiala como quieras y guarda.

Valen Claude Code, Codex, Cursor, Gemini CLI y GitHub Copilot CLI, con Node 20 o posterior. Con otra, o en un chat normal,
elige «Otra»: propone la oficina copiando y pegando, pero no puede contar lo que hace en directo.

- **Codex** pide aprobar los avisos la primera vez: escribe `/hooks`.
- En una sesión que ya estaba abierta puede no notarse hasta la siguiente.

## Qué sale de tu ordenador

El puesto, un identificador del encargo, la clase de tarea (pensar, leer, escribir, ejecutar, buscar o repartir) y cómo
va. **Nunca** lo que le pides, lo que contesta, el código, las órdenes, las rutas ni los errores. Si al paso 2 del mensaje
se le añade `--titulos`, también el título corto de cada encargo.

## Qué queda en tu ordenador

- `~/.config/myzum/`: el script y la llave de cada carpeta conectada.
- Los ajustes de usuario de tu IA: una línea por cada momento en el que avisa.

## Emparejar personajes

En cada personaje hay un campo, «Agente de IA al que representa»: es el nombre de ese agente en tu IA. La sesión
principal es `jefe`. Con dos personajes del mismo puesto, dos encargos a la vez se ven por separado.

## Dejar de contarlo

En el editor, «Anular». En el ordenador, dentro de la carpeta del proyecto, y antes de borrar nada a mano:

```bash
node ~/.config/myzum/equipo.mjs desconectar
```

## Sesiones en la nube

Solo pueden avisar si la red de esa sesión permite la dirección de tu Myzum, y cada una necesita conectarse con su
propio mensaje.
