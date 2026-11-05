import { Pipe, PipeTransform, inject } from '@angular/core';
import { Idioma } from '../core/idioma';

const FORMATOS = new Map<string, Intl.NumberFormat>();

/** Formateador de 2 decimales por locale, creado una sola vez. */
export function formatoDinero(locale: string): Intl.NumberFormat {
  let formato = FORMATOS.get(locale);
  if (!formato) {
    formato = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    FORMATOS.set(locale, formato);
  }
  return formato;
}

/**
 * Monto con 2 decimales y su moneda (RNF-11): "USD 12.480,50" en español y
 * "USD 12,480.50" en inglés. Impuro para seguir el cambio de idioma.
 */
@Pipe({ name: 'dinero', pure: false })
export class Dinero implements PipeTransform {
  private readonly idioma = inject(Idioma);

  transform(valor: number | null | undefined, moneda = 'USD'): string {
    return valor == null ? '—' : `${moneda} ${formatoDinero(this.idioma.locale()).format(valor)}`;
  }
}
