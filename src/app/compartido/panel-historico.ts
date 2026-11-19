import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';
import { HistoricoPrecios, NOMBRES_RANGO, RANGOS_HISTORICO } from '../core/historico';
import { Historico, RangoHistorico } from '../core/modelos';
import { Dinero } from './dinero';
import { GraficoHistorico } from './grafico-historico';

type Estado = { tipo: 'cargando' } | { tipo: 'listo'; h: Historico } | { tipo: 'error' };

/**
 * Histórico compacto de una acción (ms03): selector de rango, gráfico de línea con su
 * promedio o de velas (el selector de tipo es el del propio gráfico) y el promedio,
 * mínimo y máximo del periodo. Se usa en Operar y en el panel lateral del comisionista.
 */
@Component({
  selector: 'aud-panel-historico',
  imports: [DecimalPipe, Dinero, GraficoHistorico, TranslocoPipe],
  template: `
    <div class="cabecera">
      <div class="rangos" role="group" [attr.aria-label]="'accion.temporalidad' | transloco">
        @for (r of rangos; track r) {
          <button
            class="rango"
            type="button"
            [class.activo]="rango() === r"
            [attr.aria-pressed]="rango() === r"
            [attr.title]="nombres[r] | transloco"
            (click)="rango.set(r)"
          >
            {{ r }}
          </button>
        }
      </div>
      @if (historico(); as h) {
        <span
          class="variacion"
          [class.positivo]="h.variacion >= 0"
          [class.negativo]="h.variacion < 0"
        >
          {{ h.variacion >= 0 ? '+' : '' }}{{ h.variacionPct | number: '1.2-2' }} %
        </span>
      }
    </div>
    @switch (estado().tipo) {
      @case ('cargando') {
        <p class="texto-suave" role="status">{{ 'accion.cargandoHistorico' | transloco }}</p>
      }
      @case ('error') {
        <p class="texto-suave" role="status">{{ 'accion.errorHistorico' | transloco }}</p>
      }
    }
    @if (historico(); as h) {
      <aud-grafico-historico [historico]="h" />
      <dl class="datos">
        <div>
          <dt>{{ 'accion.promedio' | transloco }}</dt>
          <dd>{{ h.promedio | dinero }}</dd>
        </div>
        <div>
          <dt>{{ 'accion.minimo' | transloco }}</dt>
          <dd>{{ h.minimo | dinero }}</dd>
        </div>
        <div>
          <dt>{{ 'accion.maximo' | transloco }}</dt>
          <dd>{{ h.maximo | dinero }}</dd>
        </div>
      </dl>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 10px;
    }
    .cabecera {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .rangos {
      display: flex;
      gap: 4px;
      padding: 4px;
      border: 1px solid var(--border-default);
      border-radius: 12px;
      background: rgb(8 21 18 / 40%);
    }
    .rango {
      min-width: 36px;
      padding: 5px 7px;
      border: 1px solid transparent;
      border-radius: 8px;
      background: transparent;
      color: var(--texto-suave);
      font: inherit;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
    }
    .rango:hover {
      color: var(--texto);
    }
    .rango.activo {
      border-color: var(--border-active);
      background: rgb(0 212 154 / 12%);
      color: var(--color-mint);
    }
    .variacion {
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .positivo {
      color: var(--positivo);
    }
    .negativo {
      color: var(--negativo);
    }
    .datos {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
      margin: 0;
    }
    .datos dt {
      color: var(--texto-suave);
      font-size: 0.75rem;
    }
    .datos dd {
      margin: 0;
      font-weight: 700;
    }
  `,
})
export class PanelHistorico {
  readonly ticker = input.required<string>();
  readonly rangoInicial = input<RangoHistorico>('1M');

  private readonly precios = inject(HistoricoPrecios);
  protected readonly rangos = RANGOS_HISTORICO;
  protected readonly nombres = NOMBRES_RANGO;
  protected readonly rango = linkedSignal<RangoHistorico>(() => this.rangoInicial());

  protected readonly estado = toSignal(
    combineLatest([toObservable(this.ticker), toObservable(this.rango)]).pipe(
      switchMap(([ticker, rango]) =>
        this.precios.de(ticker, rango).pipe(
          map((h): Estado => ({ tipo: 'listo', h })),
          catchError(() => of<Estado>({ tipo: 'error' })),
          startWith<Estado>({ tipo: 'cargando' }),
        ),
      ),
    ),
    { initialValue: { tipo: 'cargando' } as Estado },
  );
  protected readonly historico = computed(() => {
    const e = this.estado();
    return e.tipo === 'listo' ? e.h : null;
  });
}
