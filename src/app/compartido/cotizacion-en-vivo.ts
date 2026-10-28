import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, input, signal } from '@angular/core';
import { Cotizacion } from '../core/modelos';
import { horaEn } from '../core/reloj';
import { Dinero } from './dinero';

/** CMP-07: precio con parpadeo de subida o bajada, bid/ask/spread y aviso de dato viejo. */
@Component({
  selector: 'aud-cotizacion-en-vivo',
  imports: [Dinero, DecimalPipe],
  template: `
    @let c = cotizacion();
    <div class="encabezado">
      <div>
        <strong>{{ c.ticker }}</strong>
        <div class="texto-suave">{{ c.empresa }}</div>
      </div>
      <span
        class="pastilla"
        [class.pastilla--positivo]="variacion() >= 0"
        [class.pastilla--negativo]="variacion() < 0"
      >
        {{ variacion() >= 0 ? '+' : '' }}{{ variacion() | number: '1.2-2' }} %
      </span>
    </div>
    <div class="precio" [class]="'destello-' + destello()" aria-live="polite">
      {{ c.precio | dinero }}
    </div>
    <div class="puntas texto-suave">
      Bid {{ c.bid | number: '1.2-2' }} · Ask {{ c.ask | number: '1.2-2' }} · Spread
      {{ c.ask - c.bid | number: '1.2-2' }}
    </div>
    @if (c.desactualizada) {
      <div class="aviso">
        Dato de las {{ horaDato() }} ET: el proveedor no responde, reintentando.
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .encabezado {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
    }
    .precio {
      margin: 10px 0 4px;
      font-size: 1.5rem;
      font-weight: 700;
      border-radius: 4px;
      transition: background-color 0.6s;
    }
    .destello-sube {
      background: var(--positivo-fondo);
    }
    .destello-baja {
      background: var(--negativo-fondo);
    }
    .puntas {
      font-size: 0.8rem;
    }
    .aviso {
      margin-top: 8px;
      font-size: 0.8rem;
    }
  `,
})
export class CotizacionEnVivo {
  readonly cotizacion = input.required<Cotizacion>();

  protected readonly variacion = computed(() => {
    const { precio, cierreAnterior } = this.cotizacion();
    return ((precio - cierreAnterior) / cierreAnterior) * 100;
  });
  protected readonly horaDato = computed(() =>
    horaEn(this.cotizacion().actualizado, 'America/New_York'),
  );
  protected readonly destello = signal<'sube' | 'baja' | 'quieto'>('quieto');

  private anterior?: number;
  private temporizador?: ReturnType<typeof setTimeout>;

  constructor() {
    effect((onCleanup) => {
      const precio = this.cotizacion().precio;
      const previo = this.anterior;
      this.anterior = precio;
      if (previo === undefined || previo === precio) {
        return;
      }
      this.destello.set(precio > previo ? 'sube' : 'baja');
      clearTimeout(this.temporizador);
      this.temporizador = setTimeout(() => this.destello.set('quieto'), 800);
      onCleanup(() => clearTimeout(this.temporizador));
    });
  }
}
