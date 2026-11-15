# 2026-11-15 · Escenario 6 (comisionista) y fondo de Acciones UD

Tarea: AUD-213 (pantallas del escenario 6). Backend en ms12 (asesoría), ms04 (AUD-214, `OrdenFirmada`), ms05, ms06 (fondo) y ms01 (catálogo interno de comisionistas).

## Qué se decidió

- **Monto de libre manejo.** El inversionista elige a un comisionista viendo su perfil completo y le autoriza un monto en USD. Las compras que el comisionista firma descuentan de ese monto; las ventas no lo consumen. Lo que exceda lo disponible lo convierte ms12 en un *plan* que el inversionista aprueba o rechaza. El frontend no decide: envía la orden y muestra si quedó `FIRMADA` o `PLAN`.
- **Solo sus clientes.** La cartera y la ficha piden a ms12 los clientes del comisionista autenticado; un id ajeno devuelve error y la ficha lo muestra.
- **Avatar.** Se reutiliza `aud-avatar` con el `usuarioId`: el ícono blanco sobre el color derivado del UUID (AUD-232). La foto requiere que ms12 incluya `avatar` en sus respuestas (pendiente en el backlog).
- **Chat.** Consulta cada 5 s con `?desde=<último id>`; el efecto que carga al cambiar de cliente usa `untracked` para no volver a dispararse con cada mensaje.
- **Fondo.** Solo administrador y junta directiva; el enlace a los parámetros de comisión solo lo ve el administrador. El CSV se descarga con `HttpClient` (blob) para que lleve el JWT. El filtro por comisionista aplica al libro, no al resumen.
- **Validación.** Los formularios nuevos llevan `novalidate`: la validación nativa (`min`, `max`) bloqueaba el `submit` y nunca se veían los mensajes propios.

## Verificación

- `npm run typecheck`, ESLint, Prettier y `ng build`: sin errores.
- 29 pruebas nuevas (`mi-comisionista`, `comisionista`, `chat-asesoria`, `fondo`, `asesoria`). Suite completa: 502 de 503; la que falló fue un *timeout* de 13 s en un spec no tocado con la máquina cargada (aislado pasa).
