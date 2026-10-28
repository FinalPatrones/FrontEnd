# 27-oct-2026 · Código por correo en la verificación y el MFA

Rama: `feat/frontend/autenticacion/codigo-por-correo` (desde `main`).

- **Por qué:** ms01 envía ahora el código por correo por defecto (`MS01_MFA_CANAL=correo`). Twilio está en Trial y no puede enviar SMS. El frontend solo conocía `sms` y `whatsapp`, y en ese caso mostraba "SMS" por defecto.
- **Cambios:**
  - `core/canales.ts` reúne el tipo `CanalCodigo` (`sms | whatsapp | correo`), los nombres, la preposición ("al +57…" o "a an***@…") y el canal por defecto (`correo`, como ms01). Antes cada página tenía su propio `NOMBRE_CANAL`.
  - UI-PUB-03: el título dice "Verifica tu correo" o "Verifica tu teléfono" según el canal.
  - El aviso del sandbox de WhatsApp ahora solo sale con `whatsapp`; antes también salía cuando faltaba el canal.
  - UI-PUB-06: "Te enviamos un código por correo a an***@ejemplo.com".
- **Verificación:**
  - `tsc` (app y spec), ESLint y Prettier correctos;
  - 83 pruebas (11 archivos) con 93 % de líneas, y build correcto.
  - Se corrieron con Node 24.22.1, la versión del CI, desde un binario temporal: Angular CLI exige Node ≥ 22.22.3 y en local hay 22.22.2.
