# FrontEnd — Acciones UD

Aplicación web de **Acciones UD**, plataforma de day trading del proyecto final de _Diseño Arquitectural de Software y Patrones_ (Universidad Distrital).

| Campo      | Valor                                                                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Framework  | Angular 22 (standalone, enrutamiento, SCSS) · npm                                                                                        |
| Node.js    | ≥ 22.22.3 o ≥ 24.15 (lo exige Angular CLI 22)                                                                                            |
| Backend    | `/api/<ruta>` y `/ws` a través de inf01 (mismo origen, sin CORS)                                                                         |
| Despliegue | Contenedor `acciones-ud/frontend` en `127.0.0.1:8100`, detrás del Nginx del host                                                         |
| Estado     | Base de layouts, rutas y guardas + **autenticación real con ms01**: registro (UI-PUB-02), login (UI-PUB-05) y segundo factor (UI-PUB-06) |

## Desarrollo

```bash
npm ci
npm start          # http://localhost:4200 (proxy de /api a un inf01 local en :8099, ver proxy.conf.json)
make calidad       # tipos + ESLint + Prettier + pruebas con cobertura >= 80 % + build
make calidad DOCKER=1   # lo mismo dentro de node:24 si el Node local es anterior a 22.22.3
make e2e           # navegador (Playwright) contra inf01 local: registro → login → MFA → inicio
```

`make calidad` corre también en `.github/workflows/calidad.yml` en cada PR hacia `main` (servidores de GitHub).

Prettier cubre todo el proyecto (salvo `docs/` y artefactos indicados en `.prettierignore`): `npm run formato` lo corrige y `npm run lint:prettier` lo verifica. Al instalar dependencias queda activo `.githooks/pre-push`, que ejecuta esa verificación antes de subir cambios.

## Estructura

Sigue `docs/frontend/inventario-pantallas.md` (IDs `UI-*` y `CMP-*`) y `docs/frontend/mockups.drawio`.

| Carpeta                 | Contenido                                                                                                                                                                                                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/app.routes.ts` | Todas las rutas del inventario por división (`/app`, `/asesor`, `/admin`, `/cumplimiento`, `/junta`), cada una protegida por `requiereRol`. Las pantallas sin construir usan `EnConstruccion` con su ID, título y sprint: al implementar una, se cambia su `loadComponent` y se conserva la ruta. |
| `src/app/core/`         | Sesión, guardas, interceptor HTTP (401 → UI-SIS-03), menús por rol, mercados, cotizaciones, reloj y modelos.                                                                                                                                                                                      |
| `src/app/compartido/`   | Componentes transversales: `barra-superior` (CMP-01), `insignia-estado-orden` (CMP-05), `cotizacion-en-vivo` (CMP-07) y el pipe `dinero` (RNF-11).                                                                                                                                                |
| `src/app/layouts/`      | Layout público y layout por rol (menú lateral; barra inferior en celular, RNF-08).                                                                                                                                                                                                                |
| `src/app/paginas/`      | Pantallas: landing (UI-PUB-01), login, inicio del inversionista (UI-INV-01), mis órdenes (UI-INV-08) y las de sistema (UI-SIS-01 a 05).                                                                                                                                                           |
| `src/styles.scss`       | Tokens (colores, radios) y clases base (`tarjeta`, `boton`, `pastilla`, `tabla`, `cuadricula`, `aviso`).                                                                                                                                                                                          |

**Autenticación (conectada a ms01 por inf01):**

- **Registro (UI-PUB-02):** `POST /api/auth/registro`, con las mismas validaciones que ms01 (E.164, contraseña de 10–72 con letras y números) y los errores por campo del 400. Los pasos de intereses, notificaciones, comisionista y Premium esperan a que ms01/ms11/ms12 los expongan.
- **Login en dos pasos (UI-PUB-05 → UI-PUB-06):** `POST /api/auth/login` responde 202 con el canal y el destino enmascarado; `POST /api/auth/mfa/verificar` entrega el token. Muestra intentos restantes (401), bloqueo al agotarlos (429) y la cuenta regresiva del código. Mientras Twilio esté en sandbox el código llega por **WhatsApp**.
- **Sesión (RNF-04, decisión 26-oct):** el access token vive **solo en memoria** (`core/sesion.ts`); nunca en `localStorage`, `sessionStorage` ni cookies legibles (RNF-10). Recargar la página pide iniciar sesión otra vez hasta que ms01 tenga refresh token en cookie HttpOnly. Al vencer (15 min) se va a UI-SIS-03.
- **Autorización:** el interceptor `core/autorizacion.ts` agrega `Authorization: Bearer` a `/api/*` (salvo registro, login y MFA); inf01 lo valida con `auth_request` contra ms01. El rol y el nombre salen de los claims del token (`core/jwt.ts`).
- **Acceso de demostración:** solo con `ng serve` (`isDevMode()`), para navegar las divisiones sin backend; no existe en el build de producción.

**Provisional hasta conectar el backend:**

- **Cotizaciones simuladas** en `core/cotizaciones.ts` (se anuncian en pantalla); se reemplazan por `/ws` de ms13 con respaldo de `GET /api/cotizaciones` cada 15 s.
- **Estado de los mercados** calculado en el navegador (horario regular de NYSE y NASDAQ, sin feriados); se reemplaza por `GET /api/mercados` de ms02.

Convenciones: componentes standalone con signals (`input()`, `computed()`), sin zone.js; prefijo de selector `aud-`; nombres en español como en el resto del proyecto.

## Ramas

| Rama   | Uso                                                        |
| ------ | ---------------------------------------------------------- |
| `dev`  | Integración del equipo; los PR de features van aquí.       |
| `main` | Producción: cada push despliega automáticamente en la VPS. |

## Despliegue

**Interruptores sin recompilar:** `TELEGRAM_ACTIVO=true` en el contenedor muestra Telegram; `false` o sin definir lo oculta. El contenedor publica el valor en `/config.json` al arrancar (`nginx.conf` es una plantilla). En la VPS llega de Infisical `/compartidos` a `frontend.env`. Con `ng serve` se usa `public/config.json`.

```
push a main ──► GitHub Actions ──► runner self-hosted en la VPS (etiqueta acciones-ud)
                                      ├─ docker build -t acciones-ud/frontend:latest .
                                      ├─ docker compose -f /srv/acciones-ud/despliegue/docker-compose.yml up -d --no-deps frontend
                                      └─ curl a http://127.0.0.1:8100/salud (falla el job si no responde)
```

- La imagen compila Angular con `node:24-slim` y sirve los estáticos con `nginx-unprivileged` en el puerto 8080 ([`nginx.conf`](nginx.conf)): rutas de Angular caen en `index.html`, archivos con hash con caché de un año.
- El servicio `frontend` está declarado en el compose de **inf04-Despliegue**; el Nginx del host (rol `nginx` de **inf05-Ansible**) reenvía `location /` a `127.0.0.1:8100`. Las rutas `/api`, `/webhooks`, `/ws` y `/salud/*` tienen prefijo más largo y siguen yendo a los ms#.
- Salud pública: `/salud/frontend`.

## Licencia

Software propietario. © 2026 Daniel Mateo Ballesteros Molina, Carlos Alberto Barriga Gamez, Laura Culma y Alejandro Nuñez. Todos los derechos reservados.

No se permite usar, copiar, modificar, distribuir ni desplegar este código sin autorización escrita de los titulares. El docente y los evaluadores de la Universidad Distrital pueden consultarlo y ejecutarlo para revisarlo y calificarlo. Las dependencias de terceros conservan sus propias licencias. Las condiciones completas están en [`LICENSE`](LICENSE).
