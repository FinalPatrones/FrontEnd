import { DestroyRef, Injectable, inject, signal } from '@angular/core';

/** Hora actual como signal, para el reloj de CMP-01 y la antigüedad de las cotizaciones. */
@Injectable({ providedIn: 'root' })
export class Reloj {
  private readonly actual = signal(new Date());
  readonly ahora = this.actual.asReadonly();

  constructor() {
    const id = setInterval(() => this.actual.set(new Date()), 15_000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }
}

/** Hora "HH:MM" en una zona horaria. */
export function horaEn(fecha: Date, zonaHoraria: string): string {
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: zonaHoraria,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(fecha);
}
