import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';
import {
  EstadisticasActivo as Estadisticas,
  IndicadoresActivo,
  VENTANAS,
  VentanaEstadisticas,
} from '../core/indicadores';
import { Dinero } from './dinero';
import { Numero } from './formato';

type Estado =
  { tipo: 'cargando' } | { tipo: 'listo'; e: Estadisticas } | { tipo: 'vacio' } | { tipo: 'error' };

/**
 * Estadísticas del activo (S5-10b · HU-21): media, dispersión, volatilidad, medias
 * móviles, entropía y comportamiento medio de la serie diaria que guarda ms03,
 * por ventana de 1, 3, 6 o 12 meses.
 */
@Component({
  selector: 'aud-estadisticas-activo',
  imports: [Dinero, Numero, TranslocoPipe],
  template: `
    <div class="cabecera">
      <div>
        <h2>{{ 'estadisticas.titulo' | transloco }}</h2>
        <p class="texto-suave">{{ 'estadisticas.subtitulo' | transloco }}</p>
      </div>
      <div class="ventanas" role="group" [attr.aria-label]="'estadisticas.ventana' | transloco">
        @for (v of ventanas; track v) {
          <button
            class="opcion"
            type="button"
            [class.activo]="ventana() === v"
            [attr.aria-pressed]="ventana() === v"
            (click)="ventana.set(v)"
          >
            {{ v }}
          </button>
        }
      </div>
    </div>

    @switch (estado().tipo) {
      @case ('cargando') {
        <p class="texto-suave" role="status">{{ 'estadisticas.cargando' | transloco }}</p>
      }
      @case ('vacio') {
        <p class="texto-suave">{{ 'estadisticas.sinDatos' | transloco }}</p>
      }
      @case ('error') {
        <div class="aviso aviso--error">{{ 'estadisticas.error' | transloco }}</div>
      }
    }
    @if (datos(); as e) {
      @if (e.desactualizado) {
        <div class="aviso" role="status">{{ 'estadisticas.desactualizadas' | transloco }}</div>
      }
      <p class="texto-suave periodo">
        {{ 'estadisticas.sesiones' | transloco: { n: e.sesiones } }}
      </p>
      <dl class="metricas">
        <div>
          <dt>{{ 'estadisticas.media' | transloco }}</dt>
          <dd>{{ e.media | dinero }}</dd>
        </div>
        <div>
          <dt>{{ 'estadisticas.desviacion' | transloco }}</dt>
          <dd>{{ e.desviacion | dinero }}</dd>
        </div>
        <div>
          <dt>{{ 'estadisticas.varianza' | transloco }}</dt>
          <dd>{{ valor(e.varianza, '1.2-4') }}</dd>
        </div>
        <div>
          <dt>{{ 'estadisticas.volatilidadDiaria' | transloco }}</dt>
          <dd>{{ pct(e.volatilidadDiariaPct) }}</dd>
        </div>
        <div>
          <dt>{{ 'estadisticas.volatilidadAnual' | transloco }}</dt>
          <dd>{{ pct(e.volatilidadAnualPct) }}</dd>
        </div>
        <div>
          <dt>{{ 'estadisticas.entropia' | transloco }}</dt>
          <dd>
            @if (e.entropiaNormalizada !== null) {
              <span class="barra" aria-hidden="true"
                ><span [style.width.%]="e.entropiaNormalizada * 100"></span
              ></span>
              {{ e.entropiaNormalizada | numero: '1.2-2' }}
            } @else {
              —
            }
          </dd>
        </div>
      </dl>

      <h3>{{ 'estadisticas.mediasMoviles' | transloco }}</h3>
      <dl class="metricas">
        <div>
          <dt>SMA 20</dt>
          <dd>{{ e.sma20 | dinero }}</dd>
        </div>
        <div>
          <dt>SMA 50</dt>
          <dd>{{ e.sma50 | dinero }}</dd>
        </div>
        <div>
          <dt>SMA 200</dt>
          <dd>{{ e.sma200 | dinero }}</dd>
        </div>
      </dl>

      <h3>{{ 'estadisticas.comportamiento' | transloco }}</h3>
      <dl class="metricas">
        <div>
          <dt>{{ 'estadisticas.rendimientoMedio' | transloco }}</dt>
          <dd>{{ pct(e.rendimientoMedioPct, true) }}</dd>
        </div>
        <div>
          <dt>{{ 'estadisticas.cambioMedio' | transloco }}</dt>
          <dd>{{ pct(e.cambioAbsolutoMedioPct) }}</dd>
        </div>
        <div>
          <dt>{{ 'estadisticas.rangoMedio' | transloco }}</dt>
          <dd>{{ pct(e.rangoMedioPct) }}</dd>
        </div>
        <div>
          <dt>{{ 'estadisticas.volumenMedio' | transloco }}</dt>
          <dd>{{ valor(e.volumenMedio, '1.0-0') }}</dd>
        </div>
      </dl>
      <p class="texto-suave nota">{{ 'estadisticas.nota' | transloco }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .cabecera {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 8px;
    }
    h2 {
      margin: 0;
    }
    h3 {
      margin: 18px 0 8px;
      font-size: 0.95rem;
    }
    .cabecera p,
    .periodo {
      margin: 4px 0 0;
      font-size: 0.85rem;
    }
    .ventanas {
      display: flex;
      gap: 4px;
    }
    .opcion {
      min-width: 40px;
      padding: 4px 10px;
      border: 1px solid var(--border-default);
      border-radius: 8px;
      background: transparent;
      color: var(--texto-suave);
      cursor: pointer;
    }
    .opcion.activo {
      border-color: var(--border-active);
      color: var(--texto);
      box-shadow: 0 0 0 2px var(--glow-green);
    }
    .metricas {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      margin: 10px 0 0;
    }
    .metricas div {
      padding: 10px 12px;
      border: 1px solid var(--border-default);
      border-radius: 10px;
    }
    dt {
      color: var(--texto-suave);
      font-size: 0.78rem;
    }
    dd {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 4px 0 0;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .barra {
      flex: 1;
      max-width: 80px;
      height: 6px;
      border-radius: 3px;
      background: var(--border-default);
      overflow: hidden;
    }
    .barra span {
      display: block;
      height: 100%;
      background: var(--positivo);
    }
    .nota {
      margin: 14px 0 0;
      font-size: 0.78rem;
    }
    @media (max-width: 640px) {
      .metricas {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
  `,
})
export class EstadisticasActivo {
  readonly ticker = input.required<string>();

  private readonly api = inject(IndicadoresActivo);
  private readonly numero = new Numero();
  protected readonly ventanas = VENTANAS;
  protected readonly ventana = signal<VentanaEstadisticas>('3M');

  protected readonly estado = toSignal(
    combineLatest([toObservable(this.ticker), toObservable(this.ventana)]).pipe(
      switchMap(([ticker, ventana]) =>
        this.api.estadisticas(ticker.trim().toUpperCase(), ventana).pipe(
          map((e): Estado => (e ? { tipo: 'listo', e } : { tipo: 'vacio' })),
          catchError((error: unknown) =>
            of<Estado>(
              error instanceof HttpErrorResponse && error.status === 404
                ? { tipo: 'vacio' }
                : { tipo: 'error' },
            ),
          ),
          startWith<Estado>({ tipo: 'cargando' }),
        ),
      ),
    ),
    { initialValue: { tipo: 'cargando' } as Estado },
  );

  protected readonly datos = computed(() => {
    const e = this.estado();
    return e.tipo === 'listo' ? e.e : null;
  });

  protected valor(v: number | null, formato: string): string {
    return (v === null ? null : this.numero.transform(v, formato)) ?? '—';
  }

  protected pct(v: number | null, signo = false): string {
    if (v === null) {
      return '—';
    }
    return `${signo && v > 0 ? '+' : ''}${this.numero.transform(v, '1.2-2') ?? '—'} %`;
  }
}
