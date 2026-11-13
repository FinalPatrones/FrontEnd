# 13-nov · Celular del registro con indicativo y bandera

**Pedido:** que el +57 se agregue solo, que se pueda cambiar el país con banderas en una lista y que el número se vea como `+57 319 207 5462`.

**Decisiones:**
- **Componente `aud-campo-telefono`** en `src/app/compartido/campo-telefono.ts`, reutilizable (el alta de usuarios del administrador todavía usa el campo libre).
  - A la izquierda va un botón con la bandera y el indicativo (Colombia por defecto) que abre la lista; a la derecha, el número nacional con espacios.
  - El valor que se envía a ms01 sigue siendo E.164 sin espacios (`+573192075462`), así que el contrato no cambia.
- **Formato por longitud del número nacional:** 10 → `319 207 5462`, 9 → `912 345 678`, 8 → `6123 4567`, 11 → `911 2345 6789`. Mientras se escribe sigue el patrón del número completo, y el cursor no salta.
- **Pegar `+51…`** elige el país por el indicativo; el más largo gana (`+593` antes que `+5…`), y con `+1` queda Estados Unidos salvo que esté elegido Canadá. Escribir `573192075462` sin `+` quita el indicativo repetido.
- **Validación (`telefonoValido`):** E.164 y longitud mínima y máxima del país. El error dice que faltan o sobran dígitos.
- **Banderas en SVG** de [flag-icons](https://github.com/lipis/flag-icons) 7.6.0 (MIT, licencia en `public/banderas/LICENSE`), solo las 12 del catálogo de países.
  - No se usaron emojis porque Windows no los dibuja (muestra «CO»).
  - Las de España, México y Ecuador pesan entre 29 y 85 KB por los escudos; en la lista se cargan con `loading="lazy"`.
- **Contenedor del campo:** pasó de `<label>` a `div.grupo-campo` con `role="group"`. Con un `<label>`, el clic en «Celular» activaba el botón de país.

**Verificación:**
- `npm run lint` pasa.
- `npm run test:cov` en Node 24: 52 archivos de prueba, 11 nuevas en `campo-telefono.spec.ts`.
- `npm run build` compila.
