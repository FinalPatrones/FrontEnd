# Backlog — FrontEnd

Tareas propias de este repositorio. Las globales y de interoperabilidad están en `ProyectoFinal/backlog.md`.

Estados: `[ ]` pendiente · `[~]` en curso · `[x]` hecho (con fecha).

## Hecho

- [x] 27-oct · Canal `correo` en la verificación (UI-PUB-03) y el MFA (UI-PUB-06): "por correo a an***@…", título "Verifica tu correo" y aviso del sandbox solo con WhatsApp. Tipos y nombres de canal en `core/canales.ts`.
- [x] 27-oct · Registro por pasos con los datos del bróker, perfil e intereses (UI-PUB-02), verificación del teléfono con reenvío (UI-PUB-03) y login que lleva a verificar si la cuenta está pendiente (403). Contrato de ms01 del 27-oct.
- [x] 26-oct · Registro (UI-PUB-02, paso de datos personales), login (UI-PUB-05) y MFA (UI-PUB-06) contra ms01.
- [x] 26-oct · Sesión con token en memoria, interceptor de autorización y vencimiento a UI-SIS-03.
- [x] 26-oct · ESLint + Prettier, `Makefile`, `calidad.yml` y prueba de navegador (`make e2e`).

## Pendiente

- [ ] Corrección de datos rechazados por el bróker en UI-PUB-04 (HU-08 CA3); depende de `DatosIdentificacionActualizados` (ms01) y de ms05.
- [ ] Revisión de los textos de las declaraciones y del acuerdo por requerimientos.
- [ ] Sectores y mercados del registro desde los catálogos de ms02.
- [ ] Vigilar en CI la caída intermitente de Vitest con cobertura (SIGTERM al cerrar un worker); ver el apunte del 27-oct.
- [ ] Registro: notificaciones, comisionista (ms12) y Premium (ms11). Los intereses ya se envían en el registro.
- [ ] UI-PUB-04 estado de la cuenta en custodio (depende de ms05 y `GET /api/usuarios/me`).
- [ ] Reenviar código y cambio de canal en UI-PUB-06 cuando exista `POST /api/auth/mfa/reenviar`.
- [ ] Mantener la sesión al recargar con refresh token en cookie HttpOnly (depende de ms01).
- [ ] Cerrar sesión en el backend (`POST /api/auth/logout`) cuando exista.
- [ ] Llevar `make e2e` a CI (necesita levantar ms01, ms08, bases e inf01 en el runner).
- [ ] Dashboard por intereses con cotizaciones reales (ms03, ms13) en lugar de simuladas.
