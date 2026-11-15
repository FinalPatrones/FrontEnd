# Subir y quitar la foto de perfil (15-nov-2026)

**Tarea:** AUD-232 (S6-23) · HU-13 CA5 · Protocolo: `ProyectoFinal/docs/apuntes/2026-11-14-foto-perfil-avatar.md`.

## Qué se hizo

- `core/avatar.ts` · `recortarEnCirculo(archivo)`: PNG, JPG o WebP ≤ 15 MB → `createImageBitmap` con la orientación EXIF → cuadrado central en un canvas de 256 × 256 con `arc` + `clip` → PNG ≤ 256 KB. Conserva la transparencia del original; fuera del círculo queda transparente.
- `core/avatar-actual.ts` · `AvatarActual`: avatar del usuario con sesión, compartido por la barra y el perfil; `subir(png)` (PUT multipart `archivo`) y `quitar()` (DELETE) lo actualizan. `RECORTAR_FOTO` permite reemplazar el recorte en pruebas (jsdom no tiene canvas).
- `compartido/editor-avatar.ts` · `aud-editor-avatar`: avatar de 72 px con nombre y correo, "Cambiar foto" → vista previa → "Guardar foto" / "Cancelar", y "Quitar foto" si hay foto. Errores de ms01 traducidos (413, 415/422, 429, 503). Textos en `i18n/es.ts` y `en.ts` (`avatar.*`).
- Perfil (UI-INV-22) y Mi cuenta usan el editor; la barra lee `AvatarActual` (una consulta a `/usuarios/me` por usuario).
- Mientras llega la foto real, `aud-avatar` muestra el ícono del color propio (sin cambios desde FrontEnd#44).

## Por qué en el navegador

ms01 valida el token de cada petición (`auth_request`); decodificar fotos de varios MB ahí podría frenar toda la plataforma. ms01 igual valida y vuelve a codificar lo que recibe.

## Verificación

`tsc`, ESLint, Prettier y build sin errores; 471 pruebas (16 nuevas o ampliadas: recorte con canvas simulado, estado compartido, editor con subida, cancelación, quitar y errores); `avatar.ts` y `avatar-actual.ts` al 100 %, `editor-avatar.ts` al 98 %; cobertura global 90,7 %. No se probó en un navegador real contra ms01 desplegado (pendiente tras el despliegue).
