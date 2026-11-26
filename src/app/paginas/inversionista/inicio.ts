import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { TranslocoPipe } from '@jsverse/transloco';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import { CotizacionEnVivo } from '../../compartido/cotizacion-en-vivo';
import { Dinero } from '../../compartido/dinero';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { Lista } from '../../compartido/formato';
import { CatalogoAcciones, sectorMs02 } from '../../core/catalogo-acciones';
import { SECTORES as SECTORES_REGISTRO } from '../../core/catalogos-registro';
import { Cotizaciones } from '../../core/cotizaciones';
import { Cuenta } from '../../core/cuenta';
import { Accion } from '../../core/modelos';
import { Sesion } from '../../core/sesion';
import { Portafolio as PortafolioDatos, PortafolioApi } from '../../core/trading';
import { WatchlistApi } from '../../core/watchlist';

/** Acciones por sector en el dashboard. */
const POR_SECTOR = 6;
/** Sin intereses guardados en ms01 se muestran estos (códigos de ms02). */
const SECTORES_POR_DEFECTO = ['TECNOLOGIA', 'FINANCIERO'];
/** Si ms02 no responde: la lista fija de antes, para que el dashboard siga teniendo precios. */
const RESPALDO: readonly Accion[] = [
  ['AAPL', 'TECNOLOGIA'],
  ['MSFT', 'TECNOLOGIA'],
  ['NVDA', 'TECNOLOGIA'],
  ['GOOGL', 'TECNOLOGIA'],
  ['JPM', 'FINANCIERO'],
  ['BAC', 'FINANCIERO'],
  ['GS', 'FINANCIERO'],
  ['V', 'FINANCIERO'],
].map(([ticker, sector]) => ({ ticker, empresa: '', sector, codigoMercado: '', habilitada: true }));

/** Nombre de un sector de ms02 a partir del catálogo del registro (FINANCIERO → Finanzas). */
const NOMBRE_SECTOR: Readonly<Record<string, string>> = Object.fromEntries(
  SECTORES_REGISTRO.map((s) => [sectorMs02(s.codigo), s.nombre]),
);

interface SectorTablero {
  codigo: string;
  nombre: string;
  acciones: Accion[];
}

/**
 * UI-INV-01 · Dashboard: resumen del portafolio (ms06) y de la watchlist (ms07, premium)
 * arriba, y debajo los sectores de interés (ms01) con acciones del catálogo (ms02) y
 * cotizaciones (ms03, cada 15 s). El chat con el comisionista y el acceso a la interfaz
 * de comisionista están en el botón flotante del layout.
 */
@Component({
  selector: 'aud-inicio-inversionista',
  imports: [
    CotizacionEnVivo,
    DecimalPipe,
    Dinero,
    FocoLuz,
    Lista,
    Revelar,
    RouterLink,
    TranslocoPipe,
  ],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <span class="etiqueta bienvenida-etiqueta">{{
          'inicio.resumenFinanciero' | transloco
        }}</span>
        <h1>{{ 'inicio.hola' | transloco: { nombre: primerNombre() } }}</h1>
        @if (sectores().length > 0) {
          <p class="texto-suave">
            {{ (conIntereses() ? 'inicio.tusSectores' : 'inicio.destacados') | transloco }}:
            {{ nombresSectores() | lista }}
            @if (!conIntereses()) {
              · <a routerLink="/app/perfil">{{ 'inicio.eligeTuyos' | transloco }}</a>
            }
          </p>
        }
      </div>
      <div class="acciones">
        <a class="boton" routerLink="/app/operar" [queryParams]="{ lado: 'venta' }">{{
          'inicio.vender' | transloco
        }}</a>
        <a
          class="boton boton--primario"
          routerLink="/app/operar"
          [queryParams]="{ lado: 'compra' }"
          >{{ 'inicio.comprar' | transloco }}</a
        >
      </div>
    </div>

    @switch (cotizaciones.estado()) {
      @case ('proveedor-caido') {
        <div class="aviso" role="status">
          {{ 'inicio.proveedorCaido' | transloco }}
        </div>
      }
      @case ('error') {
        <div class="aviso" role="status">
          {{ 'inicio.errorCotizaciones' | transloco }}
        </div>
      }
    }
    @if (catalogoCaido()) {
      <div class="aviso" role="status">
        {{ 'inicio.catalogoCaido' | transloco }}
      </div>
    }

    <div class="resumen" audRevelar>
      <section
        class="tarjeta bloque bloque-patrimonio"
        [attr.aria-label]="'inicio.miPortafolio' | transloco"
      >
        <header>
          <h2>{{ 'inicio.miPortafolio' | transloco }}</h2>
          <a class="boton boton--texto" routerLink="/app/portafolio">{{
            'inicio.verTodo' | transloco
          }}</a>
        </header>
        @if (portafolio(); as p) {
          <div class="cifras">
            <div class="patrimonio">
              <span class="etiqueta">{{ 'portafolio.patrimonio' | transloco }}</span>
              <strong>{{ p.patrimonio | dinero }}</strong>
            </div>
            <div class="resultado">
              <span class="etiqueta">{{ 'portafolio.pyg' | transloco }}</span>
              <strong
                [class.positivo]="p.pygNoRealizada > 0"
                [class.negativo]="p.pygNoRealizada < 0"
              >
                {{ p.pygNoRealizada | dinero }} ({{ p.pygPct | number: '1.2-2' }} %)
              </strong>
            </div>
            <div class="saldo-disponible">
              <span class="etiqueta">{{ 'portafolio.saldo' | transloco }}</span>
              <strong>{{ p.saldo.disponible | dinero }}</strong>
            </div>
          </div>
          @if (p.posiciones.length === 0) {
            <p class="texto-suave">{{ 'inicio.portafolioVacio' | transloco }}</p>
          } @else {
            <ul class="lista">
              @for (x of p.posiciones.slice(0, 5); track x.ticker) {
                <li>
                  <a [routerLink]="['/app/acciones', x.ticker]"
                    ><strong>{{ x.ticker }}</strong></a
                  >
                  <span class="texto-suave">{{ x.cantidad }} × {{ x.costoPromedio | dinero }}</span>
                  <span
                    class="num"
                    [class.positivo]="(x.pygPct ?? 0) > 0"
                    [class.negativo]="(x.pygPct ?? 0) < 0"
                  >
                    @if (x.pygPct !== null) {
                      {{ x.pygPct > 0 ? '+' : '' }}{{ x.pygPct | number: '1.2-2' }} %
                    } @else {
                      —
                    }
                  </span>
                </li>
              }
            </ul>
          }
        } @else if (portafolioError()) {
          <p class="texto-suave">{{ 'portafolio.error' | transloco }}</p>
        } @else {
          <p class="texto-suave" role="status">{{ 'portafolio.cargando' | transloco }}</p>
        }
      </section>

      <section class="tarjeta bloque" [attr.aria-label]="'inicio.miWatchlist' | transloco">
        <header>
          <h2>{{ 'inicio.miWatchlist' | transloco }}</h2>
          @if (watchlist() !== 'premium') {
            <a class="boton boton--texto" routerLink="/app/watchlist">{{
              'inicio.verTodo' | transloco
            }}</a>
          }
        </header>
        @switch (watchlist()) {
          @case ('cargando') {
            <p class="texto-suave" role="status">{{ 'watchlist.cargando' | transloco }}</p>
          }
          @case ('premium') {
            <div class="vacio-bloque">
              <p class="texto-suave">{{ 'watchlist.premiumTexto' | transloco }}</p>
              <a class="boton" routerLink="/app/premium">{{
                'alertas.conocerPremium' | transloco
              }}</a>
            </div>
          }
          @case ('error') {
            <p class="texto-suave">{{ 'watchlist.errorCarga' | transloco }}</p>
          }
          @default {
            @if (tickersWatchlist().length === 0) {
              <div class="vacio-bloque">
                <p class="texto-suave">{{ 'watchlist.vacio' | transloco }}</p>
                <a class="boton boton--primario" routerLink="/app/watchlist">{{
                  'watchlist.boton' | transloco
                }}</a>
              </div>
            } @else {
              <ul class="lista">
                @for (t of tickersWatchlist().slice(0, 6); track t) {
                  @let c = cotizacion(t)();
                  <li>
                    <a [routerLink]="['/app/acciones', t]"
                      ><strong>{{ t }}</strong></a
                    >
                    <span class="texto-suave empresa">{{ c?.empresa }}</span>
                    <span class="num">
                      {{ c?.precio ?? null | dinero }}
                      @if (c && c.variacionPct !== null) {
                        <small
                          [class.positivo]="c!.variacionPct! >= 0"
                          [class.negativo]="c!.variacionPct! < 0"
                          >{{ c!.variacionPct! >= 0 ? '+' : ''
                          }}{{ c!.variacionPct | number: '1.2-2' }} %</small
                        >
                      }
                    </span>
                  </li>
                }
              </ul>
            }
          }
        }
      </section>
    </div>

    @if (cargando()) {
      <p class="texto-suave cargando" role="status">{{ 'inicio.cargando' | transloco }}</p>
    }
    @for (s of sectores(); track s.codigo) {
      <h2 class="titulo-sector" audRevelar>
        <span aria-hidden="true"></span>{{ s.nombre | transloco }}
      </h2>
      <div class="cuadricula">
        @for (a of s.acciones; track a.ticker; let i = $index) {
          @let c = cotizacion(a.ticker)();
          <a
            class="tarjeta"
            audFocoLuz
            audRevelar
            [style.--retraso]="i * 60 + 'ms'"
            [routerLink]="['/app/acciones', a.ticker]"
          >
            @if (c) {
              <aud-cotizacion-en-vivo [cotizacion]="c" />
            } @else {
              <strong>{{ a.ticker }}</strong>
              <div class="texto-suave">{{ a.empresa }}</div>
              <p class="texto-suave sin-dato">
                {{
                  (noEncontrado(a.ticker) ? 'inicio.sinCotizacion' : 'inicio.cargandoPrecio')
                    | transloco
                }}
              </p>
            }
          </a>
        }
      </div>
    }

    @if (fuenteIex()) {
      <p class="texto-suave nota">
        {{ 'inicio.iex' | transloco }}
      </p>
    }
  `,
  styles: `
    .encabezado {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
      padding: clamp(20px, 3vw, 30px);
      border: 1px solid var(--border-default);
      border-radius: 20px;
      background: linear-gradient(120deg, var(--positivo-fondo), var(--aud-acento-suave));
    }
    .encabezado h1 {
      margin: 8px 0 12px;
      background: var(--aud-titulo);
      background-clip: text;
      -webkit-background-clip: text;
      color: transparent;
    }
    .encabezado p {
      max-width: 65ch;
      margin: 0;
    }
    .bienvenida-etiqueta {
      color: var(--aud-turquesa);
      letter-spacing: 0.12em;
    }
    .acciones {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    h2 {
      margin: 24px 0 12px;
    }
    .resumen {
      display: grid;
      grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
      gap: 20px;
      margin-top: 24px;
    }
    .bloque {
      display: grid;
      align-content: start;
      gap: 12px;
      padding: 24px;
      min-width: 0;
    }
    .bloque header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--border-default);
    }
    .bloque h2 {
      margin: 0;
      font-size: 1.1rem;
    }
    .cifras {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
    .cifras div {
      display: grid;
      gap: 6px;
      padding: 16px;
      min-width: 0;
      border-radius: 12px;
      background: var(--positivo-fondo);
    }
    .cifras strong {
      font-size: clamp(1rem, 1.5vw, 1.25rem);
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.035em;
      overflow-wrap: anywhere;
    }
    .cifras .patrimonio {
      grid-column: 1 / -1;
      padding: 22px;
      background: linear-gradient(110deg, var(--positivo-fondo), var(--aud-acento-suave));
      border: 1px solid var(--border-default);
    }
    .patrimonio strong {
      font-size: clamp(1.7rem, 3.2vw, 2.6rem);
      line-height: 1.25;
    }
    .cifras .saldo-disponible {
      background: var(--aud-acento-suave);
    }
    .saldo-disponible strong {
      color: var(--aud-azul);
    }
    .etiqueta {
      color: var(--texto-suave);
      font-size: 0.75rem;
    }
    .lista {
      display: grid;
      gap: 2px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .lista li {
      display: grid;
      grid-template-columns: minmax(55px, auto) minmax(0, 1fr) auto;
      align-items: center;
      gap: 10px;
      padding: 14px 4px;
      border-bottom: 1px solid var(--border-default);
    }
    .lista li:last-child {
      border-bottom: 0;
    }
    .lista a {
      color: inherit;
      text-decoration: none;
      color: var(--aud-azul);
      font-size: 0.95rem;
      letter-spacing: 0.02em;
    }
    .empresa {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .num {
      display: grid;
      justify-items: end;
      font-variant-numeric: tabular-nums;
      font-weight: 600;
    }
    .positivo {
      color: var(--positivo);
    }
    .negativo {
      color: var(--negativo);
    }
    .vacio-bloque {
      display: grid;
      justify-items: center;
      gap: 10px;
      padding: 12px 0;
      text-align: center;
    }
    @media (max-width: 1000px) {
      .resumen {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    @media (max-width: 480px) {
      .cifras {
        grid-template-columns: 1fr;
      }
      .bloque {
        padding: 18px 14px;
      }
      .lista li {
        grid-template-columns: minmax(0, 1fr) auto;
      }
      .lista li > .texto-suave {
        grid-column: 1;
        grid-row: 2;
        font-size: 0.8rem;
      }
      .lista li > .num {
        grid-column: 2;
        grid-row: 1 / 3;
      }
    }
    .aviso,
    .cargando {
      margin-top: 16px;
    }
    .sin-dato {
      margin: 10px 0 0;
      font-size: 0.85rem;
    }
    .nota {
      margin-top: 24px;
      font-size: 0.8rem;
    }
    a.tarjeta {
      text-decoration: none;
      transition:
        border-color 180ms ease,
        box-shadow 180ms ease,
        transform 180ms ease;
    }
    a.tarjeta:hover {
      border-color: var(--border-active);
      box-shadow: 0 22px 45px rgb(0 0 0 / 30%);
      transform: translateY(-3px);
    }
    .titulo-sector {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-top: 32px;
    }
    .titulo-sector > span {
      width: 5px;
      height: 24px;
      border-radius: 4px;
      background: linear-gradient(var(--primario), var(--aud-azul));
    }
    .cuadricula {
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr));
      gap: 16px;
    }
    @media (prefers-reduced-motion: reduce) {
      a.tarjeta:hover {
        transform: none;
      }
    }
  `,
})
export class InicioInversionista {
  protected readonly cotizaciones = inject(Cotizaciones);
  private readonly sesion = inject(Sesion);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly cargando = signal(true);
  protected readonly catalogoCaido = signal(false);
  protected readonly conIntereses = signal(false);
  protected readonly sectores = signal<SectorTablero[]>([]);

  protected readonly primerNombre = computed(
    () => this.sesion.usuario()?.nombre.split(' ')[0] ?? '',
  );
  /** Claves de los nombres de los sectores (se muestran con `| lista`). */
  protected readonly nombresSectores = computed(() => this.sectores().map((s) => s.nombre));
  protected readonly fuenteIex = computed(() =>
    this.sectores().some((s) =>
      s.acciones.some((a) => this.cotizacion(a.ticker)()?.fuente.includes('iex')),
    ),
  );

  private readonly senales = new Map<string, ReturnType<Cotizaciones['de']>>();

  protected readonly portafolio = signal<PortafolioDatos | null>(null);
  protected readonly portafolioError = signal(false);
  /** 'premium' = el usuario no es premium (403 de ms07). */
  protected readonly watchlist = signal<'cargando' | 'listo' | 'premium' | 'error'>('cargando');
  protected readonly tickersWatchlist = signal<string[]>([]);

  constructor() {
    inject(PortafolioApi)
      .portafolio()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (p) => this.portafolio.set(p),
        error: () => this.portafolioError.set(true),
      });
    inject(WatchlistApi)
      .listar()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (w) => {
          const tickers = w.acciones.map((a) => a.ticker);
          this.tickersWatchlist.set(tickers);
          this.watchlist.set('listo');
          this.cotizaciones.seguir(tickers.slice(0, 6), this.destroyRef);
        },
        error: (e: unknown) =>
          this.watchlist.set(
            e instanceof HttpErrorResponse && e.status === 403 ? 'premium' : 'error',
          ),
      });
    const intereses = inject(Cuenta)
      .intereses()
      .pipe(
        map((i) => i.interesesSector.map(sectorMs02)),
        catchError(() => of([] as string[])),
      );
    const catalogo = inject(CatalogoAcciones)
      .todas()
      .pipe(
        map((acciones) => ({ acciones, caido: false })),
        catchError(() => of({ acciones: RESPALDO, caido: true })),
      );
    forkJoin({ intereses, catalogo })
      .pipe(takeUntilDestroyed())
      .subscribe(({ intereses: elegidos, catalogo: { acciones, caido } }) =>
        this.armar(elegidos, acciones, caido),
      );
  }

  protected cotizacion(ticker: string) {
    let s = this.senales.get(ticker);
    if (!s) {
      s = this.cotizaciones.de(ticker);
      this.senales.set(ticker, s);
    }
    return s;
  }

  protected noEncontrado(ticker: string): boolean {
    return this.cotizaciones.noEncontrados().includes(ticker);
  }

  private armar(elegidos: string[], acciones: readonly Accion[], caido: boolean): void {
    const conDatos = elegidos.filter((codigo) => acciones.some((a) => a.sector === codigo));
    const codigos = conDatos.length > 0 ? conDatos : SECTORES_POR_DEFECTO;
    const sectores = [...new Set(codigos)]
      .map((codigo) => ({
        codigo,
        nombre: NOMBRE_SECTOR[codigo] ?? codigo,
        acciones: acciones.filter((a) => a.sector === codigo).slice(0, POR_SECTOR),
      }))
      .filter((s) => s.acciones.length > 0);

    this.conIntereses.set(conDatos.length > 0);
    this.catalogoCaido.set(caido);
    this.sectores.set(sectores);
    this.cargando.set(false);

    const visibles = sectores.flatMap((s) => s.acciones);
    this.cotizaciones.nombrar(
      Object.fromEntries(visibles.filter((a) => a.empresa).map((a) => [a.ticker, a.empresa])),
    );
    this.cotizaciones.seguir(
      visibles.map((a) => a.ticker),
      this.destroyRef,
    );
  }
}
