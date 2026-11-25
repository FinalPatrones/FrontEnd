# 2026-11-24 · Premium: planes, Stripe Checkout y suscripción (AUD-203)

Rama: `feat/frontend/premium/planes-checkout-suscripcion`. Depende de ms11 (AUD-167) y del consumo de eventos de ms07 (misma fecha).

## Pantallas

| Ruta | ID | Qué hace |
|---|---|---|
| `/app/premium` | UI-INV-16 | Planes de ms11 con precio. "Pagar con Stripe" crea la sesión (`POST /api/suscripciones/checkout`) y redirige a Stripe. Si ya es premium muestra su plan y enlaces a watchlist, alertas y gestión. Resalta `?plan=` o el plan elegido en el registro. |
| `/app/premium/exito` | UI-INV-16 | El webhook llega a ms11 de forma asíncrona: consulta `GET /me` cada 2 s (hasta 30 veces) hasta que quede `activa`, luego renueva el token hasta que ms01 ponga `premium: true`. Si tarda, ofrece consultar de nuevo y avisa que no vuelva a pagar. |
| `/app/premium/cancelado` | UI-INV-16 | Salió de Stripe sin pagar: no hubo cobro. |
| `/app/perfil/suscripcion` | UI-INV-17 | Estado, plan, fin del periodo y renovación. Cancelar la renovación con confirmación (sigue premium hasta `periodo_fin`). Portal de Stripe (tarjeta, facturas, reanudar). Historial de pagos con "Ver más". |

## Registro con Premium

- El paso "Acuerdo" del registro pide el plan: básico, Premium mensual o Premium anual.
- El pago necesita sesión, que solo existe después de verificar el celular e iniciar sesión. Por eso el plan elegido se guarda en `localStorage` (`aud.planPendiente`, no es un dato sensible) y no viaja a ms01.
- Tras el primer inicio de sesión, UI-PUB-04 (`/registro/estado`) muestra "Su plan Premium está pendiente de pago" con el botón a `/app/premium?plan=…`.
- Se borra al activarse Premium.
- La landing lleva el plan al registro (`/registro?plan=plan_mensual`).

## Decisiones

- **URL de regreso:** ms11 solo acepta las de `APP_URL`. Si alguien entra por otra dirección y ms11 responde `url_invalida`, se reintenta sin URL y ms11 usa sus valores por defecto (`/app/perfil?suscripcion=exito|cancelada`); el perfil redirige a la pantalla correcta.
- **Token:** si `/me` dice vigente y el token no trae `premium`, se renueva (Planes, Gestión y Éxito). Así el muro de ms07 se levanta sin cerrar sesión.
- **Redirección a Stripe:** se hace con el servicio `Navegador`, que las pruebas reemplazan.

## Pruebas

- `premium.spec.ts` (24): planes, checkout y su reintento, 503, `suscripcion_vigente`, regreso con espera del webhook y del claim, demora, cancelación, portal, historial, redirección del perfil y el aviso de UI-PUB-04.
- Dos casos en el registro: el plan Premium queda pendiente y el básico no.
- Totales: 555 pruebas, 89,3 % de líneas.
