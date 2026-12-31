# ADR 0053: Las salas son departamentos

- **Estado:** Aceptada. Cambia el punto 5 del ADR 0048 y el límite de los ADR 0051 y 0052.
- **Fecha:** 2026-12-31

## Contexto

Se proponía una sala por cada parte del proyecto: hasta ocho según las carpetas, o diez si lo pensaba una IA. En la
oficina de Myzum salían doce salas, casi todas vacías. El Director lo vio claro: tienen que ser como los departamentos
de una oficina, no cada cosa que tenga el proyecto.

## Decisión

1. **Una sala es un departamento:** junta lo que haría la misma gente. La web, la API y el acceso son Desarrollo.
2. **Seis como mucho en lo que se propone,** por las carpetas o por una IA, sin contar el comedor y la recepción. A mano
   se pueden seguir poniendo hasta doce salas en total.
3. **Según las carpetas salen de una lista cerrada:** Desarrollo, Calidad, Seguridad, Sistemas, Datos, Móvil y Diseño. Ya
   no se usa ni se guarda el nombre de ninguna carpeta.
4. **El mensaje para la IA lo explica así** y le pide que cada agente tenga su departamento.

## Consecuencias

- Se pierde detalle de cómo está hecho el proyecto. Para eso están la ficha y el recorrido de cada cambio.
- Las oficinas ya guardadas no cambian solas.
