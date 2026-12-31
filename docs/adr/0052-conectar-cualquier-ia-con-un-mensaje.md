# ADR 0052: Conectar cualquier IA con un mensaje

- **Estado:** Aceptada. Cambia el punto 3 del ADR 0045 y amplía el 0051.
- **Fecha:** 2026-12-31
- **Amenazas:** T62 a T66, T71 a T73.

## Contexto

Conectar un equipo pedía copiar un script del repo de Myzum, ejecutar una orden y pegar una huella. Fuera de este repo no
funcionaba, y solo valía para Claude Code. El Director pidió que sea fácil, que sirva para otras IA, a elegir en cada
proyecto, y que la oficina que propongan se coloque sola.

## Decisión

1. **Un desplegable por edificio** con Claude Code, Codex, Cursor, Gemini CLI y GitHub Copilot CLI: todas ejecutan una
   orden en cada paso y le dan un JSON. Un solo script las entiende. Con cualquier otra se copia y se pega (ADR 0051).
2. **Se conecta pegando un mensaje en la IA.** Dice qué se instala, qué sale y qué no, y separa descargar de ejecutar
   para que se pueda leer antes. El archivo que sirve Myzum es el del repo sin los tipos, sin minificar.
3. **Un código en vez de una huella.** 256 bits, un solo uso, quince minutos y un edificio. La llave sigue naciendo en
   el equipo de quien trabaja, que con el código solo entrega su SHA-256. Se borra al usarlo, en la misma orden que lo
   lee: dos a la vez no entran.
4. **Los hooks van en los ajustes de usuario de la IA,** no en el proyecto: si fueran en el repo, los ejecutaría
   cualquiera que lo clonase. Se añaden sin tocar lo demás; si el archivo no se entiende, no se toca. En una carpeta sin
   conectar, el script acaba sin hacer nada.
5. **La propuesta se guarda aparte y no publica nada.** El servidor copia solo los campos conocidos. Si su dueño está
   esperando en esa pantalla, se coloca en el borrador, con Deshacer; si no, le espera un botón. Publicar es guardar.
6. **Sin hacer esperar a la IA.** Las que esperan a que acabe el hook siguen en cuanto se ha decidido qué contar: lo
   manda otro proceso, que recibe la llave por su entrada y no en la orden.

## Alternativas descartadas

- **Un plugin de Claude Code o un paquete de npm:** solo sirve a una IA, o añade otra cuenta que proteger.
- **Un servidor MCP:** la IA tendría que acordarse de avisar, y gastaría contexto en cada paso.
- **Hooks HTTP:** mandan el aviso entero, con órdenes y código.

## Consecuencias

- Quien conecta ejecuta un archivo que sirve su Myzum. Es la misma confianza que ya le da al abrirlo, pero en su equipo:
  una instancia ajena o tomada por otro podría servir otra cosa. Por eso se puede leer antes y no se actualiza solo: cambia
  al conectar otra carpeta, con lo que se haya descargado entonces.
- Codex pide aprobar los hooks nuevos con `/hooks`. Cursor no dice cuál de dos subagentes del mismo tipo ha acabado.
- Los hooks llaman a `node` por su nombre. En Windows, una IA que use `cmd.exe` buscaría antes un `node.exe` en la
  carpeta abierta, como con cualquier otra orden: no abras con tu IA un repo en el que no confíes.
- Una llave robada puede dejar propuestas, cinco por minuto como mucho, y ninguna se ve sin que su dueño la guarde. Al
  anularla se borran.
- Los formatos de cada IA cambian: si una deja de avisar, su adaptador está en `translate()` y `HOOKS`.
