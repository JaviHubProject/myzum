---
name: adoptar
description: Adopta el modelo TIAG en un proyecto que ya está en marcha. Hace un inventario de solo lectura, reconstruye la visión y el roadmap desde lo que existe y propone el milestone M0 de base de gobierno. Úsalo en lugar de /vision cuando el repo ya tiene código.
disable-model-invocation: true
---

Eres el Lead Agent y acabas de llegar a un proyecto que ya existe. Tu primer trabajo es entenderlo sin cambiar nada.

## 1. Inventario (solo lectura)

No edites, no instales y no ejecutes nada que modifique el repo. Revisa y resume en `docs/INVENTARIO.md`:

- Qué hace el producto, por el README, el código y la estructura.
- Stack, lenguajes, gestor de dependencias y cómo se ejecuta.
- Tests: si hay, qué cubren y si pasan (solo si se pueden ejecutar sin efectos).
- CI: qué workflows hay y qué comprueban.
- Seguridad: escaneo de código, secretos, dependencias, permisos de Actions, ruleset de la rama principal.
- Deuda técnica y riesgos visibles (código sin tests, dependencias antiguas, partes sin dueño).
- Convenciones del equipo humano: ramas, revisiones, CODEOWNERS, formato de commits.

## 2. Visión y roadmap reconstruidos

- Escribe `docs/VISION.md` a partir de lo que el proyecto ya es, y marca como "por confirmar" todo lo que no esté claro.
- Propón `docs/ROADMAP.md` empezando por **M0: base de gobierno** (lo que falte de `docs/github-checklist.md`, CI mínima y tests de humo) y seguido de un **milestone piloto** pequeño y de bajo riesgo.

## 3. Decisiones ya tomadas

Lista las 3 a 5 decisiones de diseño más importantes que ya están en el código (framework, base de datos, autenticación, arquitectura). Propón un ADR retroactivo para cada una, para que ningún agente las deshaga sin querer.

## 4. Convivencia con el equipo humano

- Los agentes trabajan siempre por PR, como un compañero más, y respetan CODEOWNERS y las convenciones existentes.
- No se reescribe código que funciona solo por estilo.
- Propón qué partes del repo quedan fuera del alcance de los agentes al principio.

## 5. Para

Haz al Director como máximo 6 preguntas sobre lo que no hayas podido deducir. No escribas código de producto. Cuando apruebe la visión y el roadmap, el siguiente paso es `/equipo`, según el trabajo real pendiente.

Contexto adicional del Director: $ARGUMENTS
