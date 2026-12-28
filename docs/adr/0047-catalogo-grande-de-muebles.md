# ADR 0047: Catálogo grande de muebles y personajes

- **Estado:** Aceptada. Amplía los ADR 0029 y 0044.
- **Fecha:** 2026-12-29

## Contexto

El Director pide mucho más donde elegir al montar cada sala, y más personajes. Había 36 muebles y 6 personajes.

## Decisión

1. **135 muebles en 12 categorías y 18 personajes.** Los modelos salen de los mismos paquetes CC0 de Kenney, ya fijados
   por su hash. Lo que Kenney no tiene (mesa de hologramas, brazo robótico, futbolín, oso, libélula…) se dibuja por código.
2. **Dos archivos de modelos.** `furniture.glb` lleva lo de serie; `catalogue.glb`, el resto, y solo se pide si alguna
   sala lo usa. Quien visita una oficina de serie no descarga ni un byte más.
3. **Una foto de cada pieza,** hecha en el navegador con el mismo motor: no hay imágenes que mantener ni licencias nuevas.
   Se hacen de una en una y solo las de la categoría que se mira.
4. **Buscador** sin tildes ni mayúsculas, por nombre o categoría, en los dos idiomas.
5. **Se descansa en más sitios:** los agentes parados se sientan en los sofás y sillones que se pongan.
6. **Las oficinas se descargan al entrar en la primera,** y el panel de muebles al abrir una sala. Así el catálogo no
   pesa en la portada ni en el editor.

## Consecuencias

- Sigue siendo una lista cerrada: en la config solo va el nombre de la pieza (ADR 0044).
- Hasta 36 muebles por sala, antes 24.
- Se dejan fuera los personajes de Kenney con armas y los que recuerdan a alguien conocido.
- Cada personaje pesa unos 85 KB y solo se descargan los que hay en la oficina.
