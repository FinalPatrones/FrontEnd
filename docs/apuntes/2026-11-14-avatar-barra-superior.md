# Avatar en la barra superior (14-nov-2026)

**Tarea:** AUD-232 (S6-23) · HU-13 CA4 · Protocolo: `ProyectoFinal/docs/apuntes/2026-11-14-foto-perfil-avatar.md`.

## Qué se hizo

- `core/avatar.ts`: paleta v1 (16 colores) y `colorAvatar(id)` = `PALETA[SHA-256(uuid en minúsculas)[0] mod 16]`, idéntico a ms01 y al backfill en SQL. Tipo `AvatarUsuario { tipo, color, url }` y campo opcional `avatar` en `UsuarioMe`.
- `compartido/avatar-usuario.ts` (`aud-avatar`): pinta el ícono blanco sobre el círculo de color sin red; si `avatar.tipo === 'FOTO'` pide `avatar.url` con `HttpClient` (`responseType: 'blob'`), lo muestra con un `objectURL` y lo libera al cambiar o destruirse. Si falla, se queda el ícono.
- `compartido/barra-superior.ts`: reemplaza las iniciales por `aud-avatar` al lado del nombre. Con sesión real consulta una vez `/api/usuarios/me` para leer `avatar`; en el acceso de demostración (sin id) no consulta nada.

## Decisiones

- **SHA-256 propio, síncrono:** `crypto.subtle` solo existe en contextos seguros (la app también se abre por la IP con HTTP) y es asíncrono. Se verifica contra los vectores conocidos (`abc`, `a`×1000) y contra colores calculados con `hashlib`.
- **Funciona antes que ms01:** mientras ms01 no envíe `avatar`, el color se calcula del `sub` del token y coincide con el que ms01 guardará; cuando lo envíe, manda el de ms01.
- La foto de ms01 ya es circular y transparente; el `border-radius` del host solo recorta el SVG y la sombra.

## Verificación

`tsc` (app y spec), ESLint, Prettier y build sin errores. Pruebas: 11 nuevas (`avatar.spec.ts`, `avatar-usuario.spec.ts`, `barra-superior.spec.ts`); `avatar.ts` y `avatar-usuario.ts` al 100 %; total 452 pruebas, cobertura global > 91 %. En una VPS/equipo con carga alta (load 40) vencen por tiempo 2 pruebas ajenas distintas en cada corrida; en la primera corrida pasaron todas.
