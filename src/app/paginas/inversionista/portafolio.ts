import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { startWith, switchMap } from 'rxjs';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Dinero } from '../../compartido/dinero';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import {
  FondosApi,
  Movimiento,
  Portafolio as PortafolioDatos,
  PortafolioApi,
} from '../../core/trading';
import { TiempoReal } from '../../core/tiempo-real';

/**
 * UI-INV-12 · Portafolio (CU-16 · HU-34 · RF-28): posiciones valorizadas con el último
 * precio de ms03, ganancia o pérdida no realizada y el saldo de ms06. Cada posición
 * muestra su precio de compra (promedio ponderado de ms06), el precio actual y la
 * variación; "Desglose" lista cada compra con su precio y su variación propia.
 */
@Component({
  selector: 'aud-portafolio',
  imports: [DatePipe, DecimalPipe, Dinero, FocoLuz, Revelar, RouterLink, TranslocoPipe],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'portafolio.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'portafolio.subtitulo' | transloco }}</p>
      </div>
      <div class="acciones">
        <a class="boton" routerLink="/app/fondos">{{ 'portafolio.verFondos' | transloco }}</a>
        <a class="boton" routerLink="/app/portafolio/pyg">{{ 'portafolio.verPyg' | transloco }}</a>
        <a class="boton boton--primario" routerLink="/app/operar">{{
          'portafolio.operar' | transloco
        }}</a>
      </div>
    </div>

    @if (error()) {
      <div class="aviso" role="status">{{ 'portafolio.error' | transloco }}</div>
    }
    @if (datos(); as d) {
      <div class="metricas" audRevelar>
        <article class="tarjeta metrica" audFocoLuz>
          <span class="etiqueta">{{ 'portafolio.patrimonio' | transloco }}</span>
          <strong>{{ d.patrimonio | dinero }}</strong>
        </article>
        <article class="tarjeta metrica" audFocoLuz>
          <span class="etiqueta">{{ 'portafolio.valorAcciones' | transloco }}</span>
          <strong>{{ d.valorActual | dinero }}</strong>
        </article>
        <article class="tarjeta metrica" audFocoLuz>
          <span class="etiqueta">{{ 'portafolio.pyg' | transloco }}</span>
          <strong [class.positivo]="d.pygNoRealizada > 0" [class.negativo]="d.pygNoRealizada < 0">
            {{ d.pygNoRealizada | dinero }} ({{ d.pygPct | number: '1.2-2' }} %)
          </strong>
        </article>
        <article class="tarjeta metrica" audFocoLuz>
          <span class="etiqueta">{{ 'portafolio.saldo' | transloco }}</span>
          <strong>{{ d.saldo.disponible | dinero }}</strong>
          <span class="texto-suave">{{
            'portafolio.reservado' | transloco: { monto: (d.saldo.reservado | dinero) }
          }}</span>
        </article>
      </div>

      @if (d.posiciones.length === 0) {
        <section class="tarjeta vacio" audRevelar>
          <svg class="vacio-icono" viewBox="0 0 48 48" aria-hidden="true">
            <path
              d="M6 38h36M10 32l9-10 7 6 12-14"
              fill="none"
              stroke="currentColor"
              stroke-width="2.4"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <circle cx="38" cy="14" r="3" fill="currentColor" />
          </svg>
          <h2>{{ 'portafolio.vacioTitulo' | transloco }}</h2>
          <p class="texto-suave">{{ 'portafolio.vacio' | transloco }}</p>
          <a class="boton boton--primario boton--grande" routerLink="/app/operar">{{
            'portafolio.primeraCompra' | transloco
          }}</a>
        </section>
      } @else {
        <div class="tabla-contenedor" audRevelar>
          <table class="tabla">
            <thead>
              <tr>
                <th>{{ 'portafolio.activo' | transloco }}</th>
                <th class="num">{{ 'portafolio.cantidad' | transloco }}</th>
                <th class="num">{{ 'portafolio.precioCompra' | transloco }}</th>
                <th class="num">{{ 'portafolio.precioActual' | transloco }}</th>
                <th class="num">{{ 'portafolio.variacion' | transloco }}</th>
                <th class="num">{{ 'portafolio.valor' | transloco }}</th>
                <th class="num">{{ 'portafolio.pygPosicion' | transloco }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (p of d.posiciones; track p.ticker) {
                <tr>
                  <td>
                    <a [routerLink]="['/app/acciones', p.ticker]"
                      ><strong>{{ p.ticker }}</strong></a
                    >
                    <div class="texto-suave">{{ p.mercadoCodigo }}</div>
                  </td>
                  <td class="num">
                    {{ p.cantidad }}
                    @if (p.cantidadReservada > 0) {
                      <div class="texto-suave">
                        {{ 'portafolio.enVenta' | transloco: { n: p.cantidadReservada } }}
                      </div>
                    }
                  </td>
                  <td class="num">
                    {{ p.costoPromedio | dinero }}
                    <div class="texto-suave">{{ 'portafolio.promedio' | transloco }}</div>
                  </td>
                  <td class="num">
                    {{ p.precioActual | dinero }}
                    @if (p.precioDesactualizado) {
                      <div class="texto-suave">{{ 'portafolio.desactualizado' | transloco }}</div>
                    }
                  </td>
                  <td
                    class="num"
                    [class.positivo]="(p.pygPct ?? 0) > 0"
                    [class.negativo]="(p.pygPct ?? 0) < 0"
                  >
                    @if (p.pygPct !== null) {
                      {{ p.pygPct > 0 ? '+' : '' }}{{ p.pygPct | number: '1.2-2' }} %
                    } @else {
                      —
                    }
                  </td>
                  <td class="num">{{ p.valorActual ?? p.costo | dinero }}</td>
                  <td
                    class="num"
                    [class.positivo]="(p.pyg ?? 0) > 0"
                    [class.negativo]="(p.pyg ?? 0) < 0"
                  >
                    {{ p.pyg | dinero }}
                  </td>
                  <td class="acciones-fila">
                    <button
                      type="button"
                      class="boton boton--texto"
                      [attr.aria-expanded]="abierta() === p.ticker"
                      (click)="desglosar(p.ticker)"
                    >
                      {{
                        (abierta() === p.ticker
                          ? 'portafolio.ocultarDesglose'
                          : 'portafolio.desglose'
                        ) | transloco
                      }}
                    </button>
                    <a
                      class="boton"
                      routerLink="/app/operar"
                      [queryParams]="{
                        ticker: p.ticker,
                        lado: 'venta',
                        tipoInicial: 'STOP_LOSS',
                        cantidadInicial: p.cantidad,
                      }"
                    >
                      {{ 'portafolio.stopLoss' | transloco }}
                    </a>
                    <a
                      class="boton"
                      routerLink="/app/operar"
                      [queryParams]="{
                        ticker: p.ticker,
                        lado: 'venta',
                        tipoInicial: 'TAKE_PROFIT',
                        cantidadInicial: p.cantidad,
                      }"
                    >
                      {{ 'portafolio.takeProfit' | transloco }}
                    </a>
                  </td>
                </tr>
                @if (abierta() === p.ticker) {
                  <tr class="desglose">
                    <td colspan="8">
                      @switch (compras().estado) {
                        @case ('cargando') {
                          <p class="texto-suave" role="status">
                            {{ 'portafolio.cargandoCompras' | transloco }}
                          </p>
                        }
                        @case ('error') {
                          <p class="texto-suave" role="status">
                            {{ 'portafolio.errorCompras' | transloco }}
                          </p>
                        }
                        @default {
                          @if (compras().lista.length === 0) {
                            <p class="texto-suave">{{ 'portafolio.sinCompras' | transloco }}</p>
                          } @else {
                            <table class="subtabla">
                              <caption class="texto-suave">
                                {{
                                  'portafolio.desgloseAyuda'
                                    | transloco: { promedio: (p.costoPromedio | dinero) }
                                }}
                              </caption>
                              <thead>
                                <tr>
                                  <th>{{ 'portafolio.fechaCompra' | transloco }}</th>
                                  <th class="num">{{ 'portafolio.cantidad' | transloco }}</th>
                                  <th class="num">{{ 'portafolio.precioCompra' | transloco }}</th>
                                  <th class="num">{{ 'portafolio.variacion' | transloco }}</th>
                                </tr>
                              </thead>
                              <tbody>
                                @for (c of compras().lista; track c.id) {
                                  @let v = variacion(c.precio, p.precioActual);
                                  <tr>
                                    <td>{{ c.ocurridoEn | date: 'medium' }}</td>
                                    <td class="num">{{ c.cantidad }}</td>
                                    <td class="num">{{ c.precio | dinero }}</td>
                                    <td
                                      class="num"
                                      [class.positivo]="(v ?? 0) > 0"
                                      [class.negativo]="(v ?? 0) < 0"
                                    >
                                      @if (v !== null) {
                                        {{ v > 0 ? '+' : '' }}{{ v | number: '1.2-2' }} %
                                      } @else {
                                        —
                                      }
                                    </td>
                                  </tr>
                                }
                              </tbody>
                            </table>
                          }
                        }
                      }
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      }
    } @else if (!error()) {
      <p class="texto-suave" role="status">{{ 'portafolio.cargando' | transloco }}</p>
    }
  `,
  styles: `
    .encabezado {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .acciones {
      display: flex;
      gap: 8px;
    }
    .metricas {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
      margin-bottom: 20px;
    }
    .metrica {
      display: grid;
      gap: 6px;
    }
    .metrica strong {
      font-size: 1.25rem;
    }
    .vacio {
      display: grid;
      justify-items: center;
      gap: 10px;
      max-width: 520px;
      margin: 32px auto;
      padding: 40px 24px;
      text-align: center;
    }
    .vacio h2,
    .vacio p {
      margin: 0;
    }
    .vacio .boton--grande {
      margin-top: 10px;
      padding: 12px 28px;
      font-size: 1rem;
    }
    .vacio-icono {
      width: 56px;
      height: 56px;
      color: var(--primario);
      filter: drop-shadow(0 0 12px var(--glow-green));
    }
    .acciones-fila {
      display: flex;
      gap: 6px;
      justify-content: flex-end;
      white-space: nowrap;
    }
    .desglose > td {
      background: rgb(8 21 18 / 35%);
    }
    .subtabla {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.9rem;
    }
    .subtabla caption {
      padding-bottom: 8px;
      text-align: left;
      font-size: 0.85rem;
    }
    .subtabla th,
    .subtabla td {
      padding: 6px 10px;
      border-bottom: 1px solid var(--border-default);
      text-align: left;
    }
    .subtabla th {
      color: var(--texto-suave);
      font-size: 0.72rem;
      text-transform: uppercase;
    }
    .subtabla .num {
      text-align: right;
    }
    .tabla-contenedor {
      overflow-x: auto;
    }
    .num {
      text-align: right;
    }
    .positivo {
      color: var(--positivo);
    }
    .negativo {
      color: var(--negativo);
    }
  `,
})
export class Portafolio {
  protected readonly datos = signal<PortafolioDatos | null>(null);
  protected readonly error = signal(false);
  /** Ticker con el desglose abierto. */
  protected readonly abierta = signal<string | null>(null);
  protected readonly compras = signal<{
    estado: 'cargando' | 'listo' | 'error';
    lista: Movimiento[];
  }>({ estado: 'cargando', lista: [] });

  private readonly fondos = inject(FondosApi);
  private readonly destruir = inject(DestroyRef);

  protected desglosar(ticker: string): void {
    if (this.abierta() === ticker) {
      this.abierta.set(null);
      return;
    }
    this.abierta.set(ticker);
    this.compras.set({ estado: 'cargando', lista: [] });
    this.fondos
      .compras(ticker)
      .pipe(takeUntilDestroyed(this.destruir))
      .subscribe({
        next: (lista) => {
          if (this.abierta() === ticker) {
            this.compras.set({ estado: 'listo', lista });
          }
        },
        error: () => this.compras.set({ estado: 'error', lista: [] }),
      });
  }

  /** Variación (%) del precio actual frente al de una compra; null sin alguno de los dos. */
  protected variacion(compra: number | null, actual: number | null): number | null {
    if (compra === null || actual === null || compra === 0) {
      return null;
    }
    return ((actual - compra) / compra) * 100;
  }

  constructor() {
    const api = inject(PortafolioApi);
    // Se vuelve a pedir con cada cambio de saldo o de posición en vivo (ms13). La
    // valorización a precio de mercado no viaja en el evento: la calcula ms06.
    inject(TiempoReal)
      .cambios('saldo')
      .pipe(
        startWith(undefined),
        switchMap(() => api.portafolio()),
        takeUntilDestroyed(),
      )
      .subscribe({
        next: (p) => {
          this.datos.set(p);
          this.error.set(false);
        },
        error: () => this.error.set(true),
      });
  }
}
