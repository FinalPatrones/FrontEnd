import { Numero } from '../../compartido/formato';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Idioma } from '../../core/idioma';
import { Observable, catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';
import { Dinero } from '../../compartido/dinero';
import { FormularioAlerta } from '../../compartido/formulario-alerta';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { EstadisticasActivo } from '../../compartido/estadisticas-activo';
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
import { errorAlertas } from '../../core/alertas';
import { Accion, Historico, RangoHistorico } from '../../core/modelos';
import { WatchlistApi } from '../../core/watchlist';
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
  imports: [
    Dinero,
    EstadisticasActivo,
    FocoLuz,
    FormularioAlerta,
    GraficoHistorico,
    Numero,
    Revelar,
    RouterLink,
    TranslocoPipe,
  ],
  template: `
    @if (cotizacion(); as c) {
      <div class="encabezado" audRevelar>
        <div class="activo">
          <span class="simbolo">{{ c.ticker }}</span>
          <div>
            <h1>{{ c.empresa || accion()?.empresa || c.ticker }}</h1>
            <p class="texto-suave">{{ mercado() }} · {{ sector() | transloco }}</p>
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
            {{ (enWatchlist() ? 'accion.enWatchlist' : 'accion.watchlist') | transloco }}
          </button>
          <button
            class="boton"
            type="button"
            [class.boton--activo]="alertaAbierta()"
            [attr.aria-expanded]="alertaAbierta()"
            aria-controls="panel-alerta"
            (click)="alertaAbierta.set(!alertaAbierta())"
          >
            🔔 {{ 'accion.crearAlerta' | transloco }}
          </button>
          <a
            class="boton boton--vender"
            routerLink="/app/operar"
            [queryParams]="{ ticker: c.ticker, lado: 'venta' }"
            >{{ 'accion.vender' | transloco }}</a
          >
          <a
            class="boton boton--primario"
            routerLink="/app/operar"
            [queryParams]="{ ticker: c.ticker, lado: 'compra' }"
            >{{ 'accion.comprar' | transloco }}</a
          >
        </div>
      </div>

      @if (alertaAbierta()) {
        <section id="panel-alerta" class="tarjeta panel-alerta" audRevelar>
          <div class="cabecera-panel">
            <h2>{{ 'alertas.tituloPanel' | transloco: { ticker: c.ticker } }}</h2>
            <button
              class="cerrar"
              type="button"
              [attr.aria-label]="'alertas.cerrarPanel' | transloco"
              (click)="alertaAbierta.set(false)"
            >
              ×
            </button>
          </div>
          <aud-formulario-alerta [ticker]="c.ticker" [fijo]="true" />
        </section>
      }

      @if (c.desactualizada && avisoVisible()) {
        <div class="aviso aviso--sistema" role="status" audRevelar>
          <span>{{ 'cotizacion.desactualizada' | transloco: { hora: horaDato() } }}</span>
          <button
            class="cerrar"
            type="button"
            [attr.aria-label]="'accion.cerrarAviso' | transloco"
            (click)="avisoVisible.set(false)"
          >
            ×
          </button>
        </div>
      }

      <section class="tarjeta resumen-activo" audRevelar audFocoLuz>
        <div class="precio-principal">
          <span class="etiqueta">{{ 'accion.precioActual' | transloco }}</span>
          <div class="precio">{{ c.precio | dinero }}</div>
          <p class="nota-precio texto-suave">
            {{ 'accion.notaPrecio' | transloco }}
          </p>
          @if (variacion() !== null && variacionPct() !== null) {
            <div
              class="variacion"
              [class.positivo]="variacion()! >= 0"
              [class.negativo]="variacion()! < 0"
            >
              {{ variacion()! >= 0 ? '+' : '' }}{{ variacion()! | numero: '1.2-2' }} ({{
                variacionPct()! >= 0 ? '+' : ''
              }}{{ variacionPct()! | numero: '1.2-2' }} %) {{ 'accion.hoy' | transloco }}
            </div>
          } @else {
            <div class="variacion texto-suave">{{ sinDato }} {{ 'accion.hoy' | transloco }}</div>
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
            <strong>{{ spread() !== null ? (spread() | numero: '1.2-2') : sinDato }}</strong>
          </div>
          <div class="metrica">
            <span class="etiqueta">{{ 'accion.volumen' | transloco }}</span>
            <strong>{{ formatearVolumen(c.volumen) }}</strong>
          </div>
          <div class="metrica">
            <span class="etiqueta">{{ 'accion.capitalizacion' | transloco }}</span>
            <strong [attr.title]="'accion.sinCapitalizacion' | transloco">{{ sinDato }}</strong>
          </div>
        </div>
      </section>

      <div class="disposicion">
        <section class="tarjeta panel-grafica" audRevelar>
          <div class="cabecera-panel">
            <div>
              <h2>{{ 'accion.historico' | transloco }}</h2>
              <p class="texto-suave">
                {{ nombreRango() | transloco }} · {{ 'accion.preciosIex' | transloco }}
                @if (historico(); as h) {
                  ·
                  <span
                    class="variacion-periodo"
                    [class.positivo]="h.variacion >= 0"
                    [class.negativo]="h.variacion < 0"
                  >
                    {{ h.variacion >= 0 ? '+' : '' }}{{ h.variacionPct | numero: '1.2-2' }} %
                    {{ 'accion.enPeriodo' | transloco }}
                  </span>
                }
              </p>
            </div>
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
          </div>

          @if (historico(); as h) {
            @if (h.desactualizado) {
              <div class="aviso" role="status">
                {{ 'accion.historicoGuardado' | transloco: { hora: horaHistorico(h) } }}
              </div>
            }
          }
          @if (historico(); as h) {
            <aud-grafico-historico class="lienzo" [historico]="h" />

            <div class="resumen-periodo">
              <div>
                <span class="etiqueta">{{ 'accion.promedio' | transloco }}</span>
                <strong>{{ h.promedio | dinero }}</strong>
                <span class="texto-suave detalle-dato">{{ 'accion.deCierre' | transloco }}</span>
              </div>
              <div>
                <span class="etiqueta">{{ 'accion.minimo' | transloco }}</span>
                <strong>{{ h.minimo | dinero }}</strong>
                <span class="texto-suave detalle-dato">{{ fecha(h.minimoEn) }}</span>
              </div>
              <div>
                <span class="etiqueta">{{ 'accion.maximo' | transloco }}</span>
                <strong>{{ h.maximo | dinero }}</strong>
                <span class="texto-suave detalle-dato">{{ fecha(h.maximoEn) }}</span>
              </div>
              <div>
                <span class="etiqueta">{{ 'accion.cierreAnterior' | transloco }}</span>
                <strong>{{ c.cierreAnterior | dinero }}</strong>
              </div>
              @if (h.desviacion !== null) {
                <div>
                  <span class="etiqueta">{{ 'accion.desviacion' | transloco }}</span>
                  <strong>{{ h.desviacion | dinero }}</strong>
                </div>
              }
              @if (h.volatilidadPct !== null) {
                <div>
                  <span class="etiqueta">{{ 'accion.volatilidad' | transloco }}</span>
                  <strong>{{ h.volatilidadPct | numero: '1.2-2' }} %</strong>
                  <span class="texto-suave detalle-dato">{{ 'accion.porBarra' | transloco }}</span>
                </div>
              }
              @if (h.entropia !== null) {
                <div>
                  <span class="etiqueta">{{ 'accion.entropia' | transloco }}</span>
                  <strong>{{ h.entropia | numero: '1.2-2' }}</strong>
                  <span class="texto-suave detalle-dato">{{
                    'accion.entropiaEscala' | transloco
                  }}</span>
                </div>
              }
            </div>
          } @else {
            @switch (estadoHistorico().tipo) {
              @case ('cargando') {
                <p class="texto-suave">{{ 'accion.cargandoHistorico' | transloco }}</p>
              }
              @case ('sin-proveedor') {
                <div class="aviso">
                  {{ 'accion.sinProveedor' | transloco }}
                </div>
              }
              @case ('error') {
                <div class="aviso aviso--error">{{ 'accion.errorHistorico' | transloco }}</div>
              }
              @default {
                <p class="texto-suave">
                  {{ 'accion.sinHistorico' | transloco: { ticker: c.ticker } }}
                </p>
              }
            }
          }
        </section>

        <aside class="panel-lateral">
          <section class="tarjeta panel-posicion" audRevelar audFocoLuz>
            <div class="cabecera-panel">
              <h2>{{ 'accion.miPosicion' | transloco }}</h2>
              <span class="pastilla">{{ 'operar.nAcciones' | transloco: { n: sinDato } }}</span>
            </div>
            <dl class="lista-datos">
              <div>
                <dt>{{ 'accion.precioPromedio' | transloco }}</dt>
                <dd>{{ sinDato }}</dd>
              </div>
              <div>
                <dt>{{ 'accion.valorActual' | transloco }}</dt>
                <dd>{{ sinDato }}</dd>
              </div>
              <div>
                <dt>{{ 'accion.gananciaPerdida' | transloco }}</dt>
                <dd>{{ sinDato }}</dd>
              </div>
            </dl>
            <a
              class="boton boton--ancho"
              routerLink="/app/operar/condicional"
              [queryParams]="{ ticker: c.ticker }"
              >{{ 'accion.configurar' | transloco }}</a
            >
          </section>

          <section class="tarjeta panel-ordenes" audRevelar>
            <div class="cabecera-panel">
              <h2>{{ 'accion.ordenesActivas' | transloco }}</h2>
              <a class="enlace" routerLink="/app/ordenes">{{ 'accion.verTodas' | transloco }}</a>
            </div>
            <div class="lista-ordenes">
              <div class="orden texto-suave">{{ sinDato }}</div>
            </div>
          </section>
        </aside>
      </div>

      <section class="tarjeta panel-estadisticas" audRevelar>
        <aud-estadisticas-activo [ticker]="c.ticker" />
      </section>
    } @else {
      <section class="tarjeta estado-vacio" audRevelar>
        <h1>{{ 'accion.noDisponible' | transloco }}</h1>
        <p class="texto-suave">{{ 'accion.sinCotizaciones' | transloco: { ticker: ticker() } }}</p>
        <a class="boton" routerLink="/app/mercados">{{ 'accion.volverMercados' | transloco }}</a>
      </section>
    }
  `,
  styles: `
    .panel-alerta {
      max-width: 560px;
      margin: 0 0 16px auto;
    }
    .panel-alerta h2 {
      margin: 0;
      font-size: 1.05rem;
    }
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
    .panel-estadisticas {
      margin-top: 20px;
    }
  `,
})
export class AccionDetalle implements OnInit {
  readonly ticker = input.required<string>();

  private readonly cotizaciones = inject(Cotizaciones);
  private readonly precios = inject(HistoricoPrecios);
  private readonly destroyRef = inject(DestroyRef);
  private readonly catalogo = inject(CatalogoAcciones);
  private readonly idioma = inject(Idioma);
  private readonly transloco = inject(TranslocoService);
  private readonly watchlist = inject(WatchlistApi);
  private readonly router = inject(Router);

  protected readonly rangos = RANGOS_HISTORICO;
  protected readonly nombres = NOMBRES_RANGO;
  protected readonly rango = signal<RangoHistorico>('1M');
  protected readonly enWatchlist = signal(false);
  protected readonly avisoVisible = signal(true);
  /** Formulario de alerta de precio abierto junto a Comprar y Vender. */
  protected readonly alertaAbierta = signal(false);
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
    // ¿Ya está en la watchlist? Si ms07 no responde o no es premium, el botón queda en "agregar".
    this.watchlist
      .listar()
      .pipe(catchError(() => of(null)))
      .subscribe((w) =>
        this.enWatchlist.set(!!w?.acciones.some((a) => a.ticker === this.simbolo())),
      );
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
    return fechaLarga(valor, this.rango(), this.idioma.locale());
  }

  protected horaHistorico(h: Historico): string {
    return horaEn(h.actualizado, 'America/New_York');
  }

  /** Agrega o quita la acción de la watchlist de ms07 (AUD-168). Sin premium, va al muro. */
  protected alternarWatchlist(): void {
    const ticker = this.simbolo();
    const estaba = this.enWatchlist();
    this.enWatchlist.set(!estaba);
    const peticion: Observable<unknown> = estaba
      ? this.watchlist.quitar(ticker)
      : this.watchlist.agregar(ticker);
    peticion.subscribe({
      error: (e: unknown) => {
        this.enWatchlist.set(estaba);
        if (errorAlertas(e).codigo === 'premium_requerido') {
          this.router.navigateByUrl('/app/premium').catch(() => false);
        }
      },
    });
  }

  protected formatearVolumen(valor: number): string {
    const uno = (v: number) =>
      v.toLocaleString(this.idioma.locale(), {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      });
    if (valor >= 1_000_000_000) {
      return `${uno(valor / 1_000_000_000)} ${this.transloco.translate('accion.milMillones')}`;
    }
    if (valor >= 1_000_000) {
      return `${uno(valor / 1_000_000)} M`;
    }
    if (valor >= 1_000) {
      return `${uno(valor / 1_000)} K`;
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
