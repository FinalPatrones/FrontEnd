import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { catchError, of } from 'rxjs';
import { Dinero } from '../../compartido/dinero';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { errorAlertas } from '../../core/alertas';
import { CatalogoAcciones } from '../../core/catalogo-acciones';
import { Cotizaciones } from '../../core/cotizaciones';
import { Accion } from '../../core/modelos';
import { ItemWatchlist, WatchlistApi } from '../../core/watchlist';

/**
 * UI-INV-18 · Watchlist (ms07, AUD-168). Acciones que sigue el usuario premium, con su
 * precio (ms03) y su empresa (ms02). Agregar valida en ms07 que la acción esté
 * habilitada en ms02. Con SoloPremium, un no premium ve el muro Premium.
 */
@Component({
  selector: 'aud-watchlist',
  imports: [Dinero, Fecha, FormsModule, Revelar, RouterLink, TranslocoPipe],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'watchlist.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'watchlist.subtitulo' | transloco }}</p>
      </div>
      @if (maximo() > 0 && !soloPremium()) {
        <span class="pastilla">{{
          'watchlist.cupo' | transloco: { n: items().length, maximo: maximo() }
        }}</span>
      }
    </div>

    @if (soloPremium()) {
      <section class="tarjeta muro" audRevelar role="status">
        <h2>{{ 'watchlist.premiumTitulo' | transloco }}</h2>
        <p class="texto-suave">{{ 'watchlist.premiumTexto' | transloco }}</p>
        <a class="boton boton--primario" routerLink="/app/premium">{{
          'alertas.conocerPremium' | transloco
        }}</a>
      </section>
    } @else {
      <section class="tarjeta" audRevelar>
        <form class="agregar" (ngSubmit)="agregar()">
          <label for="wl-ticker">{{ 'watchlist.agregar' | transloco }}</label>
          <input
            id="wl-ticker"
            name="ticker"
            list="wl-catalogo"
            autocomplete="off"
            maxlength="10"
            [placeholder]="'watchlist.placeholder' | transloco"
            [ngModel]="nuevo()"
            (ngModelChange)="nuevo.set($event)"
          />
          <datalist id="wl-catalogo">
            @for (a of catalogo(); track a.ticker) {
              <option [value]="a.ticker">{{ a.empresa }}</option>
            }
          </datalist>
          <button
            class="boton boton--primario"
            type="submit"
            [disabled]="!nuevo().trim() || ocupado()"
          >
            {{ 'watchlist.boton' | transloco }}
          </button>
        </form>
        @if (mensaje(); as m) {
          <div class="aviso aviso--error" role="alert">{{ m | transloco }}</div>
        }

        @if (cargando()) {
          <p class="texto-suave">{{ 'watchlist.cargando' | transloco }}</p>
        } @else if (errorCarga()) {
          <div class="aviso aviso--error" role="alert">
            {{ 'watchlist.errorCarga' | transloco }}
            <button class="boton boton--texto" type="button" (click)="cargar()">
              {{ 'alertas.reintentar' | transloco }}
            </button>
          </div>
        } @else if (items().length === 0) {
          <p class="texto-suave vacio">{{ 'watchlist.vacio' | transloco }}</p>
        } @else {
          <div class="tabla-contenedor">
            <table class="tabla">
              <thead>
                <tr>
                  <th>{{ 'watchlist.accion' | transloco }}</th>
                  <th>{{ 'watchlist.precio' | transloco }}</th>
                  <th>{{ 'watchlist.variacion' | transloco }}</th>
                  <th>{{ 'watchlist.desde' | transloco }}</th>
                  <th>
                    <span class="oculto">{{ 'alertas.acciones' | transloco }}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (it of items(); track it.ticker) {
                  <tr [attr.data-ticker]="it.ticker">
                    <td>
                      <a class="ticker" [routerLink]="['/app/acciones', it.ticker]">{{
                        it.ticker
                      }}</a>
                      <span class="texto-suave empresa">{{ empresaDe(it.ticker) }}</span>
                    </td>
                    <td>{{ precioDe(it.ticker) | dinero }}</td>
                    <td>
                      @let v = variacionDe(it.ticker);
                      @if (v !== null) {
                        <span [class.positivo]="v >= 0" [class.negativo]="v < 0"
                          >{{ v >= 0 ? '+' : '' }}{{ v.toFixed(2) }} %</span
                        >
                      } @else {
                        <span class="texto-suave">—</span>
                      }
                    </td>
                    <td>{{ it.agregadaEn | fecha: 'short' }}</td>
                    <td class="acciones-fila">
                      <a
                        class="boton"
                        [routerLink]="['/app/operar']"
                        [queryParams]="{ ticker: it.ticker }"
                        >{{ 'watchlist.operar' | transloco }}</a
                      >
                      <a
                        class="boton"
                        [routerLink]="['/app/alertas']"
                        [queryParams]="{ ticker: it.ticker }"
                        >{{ 'watchlist.alerta' | transloco }}</a
                      >
                      <button
                        class="boton boton--texto"
                        type="button"
                        [disabled]="ocupado()"
                        [attr.aria-label]="
                          'watchlist.quitarAria' | transloco: { ticker: it.ticker }
                        "
                        (click)="quitar(it)"
                      >
                        {{ 'watchlist.quitar' | transloco }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    }
  `,
  styles: `
    .encabezado {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 16px;
    }
    .encabezado p {
      margin: 4px 0 0;
    }
    .agregar {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
      margin-bottom: 12px;
    }
    .agregar input {
      max-width: 180px;
      text-transform: uppercase;
    }
    .ticker {
      font-weight: 800;
      margin-right: 6px;
    }
    .empresa {
      font-size: 0.85rem;
    }
    .positivo {
      color: var(--positivo, #1a7f37);
    }
    .negativo {
      color: var(--negativo, #c62828);
    }
    .acciones-fila {
      display: flex;
      gap: 6px;
      justify-content: flex-end;
      flex-wrap: wrap;
    }
    .vacio {
      padding: 24px 0;
      text-align: center;
    }
    .muro {
      display: grid;
      gap: 10px;
      justify-items: start;
      max-width: 560px;
    }
    .oculto {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
  `,
})
export class WatchlistPagina implements OnInit {
  private readonly api = inject(WatchlistApi);
  private readonly cotizaciones = inject(Cotizaciones);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly items = signal<ItemWatchlist[]>([]);
  protected readonly maximo = signal(0);
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal(false);
  protected readonly soloPremium = signal(false);
  protected readonly ocupado = signal(false);
  protected readonly nuevo = signal('');
  /** Clave de traducción del último error. */
  protected readonly mensaje = signal<string | null>(null);

  protected readonly catalogo = toSignal(
    inject(CatalogoAcciones)
      .todas()
      .pipe(catchError(() => of<readonly Accion[]>([]))),
    { initialValue: [] as readonly Accion[] },
  );
  private readonly empresas = computed(
    () => new Map(this.catalogo().map((a) => [a.ticker.toUpperCase(), a.empresa])),
  );

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.errorCarga.set(false);
    this.api.listar().subscribe({
      next: (w) => {
        this.items.set(w.acciones);
        this.maximo.set(w.maximo);
        this.cargando.set(false);
        this.seguir(w.acciones.map((a) => a.ticker));
      },
      error: (e: unknown) => {
        this.cargando.set(false);
        if (errorAlertas(e).codigo === 'premium_requerido') {
          this.soloPremium.set(true);
        } else {
          this.errorCarga.set(true);
        }
      },
    });
  }

  protected empresaDe(ticker: string): string {
    return this.empresas().get(ticker) ?? '';
  }

  protected precioDe(ticker: string): number | null {
    return this.cotizaciones.de(ticker)()?.precio ?? null;
  }

  protected variacionDe(ticker: string): number | null {
    return this.cotizaciones.de(ticker)()?.variacionPct ?? null;
  }

  protected agregar(): void {
    const ticker = this.nuevo().trim().toUpperCase();
    if (!ticker) {
      return;
    }
    this.ocupado.set(true);
    this.mensaje.set(null);
    this.api.agregar(ticker).subscribe({
      next: (it) => {
        this.ocupado.set(false);
        this.nuevo.set('');
        if (!this.items().some((x) => x.ticker === it.ticker)) {
          this.items.update((xs) => [it, ...xs]);
          this.seguir([it.ticker]);
        }
      },
      error: (e: unknown) => {
        this.ocupado.set(false);
        this.mostrarError(e);
      },
    });
  }

  protected quitar(it: ItemWatchlist): void {
    this.ocupado.set(true);
    this.mensaje.set(null);
    this.api.quitar(it.ticker).subscribe({
      next: () => {
        this.ocupado.set(false);
        this.items.update((xs) => xs.filter((x) => x.ticker !== it.ticker));
      },
      error: (e: unknown) => {
        this.ocupado.set(false);
        this.mostrarError(e);
      },
    });
  }

  private seguir(tickers: string[]): void {
    if (tickers.length > 0) {
      this.cotizaciones.seguir(tickers, this.destroyRef);
    }
  }

  private mostrarError(e: unknown): void {
    const { codigo } = errorAlertas(e);
    if (codigo === 'premium_requerido') {
      this.soloPremium.set(true);
      return;
    }
    const conocidos = [
      'limite_watchlist',
      'ticker_no_encontrado',
      'ticker_no_habilitado',
      'datos_invalidos',
      'catalogo_no_disponible',
    ];
    this.mensaje.set(`watchlist.errores.${codigo && conocidos.includes(codigo) ? codigo : 'otro'}`);
  }
}
