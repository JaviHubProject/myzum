# Plan de M7b: tu equipo de agentes, en directo dentro de la oficina

- **Estado:** aprobado por el Director el 2026-12-28, en el chat (gate 1).
- **Pedido por:** el Director, 2026-12-28.
- **Se verá así:** lanzas un encargo en Claude Code y, en la oficina de ese proyecto, el personaje del subagente va
  a su mesa y dice qué hace. Si se atasca, se le ve.

## Qué entra

| PR  | Qué incluye                                                                                                                                 | Sensible |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| 1   | **Llave del equipo.** En el editor se crea o se anula una llave por edificio. Solo sirve para contar qué hacen sus agentes                  | Sí       |
| 2   | **Recibir y repartir.** `POST /api/equipo`, con lista cerrada de campos, tope de frecuencia y difusión en directo a quien tenga código      | Sí       |
| 3   | **La oficina lo representa.** Cada personaje se empareja con un puesto (Jefe, desarrollador, qa, revisor). Va a su mesa, bocadillo y estado | No       |
| 4   | **El aviso desde Claude Code.** Un script pequeño para los hooks, sin dependencias, y cómo ponerlo                                          | Sí       |

## Qué se cuenta, y nada más

- Qué puesto es (`agent_type`) y un identificador al azar de ese encargo.
- Qué clase de cosa hace, de una lista cerrada: leyendo, escribiendo código, ejecutando, buscando o esperando.
- Cómo va: empieza, sigue, termina, con problemas o pide permiso.
- Si el Director lo activa para ese edificio, el título corto del encargo.

**Nunca:** el prompt, la respuesta, las órdenes, el código, los nombres de archivo ni los errores. Claude Code se lo da
todo al hook, así que **el recorte se hace en el equipo del Director, antes de enviar**, y el servidor rechaza cualquier
campo de más.

## Decisiones propuestas

1. **Hook de tipo script y no HTTP:** el HTTP envía el aviso entero, con las órdenes y el código dentro.
2. **La llave** es de 256 bits, se enseña una vez y se guarda su SHA-256 (como los códigos, ADR 0035). Vive en una
   variable de entorno del Director, nunca en el repo.
3. **Quién lo ve:** solo quien tenga un código. Sin él, la oficina sigue con la simulación.
4. **Si Myzum no responde, no se nota:** el aviso no espera ni bloquea a Claude Code.
5. **Nada de historial:** solo el estado de ahora, que caduca a los diez minutos sin noticias.

## Zonas de control que necesita

`THREAT_MODEL.md` y `.claude/settings.json` (declarar los hooks en este repo, PR 4). Nada más.

## Criterio de terminado

Un encargo real a `revisor-seguridad` se ve en la oficina de Myzum desde que empieza hasta que acaba, y un canario en el
prompt, en una orden y en un nombre de archivo no aparece en nada de lo que sale del equipo.

## Riesgos

- **Límite gratuito:** cada herramienta usada sería un aviso. Se agrupan: como mucho uno cada diez segundos por agente.
- **Las sesiones en la nube** solo podrán avisar si su red permite el dominio de Myzum. Lo decide el Director.
