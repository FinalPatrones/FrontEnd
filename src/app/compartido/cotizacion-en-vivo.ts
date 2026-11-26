import { TranslocoPipe } from '@jsverse/transloco';
import { Numero } from './formato';
import { Component, computed, effect, input, signal } from '@angular/core';
import { Cotizacion } from '../core/modelos';
import { horaEn } from '../core/reloj';
import { Dinero } from './dinero';

/**
 * CMP-07: precio con parpadeo de subida o bajada, variación del día, bid/ask/spread
 * ("—" si el proveedor no tiene oferta, frecuente fuera de horario en IEX) y aviso de dato viejo.
 */
@Component({
  selector: 'aud-cotizacion-en-vivo',
  imports: [TranslocoPipe, Dinero, Numero],
  template: `
    @let c = cotizacion();
    <div class="encabezado">
      <div>
        <strong>{{ c.ticker }}</strong>
        <div class="texto-suave">{{ c.empresa }}</div>
      </div>
      @if (c.variacionPct !== null) {
        <span
          class="pastilla"
          [class.pastilla--positivo]="c.variacionPct >= 0"
          [class.pastilla--negativo]="c.variacionPct < 0"
        >
          {{ c.variacionPct >= 0 ? '+' : '' }}{{ c.variacionPct | numero: '1.2-2' }} %
        </span>
      }
    </div>
    <div class="precio" [class]="'destello-' + destello()" aria-live="polite">
      {{ c.precio | dinero }}
    </div>
    <div class="puntas texto-suave">
      {{ 'cotizacion.bid' | transloco }} {{ (c.bid | numero: '1.2-2') ?? '—' }} ·
      {{ 'cotizacion.ask' | transloco }} {{ (c.ask | numero: '1.2-2') ?? '—' }} ·
      {{ 'cotizacion.spread' | transloco }} {{ (c.spread | numero: '1.2-2') ?? '—' }}
    </div>
    <div class="puntas texto-suave">
      {{ 'cotizacion.ultimoTrade' | transloco: { hora: horaTrade() } }}
    </div>
    @if (c.desactualizada) {
      <div class="aviso">
        {{ 'cotizacion.desactualizada' | transloco: { hora: horaDato() } }}
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .encabezado {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
      flex-wrap: wrap;
    }
    .encabezado strong {
      font-size: 1.05rem;
      letter-spacing: 0.035em;
      color: var(--aud-azul, var(--texto));
    }
    .encabezado .texto-suave {
      margin-top: 4px;
      font-size: 0.85rem;
      overflow-wrap: anywhere;
    }
    .precio {
      margin: 18px 0 10px;
      font-size: clamp(1.25rem, 2vw, 1.8rem);
      letter-spacing: -0.04em;
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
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

  /** Hora del último trade (con el mercado cerrado, la del cierre). */
  protected readonly horaTrade = computed(() =>
    horaEn(this.cotizacion().actualizado, 'America/New_York'),
  );
  /** Cuándo ms03 obtuvo el dato del proveedor: su antigüedad real. */
  protected readonly horaDato = computed(() =>
    horaEn(this.cotizacion().obtenido, 'America/New_York'),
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
