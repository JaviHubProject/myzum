# ADR 0048: Departamentos y recorrido reales de cada proyecto

- **Estado:** Aceptada. Concreta los ADR 0007, 0011, 0041 y 0042.
- **Fecha:** 2026-12-29

## Contexto

El Director no veía en el edificio de Myzum ni las partes de verdad del proyecto ni por dónde iba cada cambio: todos los
workflows contaban como «un build» y movían a los mismos personajes.

## Decisión

1. **Cada aviso dice qué etapa es** (construir, pruebas, análisis de seguridad, desplegar, documentación o
   mantenimiento). Se deduce en el servidor, del nombre del workflow.
2. **La etapa va con los permisos que ya había:** solo sale si el dueño enseña ramas y workflows. Un workflow que
   analiza la seguridad no se cuenta, ni con otro nombre, si no enseña también la seguridad: antes salía «CodeQL» con
   solo el permiso de workflows. El modo seguro no conoce la etapa.
3. **El recorrido se rehace en el navegador** con los avisos que ya llegan: se juntan por commit y cada paso va a la sala
   de su etapa. En el dibujo, esa sala se enciende, trabaja su gente y le llega un paquete; al lado está todo escrito.
4. **Quien entra ve también los pasos de los últimos cambios:** hasta 12 avisos por proyecto, en vez de solo el último.
5. **Los departamentos se proponen a partir del repo.** De uno público, por el nombre de sus carpetas principales. De uno
   privado no se pide nada: siguen saliendo de sus lenguajes (ADR 0042). Si uno público pasa a privado, sus salas
   vuelven al nombre de su tipo cuando su dueño trae de nuevo sus datos.
6. **Seis tipos de sala más:** pruebas, infraestructura, móvil, diseño, documentación e IA.
7. **Una oficina ya tocada no se cambia sola:** se ofrece un botón, dice qué salas pondría y se puede deshacer.

## Consecuencias

- La GitHub App sigue sin permiso `Contents`. Las carpetas de un repo público las ve cualquiera sin identificarse.
- La regla de no guardar listas de archivos sigue en pie: la lista se lee, se compara con cómo se suele llamar cada parte
  y se tira. Solo se guardan hasta ocho nombres de partes, que acaban siendo nombres de sala que su dueño puede cambiar.
- Se miran las carpetas de los tres repos públicos con actividad más reciente al entrar, y de cualquier otro público al construir
  su edificio: así una entrada no pasa de las 50 consultas del plan gratuito, tampoco si GitHub las
  rechaza todas, y hay un test que lo comprueba.
- Un workflow con un nombre raro cae en «construir». Es una suposición por el nombre, no un dato.
- Se veía el camino por workflows, no por trabajos dentro de cada uno: lo añade el [ADR 0049](0049-trabajos-de-cada-workflow.md).
