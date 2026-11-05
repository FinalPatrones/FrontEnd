import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Dinero } from '../../compartido/dinero';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { InsigniaEstadoOrden } from '../../compartido/insignia-estado-orden';
import { Cotizaciones } from '../../core/cotizaciones';
import { EstadoOrden } from '../../core/modelos';
import { horaEn } from '../../core/reloj';

type Rango = '1D' | '1S' | '1M' | '6M' | '1A';

interface FichaActivo {
  empresa: string;
  mercado: string;
  sector: string;
  capitalizacion: number;
}

interface Vela {
  etiqueta: string;
  apertura: number;
  maximo: number;
  minimo: number;
  cierre: number;
  volumen: number;
}

interface VelaGrafica {
  indice: number;
  x: number;
  ancho: number;
  mechaAlta: number;
  mechaBaja: number;
  cuerpoY: number;
  cuerpoAlto: number;
  volumenY: number;
  volumenAlto: number;
  sube: boolean;
}

interface Grafica {
  velas: VelaGrafica[];
  lineas: { y: number; valor: number }[];
  etiquetas: { x: number; texto: string }[];
  maximo: number;
  minimo: number;
  apertura: number;
}

interface OrdenActiva {
  tipo: string;
  detalle: string;
  estado: EstadoOrden;
}

const RANGOS: Rango[] = ['1D', '1S', '1M', '6M', '1A'];

const NOMBRES_RANGO: Record<Rango, string> = {
  '1D': 'Último día',
  '1S': 'Última semana',
  '1M': 'Último mes',
  '6M': 'Últimos 6 meses',
  '1A': 'Último año',
};

const CONFIG_RANGOS: Record<Rango, { cantidad: number; volatilidad: number; inicio: number }> = {
  '1D': { cantidad: 26, volatilidad: 0.0025, inicio: 1 },
  '1S': { cantidad: 35, volatilidad: 0.004, inicio: 0.96 },
  '1M': { cantidad: 22, volatilidad: 0.008, inicio: 0.92 },
  '6M': { cantidad: 26, volatilidad: 0.015, inicio: 0.82 },
  '1A': { cantidad: 52, volatilidad: 0.02, inicio: 0.7 },
};

const FICHAS: Record<string, FichaActivo> = {
  AAPL: {
    empresa: 'Apple Inc.',
    mercado: 'NASDAQ',
    sector: 'Tecnología',
    capitalizacion: 2.71e12,
  },
  MSFT: {
    empresa: 'Microsoft Corporation',
    mercado: 'NASDAQ',
    sector: 'Tecnología',
    capitalizacion: 2.81e12,
  },
  NVDA: {
    empresa: 'NVIDIA Corporation',
    mercado: 'NASDAQ',
    sector: 'Tecnología',
    capitalizacion: 2.16e12,
  },
  GOOGL: {
    empresa: 'Alphabet Inc.',
    mercado: 'NASDAQ',
    sector: 'Tecnología',
    capitalizacion: 2.05e12,
  },
  JPM: {
    empresa: 'JPMorgan Chase & Co.',
    mercado: 'NYSE',
    sector: 'Finanzas',
    capitalizacion: 571e9,
  },
  BAC: {
    empresa: 'Bank of America Corp.',
    mercado: 'NYSE',
    sector: 'Finanzas',
    capitalizacion: 306e9,
  },
  GS: {
    empresa: 'Goldman Sachs Group Inc.',
    mercado: 'NYSE',
    sector: 'Finanzas',
    capitalizacion: 155e9,
  },
  V: {
    empresa: 'Visa Inc.',
    mercado: 'NYSE',
    sector: 'Finanzas',
    capitalizacion: 571e9,
  },
};

const POSICION_DEMO = {
  cantidad: 26,
  precioPromedio: 182.3,
  valorActual: 4335.5,
  ganancia: 328,
  gananciaPorcentaje: 8.03,
};

const ORDENES_DEMO: OrdenActiva[] = [
  { tipo: 'Compra Limit', detalle: '10 @ USD 170,00', estado: 'PENDIENTE' },
  { tipo: 'Stop Loss', detalle: '25 @ USD 160,00', estado: 'ENVIADA' },
];

@Component({
  selector: 'aud-accion-detalle',
  imports: [DecimalPipe, Dinero, FocoLuz, InsigniaEstadoOrden, Revelar, RouterLink],
  template: `
    @if (cotizacion(); as c) {
      <div class="encabezado" audRevelar>
        <div class="activo">
          <span class="simbolo">{{ c.ticker }}</span>
          <div>
            <h1>{{ c.empresa }}</h1>
            <p class="texto-suave">{{ ficha().mercado }} · {{ ficha().sector }}</p>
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

      @if (avisoVisible()) {
        <div class="aviso aviso--sistema" role="status" audRevelar>
          <span>Dato de las {{ horaDato() }} ET: el proveedor no responde, reiniciando.</span>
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
          <span class="etiqueta">Precio actual</span>
          <div class="precio">{{ c.precio | dinero }}</div>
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
            <div class="variacion texto-suave">Variación no disponible</div>
          }
        </div>
        <div class="metricas-mercado">
          <div class="metrica">
            <span class="etiqueta">Bid</span>
            <strong>{{ c.bid !== null ? (c.bid | dinero) : 'No disponible' }}</strong>
          </div>
          <div class="metrica">
            <span class="etiqueta">Ask</span>
            <strong>{{ c.ask !== null ? (c.ask | dinero) : 'No disponible' }}</strong>
          </div>
          <div class="metrica">
            <span class="etiqueta">Spread</span>
            <strong>{{ spread() !== null ? (spread() | number: '1.2-2') : 'No disponible' }}</strong>
          </div>
          <div class="metrica">
            <span class="etiqueta">Volumen</span>
            <strong>{{ formatearVolumen(c.volumen) }}</strong>
          </div>
          <div class="metrica">
            <span class="etiqueta">Capitalización</span>
            <strong>{{ formatearCapitalizacion(ficha().capitalizacion) }}</strong>
          </div>
        </div>
      </section>

      <div class="disposicion">
        <section class="tarjeta panel-grafica" audRevelar>
          <div class="cabecera-panel">
            <div>
              <h2>Histórico de precios</h2>
              <p class="texto-suave">{{ nombreRango() }}</p>
            </div>
            <div class="rangos" role="group" aria-label="Temporalidad">
              @for (r of rangos; track r) {
                <button
                  class="rango"
                  type="button"
                  [class.activo]="rango() === r"
                  [attr.aria-pressed]="rango() === r"
                  (click)="rango.set(r)"
                >
                  {{ r }}
                </button>
              }
            </div>
          </div>

          @if (grafica(); as g) {
            <div class="lienzo">
              <svg
                class="grafico"
                viewBox="0 0 900 380"
                role="img"
                [attr.aria-label]="'Gráfica de velas de ' + c.ticker"
              >
                @for (linea of g.lineas; track linea.valor) {
                  <line
                    class="linea-guia"
                    x1="64"
                    x2="884"
                    [attr.y1]="linea.y"
                    [attr.y2]="linea.y"
                  />
                  <text class="etiqueta-eje" x="4" [attr.y]="linea.y + 4">
                    {{ linea.valor | number: '1.2-2' }}
                  </text>
                }
                <text class="etiqueta-volumen" x="64" y="298">Volumen</text>
                @for (v of g.velas; track v.indice) {
                  <g [class.vela--sube]="v.sube" [class.vela--baja]="!v.sube">
                    <line
                      class="mecha"
                      [attr.x1]="v.x"
                      [attr.x2]="v.x"
                      [attr.y1]="v.mechaAlta"
                      [attr.y2]="v.mechaBaja"
                    />
                    <rect
                      class="cuerpo"
                      [attr.x]="v.x - v.ancho / 2"
                      [attr.y]="v.cuerpoY"
                      [attr.width]="v.ancho"
                      [attr.height]="v.cuerpoAlto"
                      rx="1"
                    />
                    <rect
                      class="volumen"
                      [attr.x]="v.x - v.ancho / 2"
                      [attr.y]="v.volumenY"
                      [attr.width]="v.ancho"
                      [attr.height]="v.volumenAlto"
                      rx="1"
                    />
                  </g>
                }
                @for (e of g.etiquetas; track $index) {
                  <text class="etiqueta-eje" [attr.x]="e.x" y="376" text-anchor="middle">
                    {{ e.texto }}
                  </text>
                }
              </svg>
            </div>

            <div class="resumen-periodo">
              <div>
                <span class="etiqueta">Máximo del periodo</span>
                <strong>{{ g.maximo | dinero }}</strong>
              </div>
              <div>
                <span class="etiqueta">Mínimo del periodo</span>
                <strong>{{ g.minimo | dinero }}</strong>
              </div>
              <div>
                <span class="etiqueta">Apertura</span>
                <strong>{{ g.apertura | dinero }}</strong>
              </div>
              <div>
                <span class="etiqueta">Cierre anterior</span>
                <strong>{{ c.cierreAnterior !== null ? (c.cierreAnterior | dinero) : 'No disponible' }}</strong>
              </div>
            </div>
          } @else {
            <p class="texto-suave">No hay datos suficientes para construir la gráfica de este periodo.</p>
          }
        </section>

        <aside class="panel-lateral">
          <section class="tarjeta panel-posicion" audRevelar audFocoLuz>
            <div class="cabecera-panel">
              <h2>Mi posición</h2>
              <span class="pastilla pastilla--positivo">{{ posicion.cantidad }} acciones</span>
            </div>
            <dl class="lista-datos">
              <div>
                <dt>Precio promedio</dt>
                <dd>{{ posicion.precioPromedio | dinero }}</dd>
              </div>
              <div>
                <dt>Valor actual</dt>
                <dd>{{ posicion.valorActual | dinero }}</dd>
              </div>
              <div>
                <dt>Ganancia / pérdida</dt>
                <dd class="positivo">
                  +{{ posicion.ganancia | dinero }} (+{{
                    posicion.gananciaPorcentaje | number: '1.2-2'
                  }}
                  %)
                </dd>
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
              @for (o of ordenes; track o.tipo) {
                <div class="orden">
                  <div class="orden-datos">
                    <strong>{{ o.tipo }}</strong>
                    <span class="texto-suave">{{ o.detalle }}</span>
                  </div>
                  <aud-insignia-estado-orden [estado]="o.estado" />
                </div>
              }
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
      margin: 16px 0 8px;
    }
    .grafico {
      display: block;
      width: 100%;
      height: auto;
      overflow: visible;
    }
    .linea-guia {
      stroke: rgb(125 155 147 / 18%);
      stroke-width: 1;
    }
    .etiqueta-eje {
      fill: var(--texto-suave);
      font-size: 11px;
    }
    .etiqueta-volumen {
      fill: var(--texto-suave);
      font-size: 11px;
      font-weight: 600;
    }
    .mecha {
      stroke: currentColor;
      stroke-width: 1.4;
    }
    .cuerpo {
      fill: currentColor;
    }
    .volumen {
      fill: currentColor;
      opacity: 0.28;
    }
    .vela--sube {
      color: var(--positivo);
    }
    .vela--baja {
      color: var(--negativo);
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
export class AccionDetalle {
  readonly ticker = input.required<string>();

  private readonly cotizaciones = inject(Cotizaciones);

  protected readonly rangos = RANGOS;
  protected readonly rango = signal<Rango>('1D');
  protected readonly enWatchlist = signal(false);
  protected readonly avisoVisible = signal(true);
  protected readonly posicion = POSICION_DEMO;
  protected readonly ordenes = ORDENES_DEMO;

  protected readonly cotizacion = computed(() => this.cotizaciones.de(this.ticker())());
  protected readonly ficha = computed<FichaActivo>(() => {
    const ticker = this.ticker().toUpperCase();
    return (
      FICHAS[ticker] ?? {
        empresa: this.cotizacion()?.empresa ?? ticker,
        mercado: 'NASDAQ',
        sector: 'Tecnología',
        capitalizacion: 0,
      }
    );
  });
  protected readonly nombreRango = computed(() => NOMBRES_RANGO[this.rango()]);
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
    return c ? horaEn(c.actualizado, 'America/New_York') : '10:42';
  });
  protected readonly grafica = computed<Grafica | null>(() => {
    const c = this.cotizacion();
    if (!c || c.cierreAnterior === null) {
      return null;
    }

    const velas = generarVelas(c.ticker, this.rango(), c.precio, c.cierreAnterior);
    return construirGrafica(velas);
  });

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

  protected formatearCapitalizacion(valor: number): string {
    if (valor >= 1e12) {
      return `USD ${(valor / 1e12).toFixed(2).replace('.', ',')} bill.`;
    }
    if (valor >= 1e9) {
      return `USD ${(valor / 1e9).toFixed(2).replace('.', ',')} mil mill.`;
    }
    return `USD ${(valor / 1e6).toFixed(2).replace('.', ',')} mill.`;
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

function etiquetasRango(rango: Rango, cantidad: number): string[] {
  const hoy = new Date();
  if (rango === '1D') {
    const inicio = 9 * 60 + 30;
    const fin = 16 * 60;
    return Array.from({ length: cantidad }, (_, i) => {
      const minutos = Math.round(inicio + ((fin - inicio) * i) / Math.max(1, cantidad - 1));
      const hora = Math.floor(minutos / 60)
        .toString()
        .padStart(2, '0');
      const minuto = (minutos % 60).toString().padStart(2, '0');
      return `${hora}:${minuto}`;
    });
  }
  if (rango === '1S') {
    const dias = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie'];
    return Array.from({ length: cantidad }, (_, i) => {
      const indice = Math.min(dias.length - 1, Math.floor(i / Math.ceil(cantidad / dias.length)));
      return dias[indice];
    });
  }
  const formato =
    rango === '1M'
      ? new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: 'short' })
      : new Intl.DateTimeFormat('es-CO', { month: 'short' });
  return Array.from({ length: cantidad }, (_, i) => {
    const fecha = new Date(hoy);
    const diasAtras = rango === '1M' ? cantidad - 1 - i : (cantidad - 1 - i) * 7;
    fecha.setDate(hoy.getDate() - diasAtras);
    return formato.format(fecha);
  });
}

function generarVelas(
  ticker: string,
  rango: Rango,
  precioActual: number,
  cierreAnterior: number,
): Vela[] {
  const config = CONFIG_RANGOS[rango];
  const azar = generadorSemilla(`${ticker}:${rango}`);
  const cantidad = config.cantidad;
  const inicio = rango === '1D' ? cierreAnterior : precioActual * config.inicio;
  const etiquetas = etiquetasRango(rango, cantidad);
  const volumenBase = 52_300_000 / cantidad;
  const velas: Vela[] = [];
  let cierrePrevio = inicio;

  for (let i = 0; i < cantidad; i++) {
    const progreso = (i + 1) / cantidad;
    const objetivo = inicio + (precioActual - inicio) * progreso;
    const ruido =
      (azar() - 0.5) * 2 * config.volatilidad * precioActual * Math.sin(Math.PI * progreso);
    const cierre = i === cantidad - 1 ? precioActual : Math.max(0.01, objetivo + ruido);
    const apertura = i === 0 ? inicio : cierrePrevio;
    const mecha = precioActual * config.volatilidad * (0.3 + azar() * 0.9);
    const maximo = Math.max(apertura, cierre) + mecha;
    const minimo = Math.max(0.01, Math.min(apertura, cierre) - mecha);
    const volumen = Math.round(volumenBase * (0.45 + azar() * 1.3));

    velas.push({
      etiqueta: etiquetas[i] ?? '',
      apertura,
      maximo,
      minimo,
      cierre,
      volumen,
    });
    cierrePrevio = cierre;
  }

  return velas;
}

function construirGrafica(velas: Vela[]): Grafica {
  const izquierda = 64;
  const derecha = 884;
  const arriba = 24;
  const altoPrecio = 240;
  const volumenTop = 304;
  const altoVolumen = 52;

  const maximo = Math.max(...velas.map((v) => v.maximo));
  const minimo = Math.min(...velas.map((v) => v.minimo));
  const rango = Math.max(maximo - minimo, 0.01);
  const maxVolumen = Math.max(...velas.map((v) => v.volumen), 1);
  const paso = (derecha - izquierda) / velas.length;
  const ancho = Math.max(2, paso * 0.56);

  const yPrecio = (valor: number) => arriba + ((maximo - valor) / rango) * altoPrecio;
  const lineas = Array.from({ length: 5 }, (_, i) => {
    const valor = maximo - (rango * i) / 4;
    return { y: yPrecio(valor), valor };
  });

  const velasGrafica = velas.map((v, i) => {
    const x = izquierda + (i + 0.5) * paso;
    const yApertura = yPrecio(v.apertura);
    const yCierre = yPrecio(v.cierre);
    const alto = Math.max(1, Math.abs(yCierre - yApertura));
    const altoVol = Math.max(1, (v.volumen / maxVolumen) * altoVolumen);

    return {
      indice: i,
      x,
      ancho,
      mechaAlta: yPrecio(v.maximo),
      mechaBaja: yPrecio(v.minimo),
      cuerpoY: Math.min(yApertura, yCierre),
      cuerpoAlto: alto,
      volumenY: volumenTop + altoVolumen - altoVol,
      volumenAlto: altoVol,
      sube: v.cierre >= v.apertura,
    };
  });

  const indices = [0, Math.floor((velas.length - 1) / 2), velas.length - 1];
  const etiquetas = indices.map((i) => ({
    x: izquierda + (i + 0.5) * paso,
    texto: velas[i].etiqueta,
  }));

  return {
    velas: velasGrafica,
    lineas,
    etiquetas,
    maximo,
    minimo,
    apertura: velas[0].apertura,
  };
}
