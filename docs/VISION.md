# Visión

<!-- Reconstruida por el Jefe con /adoptar a partir del README, CLAUDE.md y el código
(2026-12-17). Lo marcado "por confirmar" lo decide el Director. -->

## Problema

Un portfolio técnico enseña capturas y textos, pero no **cómo funciona un proyecto por
dentro ni que está vivo**. Quien busca trabajo, y en especial en DevSecOps, no tiene
forma de mostrar en directo su CI, sus despliegues y sus alertas sin exponer datos
sensibles. Es para desarrolladores que quieren enseñar su trabajo real, empezando por el
autor.

## Qué es (en una frase)

Un portfolio en tiempo real, open source y gratuito de alojar, donde cada proyecto es una
oficina 3D isométrica cuyos agentes reaccionan a los eventos reales de GitHub, con tres
modos de visita (completo, seguro y simulación) que decide y redacta el servidor.

**Y es una red, no un archivo** (decisión del Director, 2026-12-22): cada persona entra con su
cuenta, edita su ciudad desde la web y visita las de los demás. El sitio personal que se despliega
con un comando (ADR 0027) se mantiene para quien solo quiera su página.

## Imprescindible en la primera versión (MVP)

- Login con GitHub y GitHub App de solo lectura, sin `Contents`.
- Página pública por usuario con el hub de tarjetas y los tres modos de visita, con un
  distintivo siempre visible del modo.
- Una oficina en 3D (preset web-app) y un modo texto accesible.
- Webhooks de la GitHub App con agentes en directo por WebSockets.
- Recepción básica de visitantes anónimos con emotes predefinidos, sin chat.
- Seguridad demostrable: aislamiento por página, redacción en servidor con canarios, CSP
  con Trusted Types y cadena de suministro endurecida.

## Fuera de alcance (por ahora)

- Fase 1.5: nombres de visitante. El editor, la importación, la exportación y el borrado de
  cuenta pasan a M6a.
- Fases 2 a 4: más presets y conectores (por confirmar el detalle).
- Chat entre visitantes, analítica de visitas y cualquier dato de IP, ubicación o
  user-agent.

## Restricciones

- **Coste:** 0 €. Todo cabe en el plan Free de Cloudflare Workers (límites en
  `docs/limites-plan-gratuito.md`); las visitas no escriben en D1.
- **Hosting:** Cloudflare Workers, Durable Objects (SQLite), D1 y static assets. Debe
  poder autoalojarse sustituyendo la marca por config.
- **Privacidad y datos sensibles:** se minimiza al recibir (sin emails, archivos, diffs ni
  código); al repo solo se accede con tokens de instalación de corta vida; los proyectos
  reales del autor nunca entran en el repo.
- **Licencia:** código MIT; nombre, logo e icono reservados (`TRADEMARK.md`). Assets solo
  CC0 o equivalentes.
- **Plazos:** sin fecha objetivo.
- **Dominio:** `*.workers.dev` hasta el MVP.

## Cómo sabremos que está terminado

- El MVP de arriba funciona desplegado en `*.workers.dev` dentro del plan Free.
- Cada amenaza del `THREAT_MODEL.md` asignada al MVP tiene su test, validado con
  mutación.
- Presupuesto de rendimiento cumplido y releases con SBOM y procedencia SLSA (M8).
- La página del autor muestra sus proyectos reales en los tres modos (por confirmar si es
  el criterio de lanzamiento).
