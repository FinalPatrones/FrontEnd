import { DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { startWith, switchMap } from 'rxjs';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Dinero } from '../../compartido/dinero';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { Portafolio as PortafolioDatos, PortafolioApi } from '../../core/trading';
import { TiempoReal } from '../../core/tiempo-real';

/**
 * UI-INV-12 · Portafolio (CU-16 · HU-34 · RF-28): posiciones valorizadas con el último
 * precio de ms03, ganancia o pérdida no realizada y el saldo de ms06.
 */
@Component({
  selector: 'aud-portafolio',
  imports: [DecimalPipe, Dinero, FocoLuz, Revelar, RouterLink, TranslocoPipe],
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
          <p>{{ 'portafolio.vacio' | transloco }}</p>
          <a class="boton boton--primario" routerLink="/app/operar">{{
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
                <th class="num">{{ 'portafolio.costoPromedio' | transloco }}</th>
                <th class="num">{{ 'portafolio.precioActual' | transloco }}</th>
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
                  <td class="num">{{ p.costoPromedio | dinero }}</td>
                  <td class="num">
                    {{ p.precioActual | dinero }}
                    @if (p.precioDesactualizado) {
                      <div class="texto-suave">{{ 'portafolio.desactualizado' | transloco }}</div>
                    }
                  </td>
                  <td class="num">{{ p.valorActual ?? p.costo | dinero }}</td>
                  <td
                    class="num"
                    [class.positivo]="(p.pyg ?? 0) > 0"
                    [class.negativo]="(p.pyg ?? 0) < 0"
                  >
                    {{ p.pyg | dinero }}
                    @if (p.pygPct !== null) {
                      <div>{{ p.pygPct | number: '1.2-2' }} %</div>
                    }
                  </td>
                  <td>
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
      justify-items: start;
      gap: 12px;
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
