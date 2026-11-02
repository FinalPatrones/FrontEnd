import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { FocoLuz, Revelar } from '../../compartido/efectos';

interface AccionDemo {
  ticker: string;
  empresa: string;
  sector: string;
  precio: number;
  variacion: number;
  variacionPorcentaje: number;
  volumen: number;
  capitalizacion: number;
}

interface Feriado {
  fecha: string;
  evento: string;
  horario: string;
}

const ACCIONES_NYSE: AccionDemo[] = [
  {
    ticker: 'JPM',
    empresa: 'JPMorgan Chase & Co.',
    sector: 'Finanzas',
    precio: 198.45,
    variacion: 2.34,
    variacionPorcentaje: 1.19,
    volumen: 8420000,
    capitalizacion: 571000000000,
  },
  {
    ticker: 'BAC',
    empresa: 'Bank of America Corp.',
    sector: 'Finanzas',
    precio: 38.92,
    variacion: -0.24,
    variacionPorcentaje: -0.61,
    volumen: 65200000,
    capitalizacion: 306000000000,
  },
  {
    ticker: 'GS',
    empresa: 'Goldman Sachs Group Inc.',
    sector: 'Finanzas',
    precio: 485.76,
    variacion: 5.23,
    variacionPorcentaje: 1.09,
    volumen: 2350000,
    capitalizacion: 155000000000,
  },
  {
    ticker: 'V',
    empresa: 'Visa Inc.',
    sector: 'Finanzas',
    precio: 278.34,
    variacion: 1.87,
    variacionPorcentaje: 0.68,
    volumen: 6780000,
    capitalizacion: 571000000000,
  },
];

const ACCIONES_NASDAQ: AccionDemo[] = [
  {
    ticker: 'AAPL',
    empresa: 'Apple Inc.',
    sector: 'Tecnología',
    precio: 189.95,
    variacion: 3.45,
    variacionPorcentaje: 1.85,
    volumen: 52800000,
    capitalizacion: 2950000000000,
  },
  {
    ticker: 'MSFT',
    empresa: 'Microsoft Corporation',
    sector: 'Tecnología',
    precio: 378.85,
    variacion: 4.12,
    variacionPorcentaje: 1.1,
    volumen: 24500000,
    capitalizacion: 2810000000000,
  },
  {
    ticker: 'NVDA',
    empresa: 'NVIDIA Corporation',
    sector: 'Tecnología',
    precio: 875.28,
    variacion: 28.45,
    variacionPorcentaje: 3.36,
    volumen: 42500000,
    capitalizacion: 2160000000000,
  },
  {
    ticker: 'AMZN',
    empresa: 'Amazon.com Inc.',
    sector: 'Consumo Discrecional',
    precio: 145.24,
    variacion: 2.87,
    variacionPorcentaje: 2.01,
    volumen: 35600000,
    capitalizacion: 1510000000000,
  },
  {
    ticker: 'META',
    empresa: 'Meta Platforms, Inc.',
    sector: 'Tecnología',
    precio: 487.32,
    variacion: 8.76,
    variacionPorcentaje: 1.83,
    volumen: 18900000,
    capitalizacion: 1240000000000,
  },
  {
    ticker: 'TSLA',
    empresa: 'Tesla, Inc.',
    sector: 'Consumo Discrecional',
    precio: 248.42,
    variacion: -5.23,
    variacionPorcentaje: -2.06,
    volumen: 98200000,
    capitalizacion: 790000000000,
  },
  {
    ticker: 'AMGN',
    empresa: 'Amgen Inc.',
    sector: 'Salud',
    precio: 284.65,
    variacion: 2.18,
    variacionPorcentaje: 0.77,
    volumen: 2450000,
    capitalizacion: 152000000000,
  },
];

const FERIADOS: Feriado[] = [
  { fecha: '26 nov 2024', evento: 'Thanksgiving', horario: 'Cerrado' },
  { fecha: '25 dic 2024', evento: 'Navidad', horario: 'Cerrado' },
  { fecha: '01 ene 2025', evento: 'Año Nuevo', horario: 'Cerrado' },
];

@Component({
  selector: 'aud-mercados-inversionista',
  standalone: true,
  imports: [RouterLink, FormsModule, FocoLuz, Revelar],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>Mercados</h1>
        <p class="texto-suave">
          Catálogo de acciones · <span class="demo-badge">DATOS DE DEMOSTRACIÓN</span>
        </p>
      </div>
    </div>

    <div class="metricas" audRevelar>
      <div class="tarjeta-metrica" audFocoLuz>
        <div class="metrica-etiqueta">Zona horaria</div>
        <div class="metrica-valor">America/New_York (ET)</div>
      </div>
      <div class="tarjeta-metrica" audFocoLuz>
        <div class="metrica-etiqueta">Horario regular</div>
        <div class="metrica-valor">9:30 – 16:00 ET</div>
      </div>
      <div class="tarjeta-metrica" audFocoLuz>
        <div class="metrica-etiqueta">Estado</div>
        <div class="metrica-valor metrica-valor--abierto">Abierto - cierra en 5 h 18 min</div>
      </div>
      <div class="tarjeta-metrica" audFocoLuz>
        <div class="metrica-etiqueta">Próximo feriado</div>
        <div class="metrica-valor">26 nov - Thanksgiving</div>
      </div>
    </div>

    <div class="pestañas-mercados">
      <button
        class="pestaña"
        [class.activa]="mercadoActivo === 'NYSE'"
        (click)="cambiarMercado('NYSE')"
        type="button"
      >
        NYSE
      </button>
      <button
        class="pestaña"
        [class.activa]="mercadoActivo === 'NASDAQ'"
        (click)="cambiarMercado('NASDAQ')"
        type="button"
      >
        NASDAQ
      </button>
    </div>

    <div class="barra-filtros">
      <input
        class="input-busqueda"
        type="text"
        placeholder="Código o nombre de la empresa..."
        [(ngModel)]="busqueda"
      />
      <select class="select-filtro" [(ngModel)]="sectorFiltro">
        <option value="Todos">Todos los sectores</option>
        <option value="Tecnología">Tecnología</option>
        <option value="Finanzas">Finanzas</option>
        <option value="Consumo Discrecional">Consumo Discrecional</option>
        <option value="Salud">Salud</option>
      </select>
      <button class="boton boton--texto" type="button" (click)="limpiarFiltros()">
        Limpiar filtros
      </button>
    </div>

    <div class="tabla-contenedor" audRevelar>
      <table class="tabla">
        <thead>
          <tr>
            <th>Acción</th>
            <th>Sector</th>
            <th class="num">Precio</th>
            <th class="num">Variación</th>
            <th class="num">Volumen</th>
            <th class="num">Capitalización</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (accion of accionesFiltradas; track accion.ticker) {
            <tr>
              <td>
                <div class="accion-info">
                  <div class="ticker">{{ accion.ticker }}</div>
                  <div class="empresa-nombre texto-suave">{{ accion.empresa }}</div>
                </div>
              </td>
              <td class="texto-suave">{{ accion.sector }}</td>
              <td class="num precio">{{ formatearPrecio(accion.precio) }}</td>
              <td
                class="num variacion"
                [class.positivo]="accion.variacion >= 0"
                [class.negativo]="accion.variacion < 0"
              >
                <div>
                  {{ accion.variacion >= 0 ? '+' : '' }}{{ formatearPrecio(accion.variacion) }}
                </div>
                <div class="variacion-pct">
                  {{ accion.variacionPorcentaje >= 0 ? '+' : ''
                  }}{{ accion.variacionPorcentaje.toFixed(2) }}%
                </div>
              </td>
              <td class="num texto-suave">{{ accion.volumen.toLocaleString() }}</td>
              <td class="num texto-suave">{{ formatearCapitalizacion(accion.capitalizacion) }}</td>
              <td class="accion">
                <a
                  class="boton boton--primario"
                  [routerLink]="['/app/operar']"
                  [queryParams]="{ ticker: accion.ticker, lado: 'compra' }"
                  >Operar</a
                >
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>

    <section class="seccion-calendario" audRevelar>
      <h2>Calendario de feriados y horarios especiales</h2>
      <div class="tabla-contenedor">
        <table class="tabla tabla-calendario">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Evento</th>
              <th>Horario</th>
            </tr>
          </thead>
          <tbody>
            @for (feriado of feriados; track feriado.fecha) {
              <tr>
                <td>{{ feriado.fecha }}</td>
                <td>{{ feriado.evento }}</td>
                <td class="texto-suave">{{ feriado.horario }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>

    <footer class="pie-pagina">
      <div class="pie-notas">
        <p class="texto-suave">
          LSE y TSE dependen de la decisión D1. Los horarios se basan en el huso horario
          America/New_York (ET).
        </p>
        <p class="texto-suave">
          Endpoints: GET /api/mercados, GET /api/mercados/&#123;codigo&#125;/acciones, GET
          /api/cotizaciones
        </p>
      </div>
    </footer>
  `,
  styles: [
    `
      .encabezado {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 24px;
      }
      .demo-badge {
        display: inline-flex;
        align-items: center;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(245, 158, 11, 0.12);
        color: #f59e0b;
        font-size: 0.75rem;
        font-weight: 600;
        border: 1px solid rgba(245, 158, 11, 0.4);
      }
      .metricas {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
        gap: 12px;
        margin-bottom: 24px;
      }
      .tarjeta-metrica {
        background: rgb(17 37 31 / 58%);
        border: 1px solid var(--border-default);
        border-radius: 16px;
        padding: 14px 18px;
        -webkit-backdrop-filter: blur(14px) saturate(140%);
        backdrop-filter: blur(14px) saturate(140%);
        transition:
          border-color 180ms ease,
          transform 180ms ease;
      }
      .tarjeta-metrica:hover {
        border-color: var(--border-active);
        transform: translateY(-2px);
      }
      .metrica-etiqueta {
        color: var(--texto-suave);
        font-size: 0.75rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        margin-bottom: 4px;
      }
      .metrica-valor {
        color: var(--texto);
        font-weight: 600;
      }
      .metrica-valor--abierto {
        color: var(--positivo);
      }
      .pestañas-mercados {
        display: flex;
        gap: 8px;
        margin-bottom: 16px;
        border-bottom: 1px solid var(--border-default);
        flex-wrap: wrap;
      }
      .pestaña {
        background: transparent;
        border: none;
        color: var(--texto-suave);
        padding: 12px 24px;
        font: inherit;
        font-weight: 600;
        cursor: pointer;
        border-bottom: 2px solid transparent;
        margin-bottom: -1px;
      }
      .pestaña.activa {
        color: var(--color-mint);
        border-bottom-color: var(--color-mint);
        text-shadow: 0 0 18px var(--glow-green);
      }
      .pestaña:hover {
        color: var(--texto);
      }
      .barra-filtros {
        display: flex;
        gap: 12px;
        margin-bottom: 16px;
        flex-wrap: wrap;
        align-items: center;
      }
      .input-busqueda {
        flex: 1;
        min-width: 250px;
        padding: 9px 12px;
        background: rgb(8 21 18 / 55%);
        border: 1px solid var(--border-default);
        border-radius: 10px;
        color: var(--texto);
        font: inherit;
      }
      .select-filtro {
        padding: 9px 12px;
        background: rgb(8 21 18 / 55%);
        border: 1px solid var(--border-default);
        border-radius: 10px;
        color: var(--texto);
        font: inherit;
      }
      .input-busqueda:focus-visible,
      .select-filtro:focus-visible {
        outline: none;
        border-color: var(--border-active);
        box-shadow: 0 0 0 3px var(--glow-green);
      }
      .tabla-contenedor {
        overflow-x: auto;
        background: rgb(17 37 31 / 52%);
        border: 1px solid var(--border-default);
        border-radius: 16px;
        margin-bottom: 32px;
        -webkit-backdrop-filter: blur(14px) saturate(140%);
        backdrop-filter: blur(14px) saturate(140%);
      }
      .tabla {
        width: 100%;
        border: none;
        border-collapse: collapse;
      }
      .tabla thead {
        background: rgb(23 55 45 / 55%);
      }
      .tabla th,
      .tabla td {
        padding: 12px 16px;
        text-align: left;
      }
      .tabla th.num,
      .tabla td.num {
        text-align: right;
      }
      .accion-info {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .ticker {
        font-weight: 600;
        color: var(--primario);
      }
      .empresa-nombre {
        font-size: 0.875rem;
      }
      .precio {
        font-weight: 600;
      }
      .variacion {
        font-weight: 600;
      }
      .variacion-pct {
        font-size: 0.875rem;
        margin-top: 2px;
      }
      .accion {
        text-align: right;
      }
      .positivo {
        color: var(--positivo);
      }
      .negativo {
        color: var(--negativo);
      }
      .seccion-calendario {
        margin-top: 32px;
      }
      .seccion-calendario h2 {
        margin-bottom: 16px;
        font-size: 1.25rem;
      }
      .tabla-calendario {
        margin-bottom: 0;
      }
      .pie-pagina {
        margin-top: 32px;
        padding-top: 24px;
        border-top: 1px solid var(--border-default);
      }
      .pie-notas p {
        margin: 4px 0;
        font-size: 0.875rem;
      }
      .boton--primario {
        background: linear-gradient(135deg, var(--primario), var(--secundario));
        box-shadow: 0 0 20px var(--glow-green);
        color: var(--primario-texto);
        padding: 6px 12px;
        border-radius: 10px;
        text-decoration: none;
        font-size: 0.875rem;
        display: inline-block;
        font-weight: 600;
      }
      .boton--texto {
        background: none;
        border: 1px solid transparent;
        color: var(--texto-suave);
        cursor: pointer;
        font: inherit;
      }
      .boton--texto:hover {
        color: var(--texto);
        text-decoration: underline;
      }
      @media (max-width: 768px) {
        .tabla th,
        .tabla td {
          padding: 10px 8px;
          font-size: 0.875rem;
        }
        .pestaña {
          padding: 10px 16px;
        }
        .barra-filtros {
          flex-direction: column;
          align-items: stretch;
        }
        .input-busqueda {
          min-width: 100%;
        }
      }
    `,
  ],
})
export class MercadosInversionista {
  mercadoActivo: 'NYSE' | 'NASDAQ' = 'NYSE';
  busqueda = '';
  sectorFiltro = 'Todos';
  feriados = FERIADOS;

  get accionesFiltradas(): AccionDemo[] {
    let acciones = this.mercadoActivo === 'NYSE' ? ACCIONES_NYSE : ACCIONES_NASDAQ;
    if (this.sectorFiltro !== 'Todos') {
      acciones = acciones.filter((a) => a.sector === this.sectorFiltro);
    }
    if (this.busqueda.trim()) {
      const termino = this.busqueda.toLowerCase().trim();
      acciones = acciones.filter(
        (a) =>
          a.ticker.toLowerCase().includes(termino) || a.empresa.toLowerCase().includes(termino),
      );
    }
    return acciones;
  }

  cambiarMercado(mercado: 'NYSE' | 'NASDAQ'): void {
    this.mercadoActivo = mercado;
    this.sectorFiltro = 'Todos';
  }

  limpiarFiltros(): void {
    this.busqueda = '';
    this.sectorFiltro = 'Todos';
  }

  formatearPrecio(valor: number): string {
    return '$' + valor.toFixed(2);
  }

  formatearCapitalizacion(valor: number): string {
    if (valor >= 1000000000000) {
      return 'USD ' + (valor / 1000000000000).toFixed(2) + ' bill.';
    } else if (valor >= 1000000000) {
      return 'USD ' + (valor / 1000000000).toFixed(2) + ' mil mill.';
    }
    return 'USD ' + (valor / 1000000).toFixed(2) + ' mill.';
  }
}
