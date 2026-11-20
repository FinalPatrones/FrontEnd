import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { OpcionesPipe, Selector } from '../../compartido/formulario';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Idioma } from '../../core/idioma';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { CatalogoMercados, EventoCalendario } from '../../core/catalogo-mercados';
import { CotizacionesApi, PrecioMercado } from '../../core/cotizaciones-api';
import { AccionMercado, Mercado } from '../../core/modelos';
import { FocoLuz, Revelar } from '../../compartido/efectos';

/** Acción del catálogo (ms02) ya combinada con su precio de ms03, para la tabla. */
interface FilaAccion extends AccionMercado {
  precio: number | null;
  variacion: number | null;
  variacionPct: number | null;
  volumen: number | null;
  capitalizacion: number | null;
  desactualizado: boolean;
}

type Codigo = 'NYSE' | 'NASDAQ';

/**
 * UI-INV-02 · Mercados y catálogo de acciones. Combina ms02 (catálogo estático:
 * bolsas, estado y acciones habilitadas) con ms03 (precio, variación, volumen y
 * capitalización, HU-16 CA2). El JWT lo adjunta el interceptor; inf01 lo valida.
 *
 * Se reutiliza en /admin/mercados (UI-ADM-03) con `soloConsulta` (dato de la ruta):
 * sin la columna "Operar", porque /app/operar es solo del inversionista. La edición
 * de horarios, feriados y acciones queda para cuando ms02 tenga /admin/mercados/*.
 */
@Component({
  selector: 'aud-mercados-inversionista',
  standalone: true,
  imports: [FocoLuz, FormsModule, OpcionesPipe, Revelar, RouterLink, Selector, TranslocoPipe],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'mercados.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'mercados.subtitulo' | transloco }}</p>
      </div>
    </div>
    @if (soloConsulta()) {
      <div class="aviso aviso--info" role="note">{{ 'mercados.soloConsulta' | transloco }}</div>
    }

    @if (cargandoMercados()) {
      <p class="texto-suave" aria-live="polite">{{ 'mercados.cargandoMercados' | transloco }}</p>
    } @else if (errorMercados()) {
      <div class="aviso-error" role="alert">
        {{ errorMercados() | transloco }}
        <button class="boton boton--texto" type="button" (click)="recargar()">
          {{ 'mercados.reintentar' | transloco }}
        </button>
      </div>
    } @else {
      @let m = mercadoSeleccionado();

      <div class="metricas" audRevelar>
        <div class="tarjeta-metrica" audFocoLuz>
          <div class="metrica-etiqueta">{{ 'mercados.zona' | transloco }}</div>
          <div class="metrica-valor">{{ m ? m.zonaHoraria : '—' }}</div>
        </div>
        <div class="tarjeta-metrica" audFocoLuz>
          <div class="metrica-etiqueta">{{ 'mercados.horario' | transloco }}</div>
          <div class="metrica-valor">{{ m ? m.apertura + ' – ' + m.cierre + ' ET' : '—' }}</div>
        </div>
        <div class="tarjeta-metrica" audFocoLuz>
          <div class="metrica-etiqueta">{{ 'mercados.estado' | transloco }}</div>
          <div
            class="metrica-valor"
            [class.metrica-valor--abierto]="m?.estado === 'abierto'"
            [class.metrica-valor--cerrado]="m?.estado === 'cerrado'"
          >
            {{ (m?.estado === 'abierto' ? 'comun.abierto' : 'comun.cerrado') | transloco }}
          </div>
        </div>
        <div class="tarjeta-metrica" audFocoLuz>
          <div class="metrica-etiqueta">{{ 'mercados.precios' | transloco }}</div>
          <div class="metrica-valor">{{ etiquetaPrecios() | transloco }}</div>
        </div>
      </div>

      <div class="pestañas-mercados">
        @for (mer of mercados(); track mer.codigo) {
          <button
            class="pestaña"
            [class.activa]="activo() === mer.codigo"
            (click)="cambiarMercado(mer.codigo)"
            type="button"
          >
            {{ mer.codigo }}
          </button>
        }
      </div>

      <div class="barra-filtros">
        <input
          class="input-busqueda"
          type="text"
          [placeholder]="'mercados.buscar' | transloco"
          [ngModel]="busqueda()"
          (ngModelChange)="busqueda.set($event)"
        />
        <aud-selector
          name="sector"
          class="select-filtro"
          [opciones]="sectores() | opciones: '' : 'mercados.todosSectores'"
          [valor]="sectorFiltro() === 'Todos' ? '' : sectorFiltro()"
          (valorChange)="sectorFiltro.set($event || 'Todos')"
          [etiquetaAccesible]="'mercados.todosSectores' | transloco"
        />
        <button class="boton boton--texto" type="button" (click)="limpiarFiltros()">
          {{ 'mercados.limpiar' | transloco }}
        </button>
      </div>

      @if (cargandoAcciones()) {
        <p class="texto-suave" aria-live="polite">{{ 'mercados.cargandoAcciones' | transloco }}</p>
      } @else if (errorAcciones()) {
        <div class="aviso-error" role="alert">{{ errorAcciones() | transloco }}</div>
      } @else {
        <div class="tabla-contenedor" audRevelar>
          <table class="tabla">
            <thead>
              <tr>
                <th>{{ 'mercados.accion' | transloco }}</th>
                <th>{{ 'mercados.sector' | transloco }}</th>
                <th class="num">{{ 'mercados.precio' | transloco }}</th>
                <th class="num">{{ 'mercados.variacion' | transloco }}</th>
                <th class="num">{{ 'mercados.volumen' | transloco }}</th>
                <th class="num">{{ 'mercados.capitalizacion' | transloco }}</th>
                @if (!soloConsulta()) {
                  <th></th>
                }
              </tr>
            </thead>
            <tbody>
              @for (accion of accionesFiltradas(); track accion.ticker) {
                <tr>
                  <td>
                    <div class="accion-info">
                      <div class="ticker">{{ accion.ticker }}</div>
                      <div class="empresa-nombre texto-suave">{{ accion.empresa }}</div>
                    </div>
                  </td>
                  <td class="texto-suave">{{ accion.sectorNombre | transloco }}</td>
                  <td class="num precio">{{ formatearPrecio(accion.precio) }}</td>
                  <td
                    class="num variacion"
                    [class.positivo]="(accion.variacion ?? 0) >= 0"
                    [class.negativo]="(accion.variacion ?? 0) < 0"
                  >
                    @if (accion.variacion !== null && accion.variacionPct !== null) {
                      <div>
                        {{ accion.variacion >= 0 ? '+' : ''
                        }}{{ formatearPrecio(accion.variacion) }}
                      </div>
                      <div class="variacion-pct">
                        {{ accion.variacionPct >= 0 ? '+' : ''
                        }}{{ accion.variacionPct.toFixed(2) }}%
                      </div>
                    } @else {
                      <span class="texto-suave">—</span>
                    }
                  </td>
                  <td class="num texto-suave">{{ formatearVolumen(accion.volumen) }}</td>
                  <td class="num texto-suave">
                    {{ formatearCapitalizacion(accion.capitalizacion) }}
                  </td>
                  @if (!soloConsulta()) {
                    <td class="accion">
                      <a
                        class="boton boton--primario"
                        [routerLink]="['/app/operar']"
                        [queryParams]="{ ticker: accion.ticker, lado: 'compra' }"
                        >{{ 'mercados.operar' | transloco }}</a
                      >
                    </td>
                  }
                </tr>
              } @empty {
                <tr>
                  <td [attr.colspan]="soloConsulta() ? 6 : 7" class="texto-suave vacio">
                    {{ 'mercados.sinAcciones' | transloco }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      <section class="seccion-calendario" audRevelar>
        <h2>{{ 'mercados.calendario' | transloco }}</h2>
        @if (feriados().length === 0) {
          <p class="texto-suave">{{ 'mercados.sinFeriados' | transloco }}</p>
        } @else {
          <div class="tabla-contenedor">
            <table class="tabla tabla-calendario">
              <thead>
                <tr>
                  <th>{{ 'mercados.fecha' | transloco }}</th>
                  <th>{{ 'mercados.evento' | transloco }}</th>
                  <th>{{ 'mercados.horarioCol' | transloco }}</th>
                </tr>
              </thead>
              <tbody>
                @for (feriado of feriados(); track feriado.fecha) {
                  <tr>
                    <td>{{ feriado.fecha }}</td>
                    <td>{{ feriado.evento }}</td>
                    <td class="texto-suave">{{ feriado.horario | transloco }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>

      <footer class="pie-pagina">
        <div class="pie-notas">
          <p class="texto-suave">
            {{ 'mercados.nota' | transloco }}
          </p>
        </div>
      </footer>
    }
  `,
  styles: [
    `
      .aviso--info {
        margin-bottom: 20px;
        border-left-color: var(--info);
        background: var(--info-fondo);
        color: var(--texto);
        font-weight: 400;
      }
      .encabezado {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 24px;
      }
      .aviso-error {
        display: flex;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
        padding: 12px 16px;
        margin-bottom: 24px;
        border-radius: 12px;
        background: var(--negativo-fondo);
        border: 1px solid var(--negativo);
        color: var(--texto);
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
      .metrica-valor--cerrado {
        color: var(--texto-suave);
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
      .vacio {
        text-align: center;
        padding: 24px 16px;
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
  /** Vista sin "Operar" para roles que no negocian (administrador). */
  readonly soloConsulta = input(false);
  /** Mercado inicial (parámetro :codigo de /admin/mercados/:codigo). */
  readonly codigo = input<string>();

  private readonly catalogo = inject(CatalogoMercados);
  private readonly idioma = inject(Idioma);
  private readonly transloco = inject(TranslocoService);
  private readonly cotizaciones = inject(CotizacionesApi);

  protected readonly mercados = signal<Mercado[]>([]);
  protected readonly cargandoMercados = signal(true);
  protected readonly errorMercados = signal<string | null>(null);

  protected readonly activo = signal<Codigo>('NYSE');
  protected readonly busqueda = signal('');
  protected readonly sectorFiltro = signal('Todos');

  protected readonly acciones = signal<FilaAccion[]>([]);
  protected readonly cargandoAcciones = signal(false);
  protected readonly errorAcciones = signal<string | null>(null);
  /** true cuando ms03 respondió al menos un precio; false si no hubo precios. */
  protected readonly hayPrecios = signal(false);

  protected readonly feriados = signal<EventoCalendario[]>([]);

  protected readonly mercadoSeleccionado = computed(() =>
    this.mercados().find((m) => m.codigo === this.activo()),
  );

  protected readonly sectores = computed(() => {
    const nombres = new Set(this.acciones().map((a) => a.sectorNombre));
    return [...nombres].sort((a, b) => a.localeCompare(b));
  });

  protected readonly accionesFiltradas = computed(() => {
    let filas = this.acciones();
    const sector = this.sectorFiltro();
    if (sector !== 'Todos') {
      filas = filas.filter((a) => a.sectorNombre === sector);
    }
    const termino = this.busqueda().toLowerCase().trim();
    if (termino) {
      filas = filas.filter(
        (a) =>
          a.ticker.toLowerCase().includes(termino) || a.empresa.toLowerCase().includes(termino),
      );
    }
    return filas;
  });

  protected readonly etiquetaPrecios = computed(() =>
    this.hayPrecios() ? 'mercados.tiempoReal' : 'mercados.noDisponibles',
  );

  constructor() {
    this.recargar();
  }

  recargar(): void {
    this.cargandoMercados.set(true);
    this.errorMercados.set(null);
    this.catalogo
      .mercados()
      .pipe(catchError(() => of(null)))
      .subscribe((lista) => {
        this.cargandoMercados.set(false);
        if (lista === null) {
          this.errorMercados.set('mercados.errorMercados');
          return;
        }
        this.mercados.set(lista);
        const pedido = this.codigo()?.toUpperCase();
        if (pedido && lista.some((m) => m.codigo === pedido)) {
          this.activo.set(pedido as Codigo);
        }
        if (!lista.some((m) => m.codigo === this.activo()) && lista.length > 0) {
          this.activo.set(lista[0].codigo as Codigo);
        }
        this.cargarMercadoActivo();
      });
  }

  cambiarMercado(codigo: string): void {
    if (codigo === this.activo()) {
      return;
    }
    this.activo.set(codigo as Codigo);
    this.sectorFiltro.set('Todos');
    this.busqueda.set('');
    this.cargarMercadoActivo();
  }

  limpiarFiltros(): void {
    this.busqueda.set('');
    this.sectorFiltro.set('Todos');
  }

  private cargarMercadoActivo(): void {
    const codigo = this.activo();
    this.cargarAcciones(codigo);
    this.cargarCalendario(codigo);
  }

  private cargarAcciones(codigo: string): void {
    this.cargandoAcciones.set(true);
    this.errorAcciones.set(null);
    this.hayPrecios.set(false);
    this.catalogo
      .acciones(codigo)
      .pipe(catchError(() => of(null)))
      .subscribe((lista) => {
        if (lista === null) {
          this.cargandoAcciones.set(false);
          this.acciones.set([]);
          this.errorAcciones.set('mercados.errorAcciones');
          return;
        }
        // Se muestran las acciones de inmediato (ms02); los precios de ms03
        // llegan después y, si fallan, la tabla queda sin precio pero usable.
        this.acciones.set(lista.map((a) => sinPrecio(a)));
        this.cargandoAcciones.set(false);
        this.enriquecerConPrecios(codigo, lista);
      });
  }

  private enriquecerConPrecios(codigo: string, lista: AccionMercado[]): void {
    const tickers = lista.map((a) => a.ticker);
    this.cotizaciones
      .precios(tickers)
      .pipe(catchError(() => of(new Map<string, PrecioMercado>())))
      .subscribe((precios) => {
        // Si el mercado cambió mientras llegaba la respuesta, se descarta.
        if (this.activo() !== codigo) {
          return;
        }
        this.hayPrecios.set(precios.size > 0);
        this.acciones.set(lista.map((a) => combinar(a, precios.get(a.ticker))));
      });
  }

  private cargarCalendario(codigo: string): void {
    this.feriados.set([]);
    this.catalogo
      .calendario(codigo)
      .pipe(catchError(() => of([] as EventoCalendario[])))
      .subscribe((eventos) => {
        if (this.activo() === codigo) {
          this.feriados.set(eventos);
        }
      });
  }

  formatearPrecio(valor: number | null): string {
    return valor == null ? '—' : '$' + valor.toFixed(2);
  }

  formatearVolumen(valor: number | null): string {
    return valor == null ? '—' : valor.toLocaleString(this.idioma.locale());
  }

  formatearCapitalizacion(valor: number | null): string {
    if (valor == null) {
      return '—';
    }
    if (valor >= 1_000_000_000_000) {
      return this.cifra(valor / 1_000_000_000_000, 'mercados.billones');
    }
    if (valor >= 1_000_000_000) {
      return this.cifra(valor / 1_000_000_000, 'mercados.milMillones');
    }
    return this.cifra(valor / 1_000_000, 'mercados.millones');
  }

  /** "USD 3,52 bill." / "USD 3.52 T". */
  private cifra(valor: number, unidad: string): string {
    const numero = valor.toLocaleString(this.idioma.locale(), {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `USD ${numero} ${this.transloco.translate(unidad)}`;
  }
}

function sinPrecio(a: AccionMercado): FilaAccion {
  return {
    ...a,
    precio: null,
    variacion: null,
    variacionPct: null,
    volumen: null,
    capitalizacion: null,
    desactualizado: false,
  };
}

function combinar(a: AccionMercado, precio: PrecioMercado | undefined): FilaAccion {
  if (!precio) {
    return sinPrecio(a);
  }
  return {
    ...a,
    precio: precio.precio,
    variacion: precio.variacion,
    variacionPct: precio.variacionPct,
    volumen: precio.volumen,
    capitalizacion: precio.capitalizacion,
    desactualizado: precio.desactualizado,
  };
}
