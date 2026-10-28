# 26-oct-2026 · Registro, login y MFA conectados a ms01

Rama: `feat/frontend/autenticacion/registro-login-mfa` · S3-12 (UI-PUB-02, UI-PUB-05, UI-PUB-06) · HU-06, HU-07, HU-10 · RF-01, RF-03 · CU-01, CU-08.

## Decisiones

1. **RNF-04 / decisión 6 del inventario: token en memoria.** El access token de ms01 no se guarda en el navegador; se pierde al recargar. Se descartó `sessionStorage` (RNF-10 lo prohíbe y queda expuesto a XSS). La alternativa definitiva es un refresh token en cookie HttpOnly (pendiente en ms01).
2. **El usuario sale de los claims del JWT** (`sub`, `nombre`, `roles`, `estado`, `exp`), sin validar la firma en el cliente: la valida inf01 (`auth_request`) y cada servicio. Si hay varios roles se entra por el de mayor alcance (administrador > oficial > junta > comisionista > inversionista). Se pidió a ms01 el claim `nombre` (rama `feat/ms01/autenticacion/mfa-whatsapp-y-calidad`).
3. **El desafío MFA guarda solo correo, canal, destino enmascarado y vencimiento**, nunca la contraseña ni el código. "Reenviar" es volver al paso 1 hasta que exista `/auth/mfa/reenviar`.
4. **Errores:** 401 genérico en login; 401 con `intentosRestantes` o vencido y 429 en MFA; 429 sin cuerpo viene del límite por IP de inf01; 503 cuando ms08 no pudo enviar.
5. **Acceso de demostración** solo con `isDevMode()`, para no perder la navegación por roles en desarrollo; en producción no aparece.
6. **Mismo origen:** las llamadas son relativas (`/api/...`), así que el dominio (`DOMINIO_PUBLICO` en Infisical, hoy la IP) no se compila en el frontend; `proxy.conf.json` apunta `ng serve` a un inf01 local.
7. **Linters:** ESLint (`angular-eslint`, reglas de plantillas y accesibilidad) + Prettier; chequeo del lenguaje con `tsc` (app y specs). `make calidad` y `calidad.yml` en los PR hacia `main`.

## Correcciones

- El selector raíz `app-root` no cumplía el prefijo `aud` del proyecto: pasó a `aud-raiz` (`app.ts` e `index.html`).
- Prettier estaba instalado pero no se aplicaba: se formatearon los 30 archivos existentes (cambios solo de formato).
- `errores-http.ts` no tenía pruebas (0 %): ahora 100 %.
- Los campos de los formularios se salían unos píxeles de la tarjeta (sin `box-sizing`); detectado en la prueba de navegador y corregido.
- Angular CLI 22 exige Node ≥ 22.22.3; la máquina tiene 22.22.2, así que todo se corrió en `node:24-slim` (`make … DOCKER=1`).

## Verificación

- `make calidad DOCKER=1`: tipos OK · ESLint 0 problemas · Prettier OK · 57 pruebas · cobertura de líneas 90,2 % (umbral 80 %) · build OK.
- `make e2e` (Playwright/Chromium) contra inf01 local + ms01 + ms08 simulado + imagen de producción del frontend: registro → login → código incorrecto ("te quedan 4 intentos") → código correcto → "Hola, Laura" en `/app/inicio` → recarga pide login → almacenamiento del navegador vacío. Revisado también en 390 px de ancho sin scroll horizontal.
