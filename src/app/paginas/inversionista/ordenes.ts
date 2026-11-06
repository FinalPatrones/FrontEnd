import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Orden, OrdenesApi, detalleError } from '../../core/trading';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { FormsModule } from '@angular/forms';
import { Dinero } from '../../compartido/dinero';
import { Revelar } from '../../compartido/efectos';

type Pestana = 'activas' | 'historial';
type Tono = 'neutro' | 'info' | 'positivo' | 'negativo' | 'aviso';

interface OrdenFila {
  id: string;
  ticker: string;
  empresa: string;
  lado: 'Compra' | 'Venta';
  tipo: string;
  cantidad: number;
  precio: number | null;
  estado: string;
  tono: Tono;
  fecha: string;
  fechaIso: string;
  cancelable: boolean;
  final: boolean;
}

interface Filtros {
  estado: string;
  activo: string;
  desde: string;
  hasta: string;
}

const FINALES = new Set(['EJECUTADA', 'CANCELADA', 'RECHAZADA', 'EXPIRADA', 'FALLIDA']);
const TONOS: Record<string, Tono> = {
  EJECUTADA: 'positivo',
  RECHAZADA: 'negativo',
  FALLIDA: 'negativo',
  ENVIADA: 'info',
  EN_EJECUCION: 'info',
  EN_REVISION: 'aviso',
  DETENIDA: 'aviso',
};

/** Fila de la tabla a partir de la orden de ms04. */
function aFila(o: Orden): OrdenFila {
  const fecha = new Date(o.creadaEn);
  return {
    id: o.id,
    ticker: o.ticker,
    empresa: o.mercadoCodigo,
    lado: o.lado === 'COMPRA' ? 'Compra' : 'Venta',
    tipo: o.tipo === 'MARKET' ? 'Market' : 'Limit',
    cantidad: o.cantidad,
    precio: o.precioPromedio ?? o.precioLimite,
    estado: o.encolada ? 'ordenes.estados.pendienteEncolada' : `estadoOrden.${o.estado}.texto`,
    tono: o.encolada ? 'aviso' : (TONOS[o.estado] ?? 'neutro'),
    fecha: fecha.toLocaleString(undefined, {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }),
    fechaIso: o.creadaEn,
    cancelable: o.estado === 'PENDIENTE',
    final: FINALES.has(o.estado),
  };
}

const FILTROS_INICIALES: Filtros = {
  estado: 'ordenes.todos',
  activo: 'ordenes.todos',
  desde: '',
  hasta: '',
};

@Component({
  selector: 'aud-ordenes',
  imports: [TranslocoPipe, Dinero, FormsModule, Revelar, RouterLink],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'ordenes.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'ordenes.subtitulo' | transloco }}</p>
      </div>
    </div>

    <div class="pestanas" role="tablist" [attr.aria-label]="'ordenes.vista' | transloco" audRevelar>
      <button
        class="pestana"
        type="button"
        role="tab"
        [class.activa]="pestana() === 'activas'"
        [attr.aria-selected]="pestana() === 'activas'"
        (click)="pestana.set('activas')"
      >
        {{ 'ordenes.activas' | transloco: { n: activas() } }}
      </button>
      <button
        class="pestana"
        type="button"
        role="tab"
        [class.activa]="pestana() === 'historial'"
        [attr.aria-selected]="pestana() === 'historial'"
        (click)="pestana.set('historial')"
      >
        {{ 'ordenes.historial' | transloco }}
      </button>
    </div>

    @if (pestana() === 'activas' || ordenes().length > 0) {
      <section class="tarjeta filtros" audRevelar>
        <label class="campo">
          <span class="etiqueta">{{ 'ordenes.estado' | transloco }}</span>
          <select [ngModel]="estado()" (ngModelChange)="estado.set($event)">
            @for (e of estados(); track e) {
              <option [value]="e">{{ e | transloco }}</option>
            }
          </select>
        </label>
        <label class="campo">
          <span class="etiqueta">{{ 'ordenes.activo' | transloco }}</span>
          <select [ngModel]="activoFiltro()" (ngModelChange)="activoFiltro.set($event)">
            @for (a of activos(); track a) {
              <option [value]="a">{{ a | transloco }}</option>
            }
          </select>
        </label>
        <label class="campo">
          <span class="etiqueta">{{ 'ordenes.desde' | transloco }}</span>
          <input type="date" [ngModel]="desde()" (ngModelChange)="desde.set($event)" />
        </label>
        <label class="campo">
          <span class="etiqueta">{{ 'ordenes.hasta' | transloco }}</span>
          <input type="date" [ngModel]="hasta()" (ngModelChange)="hasta.set($event)" />
        </label>
        <button class="boton boton--primario" type="button" (click)="aplicar()">
          {{ 'ordenes.aplicar' | transloco }}
        </button>
      </section>

      @if (mensaje()) {
        <div class="aviso aviso--exito" role="status" audRevelar>{{ mensaje() | transloco }}</div>
      }

      <div class="tabla-contenedor" audRevelar>
        <table class="tabla tabla-ordenes">
          <thead>
            <tr>
              <th>{{ 'ordenes.activo' | transloco }}</th>
              <th>{{ 'ordenes.lado' | transloco }}</th>
              <th>{{ 'ordenes.tipo' | transloco }}</th>
              <th class="num">{{ 'ordenes.cantidad' | transloco }}</th>
              <th class="num">{{ 'ordenes.precio' | transloco }}</th>
              <th>{{ 'ordenes.estado' | transloco }}</th>
              <th>{{ 'ordenes.fecha' | transloco }}</th>
              <th class="acciones-col">{{ 'ordenes.acciones' | transloco }}</th>
            </tr>
          </thead>
          <tbody>
            @for (orden of ordenesFiltradas(); track orden.id) {
              <tr>
                <td>
                  <div class="activo-datos">
                    <a [routerLink]="['/app/ordenes', orden.id]"
                      ><strong>{{ orden.ticker }}</strong></a
                    >
                    <span class="texto-suave">{{ orden.empresa }}</span>
                  </div>
                </td>
                <td>
                  <span
                    [class.positivo]="orden.lado === 'Compra'"
                    [class.negativo]="orden.lado === 'Venta'"
                  >
                    {{ 'ordenes.lados.' + orden.lado | transloco }}
                  </span>
                </td>
                <td>{{ orden.tipo }}</td>
                <td class="num">{{ orden.cantidad }}</td>
                <td class="num">{{ orden.precio | dinero }}</td>
                <td>
                  <span class="pastilla" [class]="claseEstado(orden.tono)">{{
                    orden.estado | transloco
                  }}</span>
                </td>
                <td class="texto-suave">{{ orden.fecha }}</td>
                <td class="acciones-col">
                  @if (orden.cancelable) {
                    <button class="boton-cancelar" type="button" (click)="cancelar(orden)">
                      {{ 'ordenes.cancelar' | transloco }}
                    </button>
                  } @else {
                    <span class="texto-suave">—</span>
                  }
                </td>
              </tr>
            } @empty {
              <tr>
                <td class="sin-resultados" colspan="8">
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
            'ordenes.mostrando'
              | transloco: { n: ordenesFiltradas().length, total: ordenes().length }
          }}
        </span>
        <div class="controles">
          <button class="boton" type="button" disabled>{{ 'ordenes.anterior' | transloco }}</button>
          <button class="boton" type="button" disabled>
            {{ 'ordenes.siguiente' | transloco }}
          </button>
        </div>
      </footer>
    } @else {
      <section class="tarjeta estado-vacio" audRevelar>
        <h2>{{ 'ordenes.sinHistorial' | transloco }}</h2>
        <p class="texto-suave">{{ 'ordenes.historialAyuda' | transloco }}</p>
      </section>
    }
  `,
  styles: `
    .encabezado {
      margin-bottom: 16px;
    }
    .encabezado p {
      margin: 4px 0 0;
    }
    .pestanas {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
      border-bottom: 1px solid var(--border-default);
    }
    .pestana {
      padding: 10px 18px;
      margin-bottom: -1px;
      border: none;
      border-bottom: 2px solid transparent;
      background: transparent;
      color: var(--texto-suave);
      font: inherit;
      font-weight: 700;
      cursor: pointer;
    }
    .pestana:hover {
      color: var(--texto);
    }
    .pestana.activa {
      border-bottom-color: var(--color-mint);
      color: var(--color-mint);
      text-shadow: 0 0 18px var(--glow-green);
    }
    .filtros {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr)) auto;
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
    .boton-cancelar {
      border: none;
      background: transparent;
      color: var(--negativo);
      font: inherit;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
    }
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
    @media (max-width: 900px) {
      .filtros {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .filtros .boton {
        grid-column: 1 / -1;
      }
    }
    @media (max-width: 560px) {
      .filtros {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class Ordenes {
  private readonly transloco = inject(TranslocoService);
  protected readonly pestana = signal<Pestana>('activas');
  private readonly api = inject(OrdenesApi);
  protected readonly ordenes = signal<OrdenFila[]>([]);
  protected readonly activas = computed(() => this.ordenes().filter((o) => !o.final).length);
  protected readonly estado = signal(FILTROS_INICIALES.estado);
  protected readonly activoFiltro = signal(FILTROS_INICIALES.activo);
  protected readonly desde = signal(FILTROS_INICIALES.desde);
  protected readonly hasta = signal(FILTROS_INICIALES.hasta);
  protected readonly aplicados = signal(FILTROS_INICIALES);
  protected readonly mensaje = signal('');

  protected readonly estados = computed(() => [
    'ordenes.todos',
    ...Array.from(new Set(this.ordenes().map((o) => o.estado))),
  ]);
  protected readonly activos = computed(() => [
    'ordenes.todos',
    ...Array.from(new Set(this.ordenes().map((o) => o.ticker))),
  ]);

  constructor() {
    this.cargar();
  }

  /** GET /api/ordenes (ms04): las del usuario, de la más reciente a la más vieja. */
  private cargar(): void {
    this.api
      .historial()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (lista) => this.ordenes.set(lista.map(aFila)),
        error: (e: unknown) => this.mensaje.set(detalleError(e) ?? 'ordenes.errorCarga'),
      });
  }

  protected readonly ordenesFiltradas = computed(() => {
    const filtros = this.aplicados();
    const historial = this.pestana() === 'historial';
    return this.ordenes().filter((orden) => {
      if (orden.final !== historial) {
        return false;
      }
      if (filtros.estado !== 'ordenes.todos' && orden.estado !== filtros.estado) {
        return false;
      }
      if (filtros.activo !== 'ordenes.todos' && orden.ticker !== filtros.activo) {
        return false;
      }
      const dia = orden.fechaIso.slice(0, 10);
      return (!filtros.desde || dia >= filtros.desde) && (!filtros.hasta || dia <= filtros.hasta);
    });
  });

  protected aplicar(): void {
    this.aplicados.set({
      estado: this.estado(),
      activo: this.activoFiltro(),
      desde: this.desde(),
      hasta: this.hasta(),
    });
    this.mensaje.set('');
  }

  /** POST /api/ordenes/{id}/cancelar: solo antes de llegar al broker. */
  protected cancelar(orden: OrdenFila): void {
    this.api.cancelar(orden.id).subscribe({
      next: (o) => {
        this.ordenes.update((lista) => lista.map((x) => (x.id === o.id ? aFila(o) : x)));
        this.mensaje.set(this.transloco.translate('ordenes.cancelada', { ticker: orden.ticker }));
      },
      error: (e: unknown) => this.mensaje.set(detalleError(e) ?? 'ordenes.errorCarga'),
    });
  }

  protected claseEstado(tono: Tono): string {
    return tono === 'neutro' ? '' : `pastilla--${tono}`;
  }
}
