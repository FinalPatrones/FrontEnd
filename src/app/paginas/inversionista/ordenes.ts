import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Subject, catchError, map, of, switchMap, tap } from 'rxjs';
import { Dinero } from '../../compartido/dinero';
import { Revelar } from '../../compartido/efectos';
import { OpcionSelector, Selector, SelectorFecha } from '../../compartido/formulario';
import { ESTADOS_ORDEN, InsigniaEstadoOrden } from '../../compartido/insignia-estado-orden';
import { CatalogoAcciones } from '../../core/catalogo-acciones';
import { EstadoOrden } from '../../core/modelos';
import { TiempoReal } from '../../core/tiempo-real';
import {
  Lado,
  Orden,
  OrdenesApi,
  PaginaOrdenes,
  TipoOrdenRegistrada,
  TransicionOrden,
  detalleError,
} from '../../core/trading';

interface ActivoFiltro {
  ticker: string;
  empresa: string;
}

const ACTIVOS: ActivoFiltro[] = [
  { ticker: 'AAPL', empresa: 'Apple Inc.' },
  { ticker: 'MSFT', empresa: 'Microsoft Corporation' },
  { ticker: 'NVDA', empresa: 'NVIDIA Corporation' },
  { ticker: 'GOOGL', empresa: 'Alphabet Inc.' },
  { ticker: 'JPM', empresa: 'JPMorgan Chase & Co.' },
  { ticker: 'BAC', empresa: 'Bank of America Corp.' },
  { ticker: 'GS', empresa: 'Goldman Sachs Group Inc.' },
  { ticker: 'V', empresa: 'Visa Inc.' },
];

type FiltroEstado = EstadoOrden | '';
type FiltroTipo = TipoOrdenRegistrada | '';
type FiltroLado = Lado | '';

interface Filtros {
  estado: FiltroEstado;
  ticker: string;
  tipo: FiltroTipo;
  lado: FiltroLado;
  desde: string;
  hasta: string;
}

const FILTROS_INICIALES: Filtros = {
  estado: '',
  ticker: '',
  tipo: '',
  lado: '',
  desde: '',
  hasta: '',
};

const TAMANO_PAGINA = 20;
const TIPOS: TipoOrdenRegistrada[] = ['MARKET', 'LIMIT', 'STOP_LOSS', 'TAKE_PROFIT'];
const LADOS: Lado[] = ['COMPRA', 'VENTA'];

/** Fecha AAAA-MM-DD del selector al instante ISO que espera ms04. */
function aInstante(fecha: string, finDelDia: boolean): string | null {
  if (!fecha) {
    return null;
  }
  const hora = finDelDia ? '23:59:59.999' : '00:00:00.000';
  const valor = new Date(`${fecha}T${hora}`);
  return Number.isNaN(valor.getTime()) ? null : valor.toISOString();
}

@Component({
  selector: 'aud-ordenes',
  imports: [
    DatePipe,
    Dinero,
    FormsModule,
    InsigniaEstadoOrden,
    Revelar,
    RouterLink,
    Selector,
    SelectorFecha,
    TranslocoPipe,
  ],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'ordenes.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'ordenes.subtitulo' | transloco }}</p>
      </div>
      <a class="boton" routerLink="/app/ordenes/revision">{{ 'revision.enlace' | transloco }}</a>
    </div>

    <section class="tarjeta filtros" audRevelar>
      <div class="campo">
        <span class="etiqueta" id="f-estado">{{ 'ordenes.estado' | transloco }}</span>
        <aud-selector
          [opciones]="opcionesEstado()"
          [valor]="estado()"
          (valorChange)="estado.set($event ?? '')"
          [descritoPor]="'f-estado'"
        />
      </div>
      <div class="campo">
        <span class="etiqueta" id="f-activo">{{ 'ordenes.activo' | transloco }}</span>
        <aud-selector
          [opciones]="opcionesActivo()"
          [valor]="tickerFiltro()"
          (valorChange)="tickerFiltro.set($event ?? '')"
          [descritoPor]="'f-activo'"
        />
      </div>
      <div class="campo">
        <span class="etiqueta" id="f-tipo">{{ 'ordenes.tipo' | transloco }}</span>
        <aud-selector
          [opciones]="opcionesTipo()"
          [valor]="tipo()"
          (valorChange)="tipo.set($event ?? '')"
          [descritoPor]="'f-tipo'"
        />
      </div>
      <div class="campo">
        <span class="etiqueta" id="f-lado">{{ 'ordenes.lado' | transloco }}</span>
        <aud-selector
          [opciones]="opcionesLado()"
          [valor]="lado()"
          (valorChange)="lado.set($event ?? '')"
          [descritoPor]="'f-lado'"
        />
      </div>
      <div class="campo">
        <span class="etiqueta" id="f-desde">{{ 'ordenes.desde' | transloco }}</span>
        <aud-fecha
          [valor]="desde()"
          (valorChange)="desde.set($event)"
          [max]="hasta() || null"
          [descritoPor]="'f-desde'"
        />
      </div>
      <div class="campo">
        <span class="etiqueta" id="f-hasta">{{ 'ordenes.hasta' | transloco }}</span>
        <aud-fecha
          [valor]="hasta()"
          (valorChange)="hasta.set($event)"
          [min]="desde() || null"
          [descritoPor]="'f-hasta'"
        />
      </div>
      <div class="acciones-filtros">
        <button class="boton" type="button" (click)="limpiar()">
          {{ 'ordenes.limpiar' | transloco }}
        </button>
        <button class="boton boton--primario" type="button" (click)="aplicar()">
          {{ 'ordenes.aplicar' | transloco }}
        </button>
      </div>
    </section>

    @if (mensaje()) {
      <div
        class="aviso"
        [class.aviso--exito]="!mensajeError()"
        [class.aviso--error]="mensajeError()"
        role="status"
        audRevelar
      >
        {{ mensaje() }}
      </div>
    }

    @if (cargando()) {
      <section class="tarjeta estado-vacio" audRevelar>
        <p class="texto-suave" role="status">{{ 'ordenes.cargando' | transloco }}</p>
      </section>
    } @else if (error()) {
      <section class="tarjeta estado-vacio" audRevelar>
        <h2>{{ 'ordenes.errorCarga' | transloco }}</h2>
        @if (errorDetalle()) {
          <p class="texto-suave">{{ errorDetalle() }}</p>
        }
        <button class="boton boton--primario" type="button" (click)="recargar()">
          {{ 'ordenes.reintentar' | transloco }}
        </button>
      </section>
    } @else {
      <div class="tabla-contenedor" audRevelar>
        <table class="tabla tabla-ordenes">
          <thead>
            <tr>
              <th>{{ 'ordenes.activo' | transloco }}</th>
              <th>{{ 'ordenes.lado' | transloco }}</th>
              <th>{{ 'ordenes.tipo' | transloco }}</th>
              <th class="num">{{ 'ordenes.cantidad' | transloco }}</th>
              <th class="num">{{ 'ordenes.precio' | transloco }}</th>
              <th class="num">{{ 'ordenes.montoEstimado' | transloco }}</th>
              <th>{{ 'ordenes.estado' | transloco }}</th>
              <th>{{ 'ordenes.fecha' | transloco }}</th>
              <th class="acciones-col">{{ 'ordenes.acciones' | transloco }}</th>
            </tr>
          </thead>
          <tbody>
            @for (orden of ordenes(); track orden.id) {
              <tr [class.seleccionada]="seleccionada()?.id === orden.id">
                <td>
                  <div class="activo-datos">
                    <a [routerLink]="['/app/ordenes', orden.id]"
                      ><strong>{{ orden.ticker }}</strong></a
                    >
                    <span class="texto-suave">{{ orden.mercadoCodigo }}</span>
                  </div>
                </td>
                <td>
                  <span
                    [class.positivo]="orden.lado === 'COMPRA'"
                    [class.negativo]="orden.lado === 'VENTA'"
                  >
                    {{ 'ordenes.lados.' + claveLado(orden.lado) | transloco }}
                  </span>
                </td>
                <td>{{ 'ordenes.tipos.' + orden.tipo | transloco }}</td>
                <td class="num">{{ orden.cantidad }}</td>
                <td class="num">
                  {{
                    (orden.tipo === 'STOP_LOSS' ? orden.precioStop : orden.precioLimite) | dinero
                  }}
                </td>
                <td class="num">{{ orden.montoEstimado | dinero }}</td>
                <td>
                  <aud-insignia-estado-orden [estado]="orden.estado" [encolada]="orden.encolada" />
                </td>
                <td class="texto-suave">{{ orden.creadaEn | date: 'short' }}</td>
                <td class="acciones-col">
                  <button class="boton-enlace" type="button" (click)="seleccionar(orden)">
                    {{
                      (seleccionada()?.id === orden.id
                        ? 'ordenes.ocultarEstados'
                        : 'ordenes.verEstados'
                      ) | transloco
                    }}
                  </button>
                  @if (orden.estado === 'PENDIENTE') {
                    <button class="boton-cancelar" type="button" (click)="cancelar(orden)">
                      {{ 'ordenes.cancelar' | transloco }}
                    </button>
                  }
                </td>
              </tr>
            } @empty {
              <tr>
                <td class="sin-resultados" colspan="9">
                  {{ 'ordenes.sinResultados' | transloco }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <footer class="paginacion" audRevelar>
        <span class="texto-suave">
          {{
            'ordenes.rango'
              | transloco: { inicio: inicioRango(), fin: finRango(), total: totalElementos() }
          }}
        </span>
        <div class="controles">
          <button
            class="boton"
            type="button"
            [disabled]="!hayAnterior()"
            (click)="irA(paginaActual() - 1)"
          >
            {{ 'ordenes.anterior' | transloco }}
          </button>
          @if (totalPaginas() > 0) {
            <span class="texto-suave">
              {{ 'ordenes.pagina' | transloco: { n: paginaActual() + 1, total: totalPaginas() } }}
            </span>
          }
          <button
            class="boton"
            type="button"
            [disabled]="!haySiguiente()"
            (click)="irA(paginaActual() + 1)"
          >
            {{ 'ordenes.siguiente' | transloco }}
          </button>
        </div>
      </footer>
    }

    @if (seleccionada(); as orden) {
      <section class="tarjeta historial-estados" audRevelar>
        <div class="cabecera-panel">
          <div>
            <h2>{{ 'ordenes.estadosTitulo' | transloco: { ticker: orden.ticker } }}</h2>
            <p class="texto-suave">{{ 'ordenes.estadosAyuda' | transloco }}</p>
          </div>
          <a class="boton" [routerLink]="['/app/ordenes', orden.id]">
            {{ 'ordenes.verDetalle' | transloco }}
          </a>
        </div>

        @if (cargandoEstados()) {
          <p class="texto-suave" role="status">{{ 'ordenes.cargandoEstados' | transloco }}</p>
        } @else if (errorEstados()) {
          <div class="aviso aviso--error" role="alert">
            {{ 'ordenes.errorEstados' | transloco }}
            <button class="boton-enlace" type="button" (click)="reintentarEstados()">
              {{ 'ordenes.reintentar' | transloco }}
            </button>
          </div>
        } @else if (transiciones().length === 0) {
          <p class="texto-suave">{{ 'ordenes.sinEstados' | transloco }}</p>
        } @else {
          <div class="tabla-contenedor">
            <table class="tabla tabla-estados">
              <thead>
                <tr>
                  <th>#</th>
                  <th>{{ 'ordenes.estadoAnterior' | transloco }}</th>
                  <th>{{ 'ordenes.estadoNuevo' | transloco }}</th>
                  <th>{{ 'ordenes.actor' | transloco }}</th>
                  <th>{{ 'ordenes.fecha' | transloco }}</th>
                  <th>{{ 'ordenes.motivo' | transloco }}</th>
                </tr>
              </thead>
              <tbody>
                @for (transicion of transiciones(); track transicion.numero) {
                  <tr>
                    <td>{{ transicion.numero }}</td>
                    <td>
                      @if (transicion.estadoAnterior) {
                        <aud-insignia-estado-orden [estado]="transicion.estadoAnterior" />
                      } @else {
                        <span class="texto-suave">—</span>
                      }
                    </td>
                    <td>
                      <aud-insignia-estado-orden [estado]="transicion.estadoNuevo" />
                    </td>
                    <td>
                      <span>{{ transicion.actor }}</span>
                      @if (transicion.actorId) {
                        <span class="texto-suave"> · {{ transicion.actorId }}</span>
                      }
                    </td>
                    <td class="texto-suave">{{ transicion.ocurridaEn | date: 'medium' }}</td>
                    <td>{{ transicion.motivo || '—' }}</td>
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
    .filtros {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      gap: 12px;
      align-items: end;
      margin-bottom: 16px;
    }
    .campo {
      display: grid;
      gap: 6px;
    }
    .campo select,
    .campo input {
      width: 100%;
      min-height: 38px;
      padding: 8px 10px;
      border: 1px solid var(--border-default);
      border-radius: 10px;
      background: rgb(8 21 18 / 55%);
      color: var(--texto);
      font: inherit;
    }
    .campo select:focus-visible,
    .campo input:focus-visible {
      outline: none;
      border-color: var(--border-active);
      box-shadow: 0 0 0 3px var(--glow-green);
    }
    .acciones-filtros {
      display: flex;
      grid-column: 1 / -1;
      justify-content: flex-end;
      gap: 8px;
    }
    .tabla-contenedor {
      overflow-x: auto;
      background: rgb(17 37 31 / 52%);
      border: 1px solid var(--border-default);
      border-radius: 16px;
      -webkit-backdrop-filter: blur(14px) saturate(140%);
      backdrop-filter: blur(14px) saturate(140%);
    }
    .tabla-ordenes {
      border: none;
      border-radius: 0;
      background: transparent;
    }
    .tabla-ordenes th,
    .tabla-ordenes td {
      white-space: nowrap;
    }
    .tabla-ordenes tr.seleccionada td {
      background: rgb(52 211 153 / 10%);
    }
    .tabla-ordenes th.num,
    .tabla-ordenes td.num {
      text-align: right;
    }
    .activo-datos {
      display: grid;
      gap: 2px;
    }
    .activo-datos strong {
      color: var(--primario);
    }
    .acciones-col {
      text-align: right;
    }
    .boton-enlace,
    .boton-cancelar {
      border: none;
      background: transparent;
      color: var(--primario);
      font: inherit;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
    }
    .boton-cancelar {
      margin-left: 10px;
      color: var(--negativo);
    }
    .boton-enlace:hover,
    .boton-cancelar:hover {
      text-decoration: underline;
    }
    .sin-resultados {
      padding: 28px 16px;
      color: var(--texto-suave);
      text-align: center;
    }
    .paginacion {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      margin-top: 14px;
    }
    .controles {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .boton:disabled {
      opacity: 0.4;
      cursor: not-allowed;
      transform: none;
    }
    .estado-vacio {
      margin-top: 16px;
      text-align: center;
      padding: 36px 20px;
    }
    .estado-vacio p {
      margin: 8px 0 0;
    }
    .estado-vacio .boton {
      margin-top: 14px;
    }
    .historial-estados {
      margin-top: 20px;
    }
    .cabecera-panel {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 14px;
    }
    .cabecera-panel h2 {
      margin: 0;
    }
    .cabecera-panel p {
      margin: 4px 0 0;
      font-size: 0.85rem;
    }
    .tabla-estados th,
    .tabla-estados td {
      vertical-align: top;
    }
    .tabla-estados td:last-child {
      white-space: normal;
      min-width: 180px;
    }
    @media (max-width: 560px) {
      .acciones-filtros {
        flex-direction: column-reverse;
      }
      .acciones-filtros .boton {
        width: 100%;
      }
    }
  `,
})
export class Ordenes {
  private readonly api = inject(OrdenesApi);
  private readonly catalogo = inject(CatalogoAcciones);
  private readonly destroyRef = inject(DestroyRef);
  private readonly transloco = inject(TranslocoService);

  protected readonly estados = ESTADOS_ORDEN;
  protected readonly tipos = TIPOS;
  protected readonly lados = LADOS;
  protected readonly activos = signal<ActivoFiltro[]>(ACTIVOS);

  /** Lenguaje activo: las opciones de los selectores se traducen de nuevo al cambiarlo. */
  private readonly idioma = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  private conTodos<T extends string>(opciones: OpcionSelector<T>[]): OpcionSelector<T | ''>[] {
    this.idioma();
    return [{ valor: '', etiqueta: this.transloco.translate('ordenes.todos') }, ...opciones];
  }
  protected readonly opcionesEstado = computed(() =>
    this.conTodos<EstadoOrden>(
      this.estados.map((e) => ({
        valor: e,
        etiqueta: this.transloco.translate(`estadoOrden.${e}.texto`),
      })),
    ),
  );
  protected readonly opcionesActivo = computed(() =>
    this.conTodos(
      this.activos().map((a) => ({ valor: a.ticker, etiqueta: a.ticker, descripcion: a.empresa })),
    ),
  );
  protected readonly opcionesTipo = computed(() =>
    this.conTodos<TipoOrdenRegistrada>(
      this.tipos.map((t) => ({
        valor: t,
        etiqueta: this.transloco.translate(`ordenes.tipos.${t}`),
      })),
    ),
  );
  protected readonly opcionesLado = computed(() =>
    this.conTodos<Lado>(
      this.lados.map((l) => ({
        valor: l,
        etiqueta: this.transloco.translate(`ordenes.lados.${this.claveLado(l)}`),
      })),
    ),
  );

  protected readonly estado = signal<FiltroEstado>(FILTROS_INICIALES.estado);
  protected readonly tickerFiltro = signal(FILTROS_INICIALES.ticker);
  protected readonly tipo = signal<FiltroTipo>(FILTROS_INICIALES.tipo);
  protected readonly lado = signal<FiltroLado>(FILTROS_INICIALES.lado);
  protected readonly desde = signal(FILTROS_INICIALES.desde);
  protected readonly hasta = signal(FILTROS_INICIALES.hasta);

  private readonly aplicados = signal<Filtros>(FILTROS_INICIALES);
  protected readonly paginaActual = signal(0);
  private readonly tamanoPagina = signal(TAMANO_PAGINA);
  private readonly resultado = signal<PaginaOrdenes | null>(null);

  protected readonly cargando = signal(true);
  protected readonly error = signal(false);
  protected readonly errorDetalle = signal('');
  protected readonly mensaje = signal('');
  protected readonly mensajeError = signal(false);

  protected readonly ordenes = computed(() => this.resultado()?.content ?? []);
  protected readonly totalElementos = computed(() => this.resultado()?.totalElements ?? 0);
  protected readonly totalPaginas = computed(() => this.resultado()?.totalPages ?? 0);
  protected readonly inicioRango = computed(() =>
    this.totalElementos() === 0 ? 0 : this.paginaActual() * this.tamanoPagina() + 1,
  );
  protected readonly finRango = computed(() =>
    Math.min((this.paginaActual() + 1) * this.tamanoPagina(), this.totalElementos()),
  );
  protected readonly hayAnterior = computed(() => this.paginaActual() > 0);
  protected readonly haySiguiente = computed(() => this.paginaActual() + 1 < this.totalPaginas());

  protected readonly seleccionada = signal<Orden | null>(null);
  protected readonly transiciones = signal<TransicionOrden[]>([]);
  protected readonly cargandoEstados = signal(false);
  protected readonly errorEstados = signal(false);

  private readonly pedirEstados = new Subject<string>();

  constructor() {
    this.pedirEstados
      .pipe(
        tap(() => {
          this.cargandoEstados.set(true);
          this.errorEstados.set(false);
          this.transiciones.set([]);
        }),
        switchMap((id) =>
          this.api.estados(id).pipe(
            map((historial) => [...historial.estados].sort((a, b) => a.numero - b.numero)),
            catchError(() => {
              this.errorEstados.set(true);
              return of([] as TransicionOrden[]);
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((historial) => {
        this.cargandoEstados.set(false);
        if (this.seleccionada()) {
          this.transiciones.set(historial);
        }
      });

    this.catalogo
      .todas()
      .pipe(
        catchError(() => of([])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((acciones) => {
        if (acciones.length > 0) {
          this.activos.set(
            acciones.map((a) => ({
              ticker: a.ticker,
              empresa: a.empresa,
            })),
          );
        }
      });

    this.seguirEstados();
    this.cargar();
  }

  /**
   * Cambios de estado en vivo (ms13): el estado de la fila cambia al instante y luego
   * la página se recarga en silencio (cantidad ejecutada, precio, órdenes nuevas).
   */
  private seguirEstados(): void {
    inject(TiempoReal)
      .de('orden.estado')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((e) => {
        const cambiar = (o: Orden): Orden =>
          o.id === e.ordenId ? { ...o, estado: e.estadoNuevo, motivo: e.motivo || o.motivo } : o;
        const pagina = this.resultado();
        if (pagina) {
          this.resultado.set({ ...pagina, content: pagina.content.map(cambiar) });
        }
        const elegida = this.seleccionada();
        if (elegida?.id === e.ordenId) {
          this.seleccionada.set(cambiar(elegida));
          this.pedirEstados.next(e.ordenId);
        }
        this.cargar(true);
      });
  }

  /**
   * GET /api/ordenes (ms04) con los filtros aplicados y la página actual. En
   * silencio (aviso en vivo) no muestra el indicador de carga ni borra la tabla.
   */
  protected cargar(silencioso = false): void {
    const filtros = this.aplicados();
    this.cargando.set(!silencioso);
    this.error.set(false);
    this.errorDetalle.set('');
    this.api
      .historial({
        estado: filtros.estado || null,
        ticker: filtros.ticker || null,
        tipoOrden: filtros.tipo || null,
        lado: filtros.lado || null,
        desde: aInstante(filtros.desde, false),
        hasta: aInstante(filtros.hasta, true),
        page: this.paginaActual(),
        size: this.tamanoPagina(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pagina) => {
          this.resultado.set(pagina);
          this.cargando.set(false);
        },
        error: (e: unknown) => {
          this.error.set(true);
          this.errorDetalle.set(detalleError(e) ?? '');
          this.cargando.set(false);
        },
      });
  }

  protected aplicar(): void {
    this.aplicados.set({
      estado: this.estado(),
      ticker: this.tickerFiltro(),
      tipo: this.tipo(),
      lado: this.lado(),
      desde: this.desde(),
      hasta: this.hasta(),
    });
    this.paginaActual.set(0);
    this.limpiarSeleccion();
    this.mensaje.set('');
    this.cargar();
  }

  protected limpiar(): void {
    this.estado.set(FILTROS_INICIALES.estado);
    this.tickerFiltro.set(FILTROS_INICIALES.ticker);
    this.tipo.set(FILTROS_INICIALES.tipo);
    this.lado.set(FILTROS_INICIALES.lado);
    this.desde.set(FILTROS_INICIALES.desde);
    this.hasta.set(FILTROS_INICIALES.hasta);
    this.aplicados.set(FILTROS_INICIALES);
    this.paginaActual.set(0);
    this.limpiarSeleccion();
    this.mensaje.set('');
    this.cargar();
  }

  protected recargar(): void {
    this.cargar();
  }

  protected irA(pagina: number): void {
    const total = this.totalPaginas();
    if (pagina < 0 || (total > 0 && pagina >= total)) {
      return;
    }
    this.paginaActual.set(pagina);
    this.limpiarSeleccion();
    this.cargar();
  }

  /** Selecciona una fila y consulta GET /api/ordenes/{id}/estados. */
  protected seleccionar(orden: Orden): void {
    if (this.seleccionada()?.id === orden.id) {
      this.limpiarSeleccion();
      return;
    }
    this.seleccionada.set(orden);
    this.pedirEstados.next(orden.id);
  }

  protected reintentarEstados(): void {
    const orden = this.seleccionada();
    if (orden) {
      this.pedirEstados.next(orden.id);
    }
  }

  private limpiarSeleccion(): void {
    this.seleccionada.set(null);
    this.transiciones.set([]);
    this.cargandoEstados.set(false);
    this.errorEstados.set(false);
  }

  /** POST /api/ordenes/{id}/cancelar: solo antes de llegar al broker. */
  protected cancelar(orden: Orden): void {
    this.api
      .cancelar(orden.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (actualizada) => {
          this.resultado.update((pagina) =>
            pagina
              ? {
                  ...pagina,
                  content: pagina.content.map((o) => (o.id === actualizada.id ? actualizada : o)),
                }
              : pagina,
          );
          if (this.seleccionada()?.id === actualizada.id) {
            this.seleccionada.set(actualizada);
          }
          this.mensajeError.set(false);
          this.mensaje.set(
            this.transloco.translate('ordenes.cancelada', { ticker: actualizada.ticker }),
          );
        },
        error: (e: unknown) => {
          this.mensajeError.set(true);
          this.mensaje.set(detalleError(e) ?? this.transloco.translate('ordenes.errorCarga'));
        },
      });
  }

  protected claveLado(lado: Lado): 'Compra' | 'Venta' {
    return lado === 'COMPRA' ? 'Compra' : 'Venta';
  }
}
