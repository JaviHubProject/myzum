# ADR 0024: lobby con dos vistas y Three.js para la ciudad y las oficinas

- **Estado:** Propuesta. Se acepta al fusionar el plan de M4a
- **Fecha:** 2026-12-22
- **Hito:** M4a

## Contexto

El diseño inicial tenía un hub de tarjetas en CSS 3D y oficinas en Three.js. La idea que da
nombre a Myzum, "my zoom", se entiende mejor si se llega a la oficina sin cortes. El
Director quiere las dos cosas: las tarjetas y un distrito en el que cada proyecto es un
edificio al que se entra.

## Decisión

- El lobby tiene **dos vistas** que elige el visitante, y se recuerda su elección:
  - **Ciudad** (Three.js): una torre por proyecto. Al elegirla, se abre planta a planta y el
    zoom acaba en su oficina.
  - **Tarjetas** (CSS 3D): el anillo de tarjetas. Al entrar, se abre la misma oficina.
- Una sola escena y una sola cámara en perspectiva, que estrecha el campo de visión al
  acercarse en vez de cambiar a una ortográfica: se ve isométrica y no hay salto.
- La torre se genera con código a partir del proyecto (diseño, color, nombre y estado). No
  hay modelos de edificios que descargar ni licencias que registrar.
- Textos, paneles, navegación y el **modo texto** son DOM, con `h()` y `textContent`. Lo
  que importa se puede leer y usar sin WebGL.
- Three.js se carga con importación dinámica después del primer pintado. Con la vista de
  tarjetas no se descarga hasta entrar en una oficina.
- Los modelos se sirven como `.glb` desde el propio origen (`pnpm assets:build`). Nunca como
  glTF con buffers en `data:`: GLTFLoader los pide con `fetch()` y `connect-src` los
  bloquea. Ya ocurrió con el prototipo anterior.

## Alternativas descartadas

- **Solo tarjetas:** pesa menos, pero corta el zoom y se parece a cualquier portfolio.
- **Solo ciudad:** obliga a todos a descargar Three.js y es peor en equipos modestos.
- **Pixi o canvas 2D con sprites:** habría que renderizar cada personaje y animación desde
  cada ángulo, y se pierde el giro.

## Consecuencias

- Hay que mantener dos vistas del lobby. Comparten datos, estado y oficina; solo cambia
  cómo se elige el proyecto.
- El número de torres depende del usuario: el distrito necesita un reparto de parcelas que
  aguante de 1 a 50 proyectos (el máximo del esquema). El prototipo solo resuelve seis.

## Cómo se comprueba

- Test que falla si aparece un `data:application/` en los assets servidos.
- Test en navegador que abre las dos vistas y una oficina con la CSP de producción y espera
  cero eventos `securitypolicyviolation`.
- Test de propiedades del reparto de parcelas: de 1 a 50 torres sin solaparse.
- Presupuesto de tamaño en la CI.
