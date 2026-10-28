import { Pipe, PipeTransform } from '@angular/core';

const FORMATO = new Intl.NumberFormat('es-CO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Monto con 2 decimales y su moneda: "USD 12.480,50" (RNF-11). */
@Pipe({ name: 'dinero' })
export class Dinero implements PipeTransform {
  transform(valor: number | null | undefined, moneda = 'USD'): string {
    return valor == null ? '—' : `${moneda} ${FORMATO.format(valor)}`;
  }
}
