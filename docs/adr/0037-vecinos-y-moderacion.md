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
   sin guardar quién denuncia. Se cuenta por página, motivo y día, con un tope para cada uno (20)
   y otro para toda la instancia (2000): una avalancha contra una página no tapa las demás. Se borra a
   los 90 días. Es la única escritura que puede hacer una visita (T35).
4. **Moderar** es de quien opera la instancia (`ADMIN_GITHUB_IDS`). Retirar una página la quita de
   su dirección, del CV, de Explorar y del directo; quien ya la hubiera abierto puede tardar hasta un
   minuto en dejar de verla (ADR 0015). Se modera la página que se ha visto, no lo que haya ahora en esa
   dirección (`If-Match` con una marca que no revela el `pageId`), y queda apuntado quién y cuándo. Su
   dueño la conserva: puede llevarse una copia o borrarla. Si la borra, su número de GitHub y su dirección
   quedan vetados un año: retirar no se esquiva empezando de cero. Para el resto, la moderación no existe: 404.
5. **Solo con invitación por defecto.** `OPEN_SIGNUP=si` deja entrar a cualquiera con GitHub, hasta
   `MAX_ACCOUNTS` cuentas (200 si no se dice otra cosa). El tope no afecta a quien ya tiene cuenta ni a quien está
   invitado por su nombre.
6. **Una dirección que se deja se guarda 90 días** (lo que pedía el ADR 0030): los enlaces ya
   repartidos no acaban en la ciudad de otra persona. Quien la dejó puede volver a ella, también si
   borró la cuenta: se compara un resumen de la dirección con su número de GitHub. Tres por cuenta. Al
   borrar una página de menos de siete días no se guarda: aún no tiene enlaces repartidos, y así crear y
   borrar sin parar no sirve para acaparar direcciones.
7. **Límites de frecuencia** con el contador de Cloudflare: 300 lecturas, 60 cambios y 5 denuncias por
   minuto. En IPv6 se cuenta por red (/64). Además, cada página tiene un tope diario de lo que escribe:
   200 avisos (40 si los provoca un desconocido, como un PR desde una copia), 200 guardados, 20 CV y 100
   códigos. Quitar algo nunca tiene tope. La IP solo se usa ahí: el contador recibe su resumen, mezclado con un secreto y con el día.
   No se guarda ni se escribe en ningún registro (T27).
8. **Aviso de privacidad** en `/privacidad`, en los dos idiomas y con quién responde (`OPERATOR_LOGIN`). Describe lo que hace el código: si
   cambia lo que se guarda, cambia también el aviso.

## Alternativas consideradas

- **Aparecer por defecto y poder quitarse:** llena antes Explorar, a costa de sorprender a la gente.
- **Contar visitas o "me gusta":** exige escribir en cada visita y saber quién es quién.
- **Un capcha para denunciar o entrar:** otro proveedor mirando a quien visita.

## Consecuencias

- Los contadores de Cloudflare son aproximados y por ubicación: frenan un abuso, no son un tope exacto.
- El resumen de una dirección guardada se puede deshacer probando números de GitHub, con acceso a la
  base de datos. Dura 90 días.
- Las 100.000 escrituras diarias gratuitas las comparten todas las páginas: muchas cuentas abusando a
  la vez pueden agotarlas. Entonces deja de guardarse hasta el día siguiente; lo publicado se sigue viendo.
- Quien abra el registro se hace responsable del contenido ajeno. Por eso no viene abierto.
- Una página guardada antes de este cambio sale en Moderar sin nombre hasta que se vuelve a guardar.
