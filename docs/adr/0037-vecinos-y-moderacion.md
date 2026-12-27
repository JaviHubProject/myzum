# ADR 0037: Vecinos: salir en Explorar es una decisión, y quien opera puede moderar

- **Estado:** Aceptada
- **Fecha:** 2026-12-27

## Contexto

Myzum es una red: se va de una ciudad a otra. Eso trae contenido de otras personas y, con él, la
obligación de poder retirarlo, de explicar qué se guarda y de que nadie agote la cuota gratuita de
todos.

## Decisión

1. **Salir en Explorar es voluntario** (`visitors.listed`) y por defecto no. En D1 se copian solo el
   nombre y el título que la ciudad ya enseña.
2. **Las favoritas se quedan en el navegador.** Myzum no sabe a quién sigue nadie.
3. **Denunciar es elegir un motivo de una lista.** Sin texto libre, que habría que moderar también, y
   sin guardar quién denuncia. Se cuenta por página, motivo y día, con un tope diario para toda la
   instancia, y se borra a los 90 días. Es la única escritura que puede hacer una visita (T35).
4. **Moderar** es de quien opera la instancia (`ADMIN_GITHUB_IDS`). Retirar una página la quita en el
   momento de su dirección, del CV, de Explorar y del directo. Su dueño la conserva: puede llevarse una
   copia o borrarla. Para el resto, la moderación no existe: 404.
5. **Solo con invitación por defecto.** `OPEN_SIGNUP=si` deja entrar a cualquiera con GitHub, hasta
   `MAX_ACCOUNTS` cuentas (200 si no se dice otra cosa). Quien ya tiene cuenta entra siempre.
6. **Límites de frecuencia** con el contador de Cloudflare: 300 lecturas, 60 cambios y 5 denuncias por
   minuto. La IP solo se usa ahí: el contador recibe su resumen, mezclado con un secreto y con el día.
   No se guarda ni se escribe en ningún registro (T27).
7. **Aviso de privacidad** en `/privacidad`, en los dos idiomas. Describe lo que hace el código: si
   cambia lo que se guarda, cambia también el aviso.

## Alternativas consideradas

- **Aparecer por defecto y poder quitarse:** llena antes Explorar, a costa de sorprender a la gente.
- **Contar visitas o "me gusta":** exige escribir en cada visita y saber quién es quién.
- **Un capcha para denunciar o entrar:** otro proveedor mirando a quien visita.

## Consecuencias

- Los contadores de Cloudflare son aproximados y por ubicación: frenan un abuso, no son un tope exacto.
- Quien abra el registro se hace responsable del contenido ajeno. Por eso no viene abierto.
- Una página guardada antes de este cambio sale en Moderar sin nombre hasta que se vuelve a guardar.
