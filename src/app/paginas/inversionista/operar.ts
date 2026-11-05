import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { CotizacionEnVivo } from '../../compartido/cotizacion-en-vivo';
import { Dinero } from '../../compartido/dinero';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { Cotizaciones } from '../../core/cotizaciones';
import { ConfirmarOrden } from './confirmar-orden';

type Sentido = 'compra' | 'venta';
type TipoOrden = 'market' | 'limit';

interface ActivoOperable {
  ticker: string;
  empresa: string;
}

const ACTIVOS: ActivoOperable[] = [
  { ticker: 'AAPL', empresa: 'Apple Inc.' },
  { ticker: 'MSFT', empresa: 'Microsoft Corporation' },
  { ticker: 'NVDA', empresa: 'NVIDIA Corporation' },
  { ticker: 'GOOGL', empresa: 'Alphabet Inc.' },
  { ticker: 'JPM', empresa: 'JPMorgan Chase & Co.' },
  { ticker: 'BAC', empresa: 'Bank of America Corp.' },
  { ticker: 'GS', empresa: 'Goldman Sachs Group Inc.' },
  { ticker: 'V', empresa: 'Visa Inc.' },
];

/** Claves de operar.validaciones.<clave>. */
const VALIDACIONES = ['saldo', 'disponibles', 'corto', 'restringida'];

@Component({
  selector: 'aud-operar',
  imports: [TranslocoPipe, ConfirmarOrden, CotizacionEnVivo, Dinero, FocoLuz, FormsModule, Revelar],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'operar.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'operar.subtitulo' | transloco }}</p>
      </div>
    </div>

    <div
      class="selector-sentido"
      role="tablist"
      [attr.aria-label]="'operar.sentidoAria' | transloco"
      audRevelar
    >
      <button
        class="sentido"
        type="button"
        role="tab"
        [class.activo]="sentido() === 'compra'"
        [attr.aria-selected]="sentido() === 'compra'"
        (click)="sentido.set('compra')"
      >
        {{ 'operar.comprar' | transloco }}
      </button>
      <button
        class="sentido"
        type="button"
        role="tab"
        [class.activo]="sentido() === 'venta'"
        [attr.aria-selected]="sentido() === 'venta'"
        (click)="sentido.set('venta')"
      >
        {{ 'operar.vender' | transloco }}
      </button>
    </div>

    <div class="disposicion">
      <section class="tarjeta panel-formulario" audRevelar audFocoLuz>
        <div class="cabecera-panel">
          <div>
            <span class="etiqueta">{{ 'operar.ordenDe.' + sentido() | transloco }}</span>
            <h2>{{ 'operar.configura' | transloco }}</h2>
          </div>
          <span class="pastilla" [class.pastilla--positivo]="sentido() === 'compra'">
            {{ (sentido() === 'compra' ? 'confirmar.compra' : 'confirmar.venta') | transloco }}
          </span>
        </div>

        <div class="campo">
          <label for="activo">{{ 'operar.activo' | transloco }}</label>
          <select
            id="activo"
            name="activo"
            [ngModel]="activo()"
            (ngModelChange)="cambiarActivo($event)"
          >
            @for (a of activos; track a.ticker) {
              <option [value]="a.ticker">{{ a.ticker }} · {{ a.empresa }}</option>
            }
          </select>
        </div>

        <div class="campo">
          <span class="etiqueta">{{ 'operar.tipoOrden' | transloco }}</span>
          <div class="tipos" role="group" [attr.aria-label]="'operar.tipoOrdenAria' | transloco">
            <button
              class="tipo"
              type="button"
              [class.activo]="tipoOrden() === 'market'"
              [attr.aria-pressed]="tipoOrden() === 'market'"
              (click)="tipoOrden.set('market')"
            >
              Market
            </button>
            <button
              class="tipo"
              type="button"
              [class.activo]="tipoOrden() === 'limit'"
              [attr.aria-pressed]="tipoOrden() === 'limit'"
              (click)="tipoOrden.set('limit')"
            >
              Limit
            </button>
          </div>
        </div>

        <div class="fila-campos">
          <div class="campo">
            <label for="cantidad">{{ 'operar.cantidad' | transloco }}</label>
            <input
              id="cantidad"
              name="cantidad"
              type="number"
              min="1"
              step="1"
              [ngModel]="cantidad()"
              (ngModelChange)="cantidad.set(+$event)"
            />
          </div>
          <div class="campo">
            <label for="precio">{{ 'operar.precioLimite' | transloco }}</label>
            <input
              id="precio"
              name="precio"
              type="number"
              min="0.01"
              step="0.01"
              [disabled]="tipoOrden() === 'market'"
              [ngModel]="precioLimite()"
              (ngModelChange)="precioLimite.set(+$event)"
            />
          </div>
        </div>

        <div class="resumen-financiero">
          <div>
            <span class="etiqueta">{{ 'operar.saldo' | transloco }}</span>
            <strong>{{ saldoDisponible | dinero }}</strong>
          </div>
          <div>
            <span class="etiqueta">{{ 'operar.costo' | transloco }}</span>
            <strong>{{ costoEstimado() | dinero }}</strong>
          </div>
        </div>

        <p class="nota texto-suave">
          {{ 'operar.nota' | transloco }}
        </p>

        <button class="boton boton--primario boton--ancho" type="button" (click)="revisar()">
          {{ 'operar.revisar' | transloco }}
        </button>

        @if (mensajeConfirmacion()) {
          <div class="aviso aviso--exito" role="status">
            {{ mensajeConfirmacion() | transloco }}
          </div>
        }
      </section>

      <aside class="panel-lateral">
        <section class="tarjeta panel-cotizacion" audRevelar audFocoLuz>
          @if (cotizacion(); as c) {
            <aud-cotizacion-en-vivo [cotizacion]="c" />
            @if (tendencia(); as t) {
              <svg
                class="tendencia"
                viewBox="0 0 320 110"
                role="img"
                [attr.aria-label]="'operar.tendencia' | transloco: { ticker: c.ticker }"
              >
                <polygon class="area-tendencia" [attr.points]="t.area" />
                <polyline
                  class="linea-tendencia"
                  [class.linea-tendencia--baja]="!t.sube"
                  [attr.points]="t.puntos"
                />
              </svg>
            }
          } @else {
            <p class="texto-suave">{{ 'operar.sinCotizacion' | transloco }}</p>
          }
        </section>

        <section class="tarjeta panel-venta" audRevelar>
          <div class="cabecera-panel">
            <h2>{{ 'operar.siVendes' | transloco }}</h2>
            <span class="pastilla pastilla--info">{{
              'operar.nAcciones' | transloco: { n: disponibles }
            }}</span>
          </div>
          <dl class="lista-datos">
            <div>
              <dt>{{ 'operar.disponibles' | transloco }}</dt>
              <dd>{{ disponibles }}</dd>
            </div>
            <div>
              <dt>{{ 'operar.maximo' | transloco }}</dt>
              <dd>{{ maximoVendible }}</dd>
            </div>
          </dl>
          <button class="boton boton--ancho" type="button" (click)="venderTodo()">
            {{ 'operar.venderTodo' | transloco }}
          </button>
        </section>

        <section class="tarjeta panel-validaciones" audRevelar>
          <h2>{{ 'operar.validacionesTitulo' | transloco }}</h2>
          <ul class="lista-validaciones">
            @for (v of validaciones; track v) {
              <li>
                <span class="icono-aviso" aria-hidden="true">!</span>
                <span>{{ 'operar.validaciones.' + v | transloco }}</span>
              </li>
            }
          </ul>
        </section>
      </aside>
    </div>

    @if (confirmacionVisible()) {
      <aud-confirmar-orden
        [activo]="activo()"
        [empresa]="empresaActivo()"
        [sentido]="sentido()"
        [tipoOrden]="tipoOrden()"
        [cantidad]="cantidad()"
        [precio]="precioOperacion()"
        [mercado]="mercadoActivo()"
        (cerrar)="cerrarConfirmacion()"
        (confirmar)="confirmarOrden()"
      />
    }
  `,
  styles: `
    .encabezado {
      margin-bottom: 16px;
    }
    .encabezado p {
      margin: 4px 0 0;
    }
    .selector-sentido {
      display: inline-flex;
      gap: 4px;
      padding: 4px;
      margin-bottom: 16px;
      border: 1px solid var(--border-default);
      border-radius: 12px;
      background: rgb(8 21 18 / 40%);
    }
    .sentido {
      min-width: 120px;
      padding: 8px 16px;
      border: 1px solid transparent;
      border-radius: 8px;
      background: transparent;
      color: var(--texto-suave);
      font: inherit;
      font-weight: 700;
      cursor: pointer;
      transition:
        background 160ms ease,
        color 160ms ease,
        border-color 160ms ease;
    }
    .sentido:hover {
      color: var(--texto);
      background: rgb(255 255 255 / 4%);
    }
    .sentido.activo {
      border-color: var(--border-active);
      background: rgb(0 212 154 / 12%);
      color: var(--color-mint);
      box-shadow: 0 0 18px var(--glow-green);
    }
    .disposicion {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 360px;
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
      margin: 4px 0 0;
    }
    .campo {
      display: grid;
      gap: 6px;
      margin-top: 16px;
    }
    .campo label,
    .campo .etiqueta {
      color: var(--texto-suave);
      font-size: 0.8rem;
      font-weight: 600;
    }
    .campo select,
    .campo input {
      width: 100%;
      min-height: 40px;
      padding: 8px 12px;
      border: 1px solid var(--border-default);
      border-radius: 10px;
      background: rgb(8 21 18 / 55%);
      color: var(--texto);
      font: inherit;
      transition:
        border-color 160ms ease,
        box-shadow 160ms ease,
        background 160ms ease;
    }
    .campo select:focus-visible,
    .campo input:focus-visible {
      outline: none;
      border-color: var(--border-active);
      background: rgb(8 21 18 / 75%);
      box-shadow: 0 0 0 3px var(--glow-green);
    }
    .campo input:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .tipos {
      display: flex;
      gap: 8px;
    }
    .tipo {
      flex: 1;
      min-height: 40px;
      padding: 8px 14px;
      border: 1px solid var(--border-default);
      border-radius: 10px;
      background: rgb(8 21 18 / 45%);
      color: var(--texto-suave);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
      transition:
        background 160ms ease,
        color 160ms ease,
        border-color 160ms ease;
    }
    .tipo:hover {
      color: var(--texto);
      border-color: var(--border-active);
    }
    .tipo.activo {
      border-color: var(--border-active);
      background: rgb(0 212 154 / 12%);
      color: var(--color-mint);
    }
    .fila-campos {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
    .resumen-financiero {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      margin-top: 20px;
      padding: 14px;
      border: 1px solid var(--border-default);
      border-radius: 12px;
      background: rgb(8 21 18 / 32%);
    }
    .resumen-financiero div {
      display: grid;
      gap: 3px;
    }
    .resumen-financiero strong {
      font-size: 1.05rem;
    }
    .nota {
      margin: 14px 0 16px;
      font-size: 0.8rem;
      line-height: 1.5;
    }
    .boton--ancho {
      width: 100%;
    }
    .panel-lateral {
      display: grid;
      gap: 16px;
    }
    .tendencia {
      display: block;
      width: 100%;
      height: auto;
      margin-top: 14px;
    }
    .area-tendencia {
      fill: var(--positivo-fondo);
    }
    .linea-tendencia {
      fill: none;
      stroke: var(--positivo);
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .linea-tendencia--baja {
      stroke: var(--negativo);
    }
    .lista-datos {
      display: grid;
      gap: 10px;
      margin: 14px 0;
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
    }
    .lista-validaciones {
      display: grid;
      gap: 10px;
      padding: 0;
      margin: 14px 0 0;
      list-style: none;
    }
    .lista-validaciones li {
      display: flex;
      gap: 10px;
      align-items: flex-start;
      padding: 10px 12px;
      border: 1px solid rgb(245 158 11 / 28%);
      border-radius: 10px;
      background: var(--aviso-fondo);
      color: var(--aviso);
      font-size: 0.82rem;
      line-height: 1.4;
    }
    .icono-aviso {
      display: grid;
      place-items: center;
      flex: 0 0 18px;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: rgb(245 158 11 / 22%);
      font-size: 0.7rem;
      font-weight: 800;
    }
    @media (max-width: 900px) {
      .disposicion {
        grid-template-columns: 1fr;
      }
    }
    @media (max-width: 640px) {
      .selector-sentido {
        display: flex;
      }
      .sentido {
        flex: 1;
        min-width: 0;
      }
      .fila-campos,
      .resumen-financiero {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class Operar {
  readonly ticker = input('AAPL');
  readonly lado = input('compra');

  private readonly cotizaciones = inject(Cotizaciones);
  private readonly transloco = inject(TranslocoService);

  protected readonly activos = ACTIVOS;
  protected readonly validaciones = VALIDACIONES;
  protected readonly saldoDisponible = 12430.5;
  protected readonly disponibles = 25;
  protected readonly maximoVendible = 25;

  protected readonly activo = linkedSignal(() => this.ticker().toUpperCase());
  protected readonly sentido = linkedSignal<Sentido>(() =>
    this.lado() === 'venta' ? 'venta' : 'compra',
  );
  protected readonly tipoOrden = signal<TipoOrden>('limit');
  protected readonly cantidad = signal(10);
  protected readonly precioLimite = signal(175);
  protected readonly confirmacionVisible = signal(false);
  protected readonly mensajeConfirmacion = signal('');

  protected readonly empresaActivo = computed(
    () => ACTIVOS.find((a) => a.ticker === this.activo())?.empresa ?? this.activo(),
  );
  protected readonly mercadoActivo = computed(() =>
    ['JPM', 'BAC', 'GS', 'V'].includes(this.activo()) ? 'NYSE' : 'NASDAQ',
  );
  protected readonly cotizacion = computed(() => this.cotizaciones.de(this.activo())());
  protected readonly precioOperacion = computed(() =>
    this.tipoOrden() === 'market'
      ? (this.cotizacion()?.precio ?? this.precioLimite())
      : this.precioLimite(),
  );
  protected readonly costoEstimado = computed(() => this.cantidad() * this.precioOperacion());
  protected readonly tendencia = computed(() => {
    const c = this.cotizacion();
    return c ? generarTendencia(c.ticker, c.precio) : null;
  });

  protected cambiarActivo(ticker: string): void {
    this.activo.set(ticker);
    const precio = this.cotizaciones.de(ticker)()?.precio;
    if (precio) {
      this.precioLimite.set(Math.round(precio * 100) / 100);
    }
    this.mensajeConfirmacion.set('');
  }

  protected venderTodo(): void {
    this.sentido.set('venta');
    this.cantidad.set(this.maximoVendible);
    this.mensajeConfirmacion.set('');
  }

  protected revisar(): void {
    this.confirmacionVisible.set(true);
    this.mensajeConfirmacion.set('');
  }

  protected cerrarConfirmacion(): void {
    this.confirmacionVisible.set(false);
  }

  protected confirmarOrden(): void {
    this.confirmacionVisible.set(false);
    this.mensajeConfirmacion.set(
      this.transloco.translate(`operar.confirmada.${this.sentido()}`, {
        cantidad: this.cantidad(),
        ticker: this.activo(),
      }),
    );
  }
}

function generadorSemilla(semilla: string): () => number {
  let hash = 2166136261;
  for (let i = 0; i < semilla.length; i++) {
    hash = Math.imul(hash ^ semilla.charCodeAt(i), 16777619);
  }
  return () => {
    hash += 0x6d2b79f5;
    let t = hash;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generarTendencia(
  ticker: string,
  precio: number,
): { puntos: string; area: string; sube: boolean } {
  const azar = generadorSemilla(`${ticker}:tendencia`);
  const cantidad = 32;
  const valores: number[] = [];
  let valor = precio * (0.985 + azar() * 0.01);

  for (let i = 0; i < cantidad; i++) {
    valor *= 1 + (azar() - 0.5) * 0.004;
    valores.push(valor);
  }

  const escala = precio / valores[valores.length - 1];
  const ajustados = valores.map((v) => v * escala);
  const minimo = Math.min(...ajustados);
  const maximo = Math.max(...ajustados);
  const rango = Math.max(maximo - minimo, 0.01);
  const ancho = 320;
  const alto = 110;
  const margen = 8;

  const puntos = ajustados
    .map((v, i) => {
      const x = (i / (cantidad - 1)) * ancho;
      const y = margen + ((maximo - v) / rango) * (alto - margen * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return {
    puntos,
    area: `0,${alto} ${puntos} ${ancho},${alto}`,
    sube: precio >= ajustados[0],
  };
}
