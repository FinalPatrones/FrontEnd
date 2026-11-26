# Campos de texto con el tema en modo oscuro (26-nov)

## Qué pasaba

Los `input`, `select` y `textarea` solo tenían estilo dentro de `.formulario` o `.campos` (`src/styles.scss`). Los que no estaban dentro de esos contenedores quedaban con el estilo nativo del navegador: fondo blanco y letra negra encima del tema oscuro. Pasaba en:

- los filtros y la nota de `cumplimiento/alertas`;
- los filtros de casos de fraude y la nota del detalle del caso;
- cualquier pantalla futura que no use esas clases.

Además, `:root` no declaraba `color-scheme`, así que el calendario de los `type="date"`, las flechas del `select` y las barras de desplazamiento salían en claro.

## Qué se hizo

Todo está en `src/styles.scss`; no se tocó ningún componente.

- **Estilo base para todos los campos**, con `:where()`. El selector tiene especificidad cero: los estilos de cada componente, `.formulario`, `.campos` y el tema claro siguen mandando. No aplica a checkbox, radio, range, color ni file.
  - Mismo aspecto que los formularios: 40 px de alto mínimo, radio de 10 px, borde `--border-default` y fondo `--control-fondo` (oscuro translúcido; en el tema claro es `#ffffff`).
  - Placeholder en `--texto-suave`.
  - Borde que se aclara al pasar el puntero.
  - Foco con borde `--border-active` y halo `--glow-green`.
  - Estado deshabilitado más tenue.
  - Opciones del `select` sobre `--emergente-fondo`.
  - El autocompletado de Chrome/Edge ya no pinta el campo de amarillo o blanco.
- **`color-scheme: dark` en `:root`**: el tema claro ya declaraba `color-scheme: light`, así que los dos temas quedan coherentes.

## Verificación

En `node:24-slim`, con los `node_modules` del checkout principal; el `package-lock.json` es idéntico:

- `tsc` sin errores;
- ESLint sin hallazgos;
- Prettier sin cambios pendientes;
- `ng test`: 604 pruebas pasan;
- `ng build`: compila.

Ojo: dentro del contenedor, `npm run …` y `npm ci` terminan sin salida y no hacen nada. Por eso se llamaron los binarios directamente: `node node_modules/…`.
