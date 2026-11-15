let contador = 0;

/** Id único por instancia para enlazar etiquetas, ayudas y listas emergentes. */
export function nuevoId(prefijo: string): string {
  contador += 1;
  return `${prefijo}-${contador}`;
}
