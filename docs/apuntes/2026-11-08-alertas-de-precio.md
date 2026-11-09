# UI-INV-19 · Alertas de precio — 8 nov 2026

Pantalla `/app/alertas` contra ms07 (`/api/alertas`, rama `feat/ms07/alertas/reglas-de-precio`). Antes era una pantalla "en construcción" y el botón "Crear alerta" del detalle no llevaba a nada útil.

## Qué hace

- **Crear:** acción (llega precargada con `?ticker=` desde el detalle), "Suba a" / "Baje a", precio y "Repetir el aviso". Muestra el precio actual (servicio `Cotizaciones`, ms03 cada 15 s). Si ese precio ya cumple la condición, avisa que la alerta saltará con el próximo precio.
- **Lista:** condición, precio actual, estado (Activa · Pausada · Cumplida) y cupo "n de 50 activas". El último aviso con el número de veces abre el historial.
- **Acciones:** Pausar, Reanudar, Reactivar (una cumplida vuelve a ACTIVA) y Eliminar con confirmación en la misma fila.
- **Errores de ms07** traducidos: `limite_reglas`, `ticker_no_encontrado` y `datos_invalidos` (con el mensaje de ms07). Cualquier otro error muestra un mensaje genérico.
- **Premium:** hoy cualquier usuario usa las alertas. Si ms07 pasa a `ALERTAS_SOLO_PREMIUM=true`, responde 403 `premium_requerido` y la pantalla muestra el muro Premium (CMP-06) con enlace a `/app/premium`. No hay que tocar el frontend.
- **Canal del aviso:** se recuerda que llega por "Alerta de precio" de las preferencias, con enlace a `/app/perfil/preferencias`.
- Opción "Alertas" en el menú del inversionista (no en la barra móvil, que ya tiene 5).

## Verificación

- `make calidad` (con Docker, Node 24): `tsc` en las dos configuraciones, ESLint y Prettier sin errores, 321 pruebas (7 nuevas) con 89,97 % de líneas (la pantalla, 97,5 %) y `ng build` correcto.
- Las pruebas cubren: listado con precios y estados, carga fallida y reintento, crear con el ticker del detalle y el aviso "ya se cumple", los cuatro errores, pausar y reanudar (incluido el 409), historial, eliminar con confirmación y el muro Premium.

## 9 nov · Formulario más intuitivo

Con la primera versión era difícil elegir la acción (había que escribir el ticker), ver el precio y calcular a ojo un umbral razonable. Cambios:

- **Componente compartido** `compartido/formulario-alerta.ts`, usado en UI-INV-19 y en el detalle de la acción.
- **Elegir la acción:** selector con el catálogo de ms02, ordenado por ticker. Si ms02 no responde, se usa una lista de respaldo.
- **Ver el precio:** el precio actual se muestra en grande antes de elegir el umbral.
- **Poner el umbral:** atajos −10, −5, −2, +2, +5 y +10 %, deslizador de ±20 % o el precio a mano.
- **Dirección automática:** por encima del precio es "suba a" y por debajo "baje a". Solo si no hay precio (ms03 caído) se elige a mano.
- **Resumen** en una frase: "Le avisaremos cuando AAPL suba a USD 384,45 (+10,0 % sobre el actual)".
- **Detalle de la acción:** el botón "🔔 Crear alerta", junto a Comprar y Vender, abre el formulario en un panel en la misma página, sin selector, y enlaza a "Ver mis alertas".
- **Operar:** debajo del selector de la acción hay un enlace "Avisarme de un precio de {ticker}".

Verificación: 326 pruebas (5 nuevas del formulario, 1 del panel del detalle), 90,15 % de líneas, ESLint, Prettier y `ng build` sin errores.
