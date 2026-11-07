# 2026-11-06 · Panel de administración con datos reales (UI-ADM-01)

El inicio del administrador (`/admin/inicio`) era la maqueta: "Broker (Alpaca): Degradado", la
alarma "Crítica · ms05 sin respuesta del broker · 4 min", "1284 usuarios activos", "7 envíos
fallidos", "2 de 3 sanas" y la tabla de mercados eran texto fijo. Un administrador veía el bróker
degradado aunque estuviera sano.

Ahora:
- **Usuarios activos** y registrados: ms01 `GET /api/admin/usuarios` (`total`).
- **Estado de mercados**: ms02 `GET /api/mercados` (abierto/cerrado, hora de apertura o cierre y zona).
- **Bróker (Alpaca)**: ms05 `GET /api/admin/broker/estado`. Caído si faltan credenciales o no
  conecta; Degradado si tarda más de 2 s; Operativo si no. Muestra la latencia.
- **Proveedor de datos**: ms03 (una cotización de AAPL); Degradado si está desactualizada.
- **WebSocket (ms13) y Stripe (ms11)**: "No disponible · Aún no implementado" en vez de un
  "Operativo" inventado.
- **Cuentas en el bróker** (reemplaza "Envíos fallidos", que no tenía de dónde salir): activas y
  rechazadas según ms05.
- **Alarmas**: se derivan del estado actual (bróker caído o lento, datos caídos o desactualizados,
  cuentas rechazadas, transferencias pendientes). Si no hay, lo dice.

`make calidad`: 261 pruebas (3 nuevas del panel), cobertura 90 %, build. Durante la verificación
dos corridas de `ng test` terminaron sin salida o con 2 fallas intermitentes bajo carga alta de la
máquina; tres corridas seguidas posteriores pasaron 261/261.
