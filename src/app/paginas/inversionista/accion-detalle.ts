import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';
import { Dinero } from '../../compartido/dinero';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { GraficoHistorico } from '../../compartido/grafico-historico';
import { CatalogoAcciones } from '../../core/catalogo-acciones';
import { nombreSector } from '../../core/catalogo-mercados';
import { Cotizaciones } from '../../core/cotizaciones';
import {
  HistoricoPrecios,
  NOMBRES_RANGO,
  RANGOS_HISTORICO,
  fechaLarga,
} from '../../core/historico';
import { Accion, Historico, RangoHistorico } from '../../core/modelos';
import { horaEn } from '../../core/reloj';

/** Estado del histórico que entrega ms03. */
type EstadoHistorico =
  | { tipo: 'cargando' }
  | { tipo: 'listo'; historico: Historico }
  | { tipo: 'vacio' }
  | { tipo: 'sin-proveedor' }
  | { tipo: 'error' };

/** Lo que aún no entrega ningún servicio se muestra con una raya, sin inventar valores. */
const SIN_DATO = '—';

@Component({
  selector: 'aud-accion-detalle',
  imports: [DecimalPipe, Dinero, FocoLuz, GraficoHistorico, Revelar, RouterLink],
  template: `
    @if (cotizacion(); as c) {
      <div class="encabezado" audRevelar>
        <div class="activo">
          <span class="simbolo">{{ c.ticker }}</span>
          <div>
            <h1>{{ c.empresa || accion()?.empresa || c.ticker }}</h1>
            <p class="texto-suave">{{ mercado() }} · {{ sector() }}</p>
          </div>
        </div>
        <div class="acciones">
          <button
            class="boton"
            type="button"
            [class.boton--activo]="enWatchlist()"
            [attr.aria-pressed]="enWatchlist()"
            (click)="alternarWatchlist()"
          >
            {{ enWatchlist() ? '★ En watchlist' : '☆ Watchlist' }}
          </button>
          <a class="boton" routerLink="/app/alertas">Crear alerta</a>
          <a
            class="boton boton--vender"
            routerLink="/app/operar"
            [queryParams]="{ ticker: c.ticker, lado: 'venta' }"
            >Vender</a
          >
          <a
            class="boton boton--primario"
            routerLink="/app/operar"
            [queryParams]="{ ticker: c.ticker, lado: 'compra' }"
            >Comprar</a
          >
        </div>
      </div>

      @if (c.desactualizada && avisoVisible()) {
        <div class="aviso aviso--sistema" role="status" audRevelar>
          <span>Dato de las {{ horaDato() }} ET: el proveedor no responde, reintentando.</span>
          <button
            class="cerrar"
            type="button"
            aria-label="Cerrar aviso"
            (click)="avisoVisible.set(false)"
          >
            ×
          </button>
        </div>
      }

      <section class="tarjeta resumen-activo" audRevelar audFocoLuz>
        <div class="precio-principal">
          <span class="etiqueta">Precio actual de mercado</span>
          <div class="precio">{{ c.precio | dinero }}</div>
          <p class="nota-precio texto-suave">
            Lo que compradores y vendedores acuerdan ahora, no un valor intrínseco de la empresa.
            Con el mercado cerrado es el del último cierre. Fuente: IEX (Alpaca).
          </p>
          @if (variacion() !== null && variacionPct() !== null) {
            <div
              class="variacion"
              [class.positivo]="variacion()! >= 0"
              [class.negativo]="variacion()! < 0"
            >
              {{ variacion()! >= 0 ? '+' : '' }}{{ variacion()! | number: '1.2-2' }} ({{
                variacionPct()! >= 0 ? '+' : ''
              }}{{ variacionPct()! | number: '1.2-2' }} %) hoy
            </div>
          } @else {
            <div class="variacion texto-suave">{{ sinDato }} hoy</div>
          }
        </div>
        <div class="metricas-mercado">
          <div class="metrica">
            <span class="etiqueta">Bid</span>
            <strong>{{ c.bid | dinero }}</strong>
          </div>
          <div class="metrica">
            <span class="etiqueta">Ask</span>
            <strong>{{ c.ask | dinero }}</strong>
          </div>
          <div class="metrica">
            <span class="etiqueta">Spread</span>
            <strong>{{ spread() !== null ? (spread() | number: '1.2-2') : sinDato }}</strong>
          </div>
          <div class="metrica">
            <span class="etiqueta">Volumen</span>
            <strong>{{ formatearVolumen(c.volumen) }}</strong>
          </div>
          <div class="metrica">
            <span class="etiqueta">Capitalización</span>
            <strong [attr.title]="'ms03 aún no entrega la capitalización'">{{ sinDato }}</strong>
          </div>
        </div>
      </section>

      <div class="disposicion">
        <section class="tarjeta panel-grafica" audRevelar>
          <div class="cabecera-panel">
            <div>
              <h2>Histórico de precios</h2>
              <p class="texto-suave">
                {{ nombreRango() }} · precios de IEX (Alpaca)
                @if (historico(); as h) {
                  ·
                  <span
                    class="variacion-periodo"
                    [class.positivo]="h.variacion >= 0"
                    [class.negativo]="h.variacion < 0"
                  >
                    {{ h.variacion >= 0 ? '+' : '' }}{{ h.variacionPct | number: '1.2-2' }} % en el
                    periodo
                  </span>
                }
              </p>
            </div>
            <div class="rangos" role="group" aria-label="Temporalidad">
              @for (r of rangos; track r) {
                <button
                  class="rango"
                  type="button"
                  [class.activo]="rango() === r"
                  [attr.aria-pressed]="rango() === r"
                  [attr.title]="nombres[r]"
                  (click)="rango.set(r)"
                >
                  {{ r }}
                </button>
              }
            </div>
          </div>

          @if (historico(); as h) {
            @if (h.desactualizado) {
              <div class="aviso" role="status">
                Histórico guardado a las {{ horaHistorico(h) }} ET: el proveedor no responde.
              </div>
            }
          }
          @if (historico(); as h) {
            <aud-grafico-historico class="lienzo" [historico]="h" />

            <div class="resumen-periodo">
              <div>
                <span class="etiqueta">Promedio del periodo</span>
                <strong>{{ h.promedio | dinero }}</strong>
                <span class="texto-suave detalle-dato">de los precios de cierre</span>
              </div>
              <div>
                <span class="etiqueta">Mínimo del periodo</span>
                <strong>{{ h.minimo | dinero }}</strong>
                <span class="texto-suave detalle-dato">{{ fecha(h.minimoEn) }}</span>
              </div>
              <div>
                <span class="etiqueta">Máximo del periodo</span>
                <strong>{{ h.maximo | dinero }}</strong>
                <span class="texto-suave detalle-dato">{{ fecha(h.maximoEn) }}</span>
              </div>
              <div>
                <span class="etiqueta">Cierre anterior</span>
                <strong>{{ c.cierreAnterior | dinero }}</strong>
              </div>
            </div>
          } @else {
            @switch (estadoHistorico().tipo) {
              @case ('cargando') {
                <p class="texto-suave">Cargando histórico…</p>
              }
              @case ('sin-proveedor') {
                <div class="aviso">
                  El proveedor de datos no responde y aún no hay un histórico guardado. Intenta de
                  nuevo en unos segundos.
                </div>
              }
              @case ('error') {
                <div class="aviso aviso--error">No pudimos cargar el histórico.</div>
              }
              @default {
                <p class="texto-suave">No hay histórico de {{ c.ticker }} para este periodo.</p>
              }
            }
          }
        </section>

        <aside class="panel-lateral">
          <section class="tarjeta panel-posicion" audRevelar audFocoLuz>
            <div class="cabecera-panel">
              <h2>Mi posición</h2>
              <span class="pastilla">{{ sinDato }} acciones</span>
            </div>
            <dl class="lista-datos">
              <div>
                <dt>Precio promedio</dt>
                <dd>{{ sinDato }}</dd>
              </div>
              <div>
                <dt>Valor actual</dt>
                <dd>{{ sinDato }}</dd>
              </div>
              <div>
                <dt>Ganancia / pérdida</dt>
                <dd>{{ sinDato }}</dd>
              </div>
            </dl>
            <a
              class="boton boton--ancho"
              routerLink="/app/operar/condicional"
              [queryParams]="{ ticker: c.ticker }"
              >Configurar Stop Loss / Take Profit</a
            >
          </section>

          <section class="tarjeta panel-ordenes" audRevelar>
            <div class="cabecera-panel">
              <h2>Órdenes activas</h2>
              <a class="enlace" routerLink="/app/ordenes">Ver todas</a>
            </div>
            <div class="lista-ordenes">
              <div class="orden texto-suave">{{ sinDato }}</div>
            </div>
          </section>
        </aside>
      </div>
    } @else {
      <section class="tarjeta estado-vacio" audRevelar>
        <h1>Acción no disponible</h1>
        <p class="texto-suave">No encontramos cotizaciones para {{ ticker() }}.</p>
        <a class="boton" routerLink="/app/mercados">Volver a mercados</a>
      </section>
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
    .activo {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .simbolo {
      display: grid;
      place-items: center;
      width: 54px;
      height: 54px;
      border-radius: 16px;
      background: linear-gradient(135deg, var(--primario), var(--secundario));
      box-shadow: 0 0 24px var(--glow-green);
      color: var(--primario-texto);
      font-size: 1.05rem;
      font-weight: 800;
      letter-spacing: 0.02em;
    }
    h1 {
      margin: 0;
    }
    .activo p {
      margin: 4px 0 0;
    }
    .acciones {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      align-items: center;
    }
    .boton--activo {
      border-color: var(--border-active);
      color: var(--color-mint);
      box-shadow: 0 0 18px var(--glow-green);
    }
    .boton--vender {
      border-color: rgb(248 113 113 / 55%);
      color: var(--negativo);
    }
    .aviso--sistema {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 16px;
      font-size: 0.85rem;
    }
    .cerrar {
      border: none;
      background: transparent;
      color: inherit;
      font-size: 1.1rem;
      line-height: 1;
      cursor: pointer;
    }
    .resumen-activo {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 24px;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .precio-principal {
      min-width: 220px;
    }
    .precio {
      margin: 4px 0;
      font-size: 2.1rem;
      font-weight: 800;
      letter-spacing: -0.03em;
    }
    .variacion {
      font-weight: 600;
    }
    .metricas-mercado {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
      gap: 10px;
      flex: 1;
      min-width: 320px;
    }
    .metrica {
      display: grid;
      gap: 2px;
      padding: 10px 12px;
      border: 1px solid var(--border-default);
      border-radius: 12px;
      background: rgb(8 21 18 / 32%);
    }
    .metrica strong {
      font-size: 0.95rem;
    }
    .disposicion {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 320px;
      gap: 16px;
      align-items: start;
    }
    .cabecera-panel {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
    }
    .cabecera-panel h2 {
      margin: 0;
    }
    .cabecera-panel p {
      margin: 4px 0 0;
      font-size: 0.85rem;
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
      min-width: 38px;
      padding: 6px 8px;
      border: 1px solid transparent;
      border-radius: 8px;
      background: transparent;
      color: var(--texto-suave);
      font: inherit;
      font-size: 0.8rem;
      font-weight: 700;
      cursor: pointer;
      transition:
        background 160ms ease,
        color 160ms ease,
        border-color 160ms ease;
    }
    .rango:hover {
      color: var(--texto);
      background: rgb(255 255 255 / 4%);
    }
    .rango.activo {
      border-color: var(--border-active);
      background: rgb(0 212 154 / 12%);
      color: var(--color-mint);
    }
    .lienzo {
      margin: 16px 0 12px;
    }
    .nota-precio {
      max-width: 34ch;
      margin: 6px 0 0;
      font-size: 0.75rem;
    }
    .detalle-dato {
      font-size: 0.75rem;
    }
    .variacion-periodo {
      font-weight: 700;
    }
    .resumen-periodo {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      padding-top: 14px;
      border-top: 1px solid var(--border-default);
    }
    .resumen-periodo div {
      display: grid;
      gap: 3px;
    }
    .resumen-periodo strong {
      font-size: 0.95rem;
    }
    .panel-lateral {
      display: grid;
      gap: 16px;
    }
    .lista-datos {
      display: grid;
      gap: 10px;
      margin: 16px 0;
    }
    .lista-datos div {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 8px;
      border-bottom: 1px solid rgb(36 59 51 / 65%);
    }
    .lista-datos div:last-child {
      border-bottom: none;
      padding-bottom: 0;
    }
    .lista-datos dt {
      color: var(--texto-suave);
      font-size: 0.85rem;
    }
    .lista-datos dd {
      margin: 0;
      font-weight: 700;
      text-align: right;
    }
    .boton--ancho {
      width: 100%;
    }
    .enlace {
      color: var(--color-mint);
      font-size: 0.8rem;
      font-weight: 600;
      text-decoration: none;
    }
    .enlace:hover {
      text-decoration: underline;
    }
    .lista-ordenes {
      display: grid;
      gap: 10px;
      margin-top: 14px;
    }
    .orden {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 10px 12px;
      border: 1px solid var(--border-default);
      border-radius: 12px;
      background: rgb(8 21 18 / 32%);
    }
    .orden-datos {
      display: grid;
      gap: 2px;
      font-size: 0.85rem;
    }
    .estado-vacio {
      max-width: 520px;
      margin: 48px auto;
      text-align: center;
    }
    .estado-vacio p {
      margin: 12px 0 20px;
    }
    @media (max-width: 900px) {
      .disposicion {
        grid-template-columns: 1fr;
      }
    }
    @media (max-width: 640px) {
      .encabezado,
      .resumen-activo {
        align-items: stretch;
      }
      .acciones {
        width: 100%;
      }
      .acciones .boton {
        flex: 1;
      }
      .metricas-mercado {
        min-width: 100%;
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .resumen-periodo {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
  `,
})
export class AccionDetalle implements OnInit {
  readonly ticker = input.required<string>();

  private readonly cotizaciones = inject(Cotizaciones);
  private readonly precios = inject(HistoricoPrecios);
  private readonly destroyRef = inject(DestroyRef);
  private readonly catalogo = inject(CatalogoAcciones);

  protected readonly rangos = RANGOS_HISTORICO;
  protected readonly nombres = NOMBRES_RANGO;
  protected readonly rango = signal<RangoHistorico>('1M');
  protected readonly enWatchlist = signal(false);
  protected readonly avisoVisible = signal(true);
  protected readonly sinDato = SIN_DATO;

  private readonly simbolo = computed(() => this.ticker().trim().toUpperCase());
  protected readonly cotizacion = computed(() => this.cotizaciones.de(this.simbolo())());
  /** Ficha de la acción en el catálogo de ms02 (empresa, mercado y sector). */
  private readonly catalogoAcciones = toSignal(
    this.catalogo.todas().pipe(catchError(() => of<readonly Accion[]>([]))),
    { initialValue: [] as readonly Accion[] },
  );
  protected readonly accion = computed(() =>
    this.catalogoAcciones().find((a) => a.ticker.toUpperCase() === this.simbolo()),
  );
  protected readonly mercado = computed(() => this.accion()?.codigoMercado || SIN_DATO);
  protected readonly sector = computed(() => {
    const codigo = this.accion()?.sector;
    return codigo ? nombreSector(codigo) : SIN_DATO;
  });
  protected readonly nombreRango = computed(() => NOMBRES_RANGO[this.rango()]);

  /** Histórico real de ms03 (GET /api/historico/{ticker}?rango=), uno por rango elegido. */
  protected readonly estadoHistorico = toSignal(
    combineLatest([toObservable(this.simbolo), toObservable(this.rango)]).pipe(
      switchMap(([ticker, rango]) =>
        this.precios.de(ticker, rango).pipe(
          map((historico): EstadoHistorico => ({ tipo: 'listo', historico })),
          catchError((error: unknown) => of(estadoDeError(error))),
          startWith<EstadoHistorico>({ tipo: 'cargando' }),
        ),
      ),
    ),
    { initialValue: { tipo: 'cargando' } as EstadoHistorico },
  );

  protected readonly historico = computed(() => {
    const e = this.estadoHistorico();
    return e.tipo === 'listo' ? e.historico : null;
  });

  ngOnInit(): void {
    // Sin esto la página solo vería el precio si se llegó desde el dashboard.
    this.cotizaciones.seguir([this.simbolo()], this.destroyRef);
  }
  protected readonly variacion = computed<number | null>(() => {
    const c = this.cotizacion();

    if (!c || c.cierreAnterior === null) {
      return null;
    }

    return c.precio - c.cierreAnterior;
  });

  protected readonly variacionPct = computed<number | null>(() => {
    const c = this.cotizacion();

    if (!c || c.cierreAnterior === null || c.cierreAnterior === 0) {
      return null;
    }

    return ((c.precio - c.cierreAnterior) / c.cierreAnterior) * 100;
  });

  protected readonly spread = computed<number | null>(() => {
    const c = this.cotizacion();

    if (!c || c.ask === null || c.bid === null) {
      return null;
    }

    return c.ask - c.bid;
  });
  protected readonly horaDato = computed(() => {
    const c = this.cotizacion();
    return c ? horaEn(c.obtenido, 'America/New_York') : '';
  });
  protected fecha(valor: Date): string {
    return fechaLarga(valor, this.rango());
  }

  protected horaHistorico(h: Historico): string {
    return horaEn(h.actualizado, 'America/New_York');
  }

  protected alternarWatchlist(): void {
    this.enWatchlist.update((valor) => !valor);
  }

  protected formatearVolumen(valor: number): string {
    if (valor >= 1_000_000_000) {
      return `${(valor / 1_000_000_000).toFixed(1).replace('.', ',')} mil M`;
    }
    if (valor >= 1_000_000) {
      return `${(valor / 1_000_000).toFixed(1).replace('.', ',')} M`;
    }
    if (valor >= 1_000) {
      return `${(valor / 1_000).toFixed(1).replace('.', ',')} K`;
    }
    return String(valor);
  }
}

function estadoDeError(error: unknown): EstadoHistorico {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 404) {
      return { tipo: 'vacio' };
    }
    if (error.status === 503) {
      return { tipo: 'sin-proveedor' };
    }
  }
  return { tipo: 'error' };
}
