import { NgTemplateOutlet } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Dinero } from '../../compartido/dinero';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { AsesoriaApi } from '../../core/asesoria';
import {
  DetalleLiquidacionPropia,
  MisLiquidacionesApi,
  PaginaLiquidacionesPropias,
  PendientePropio,
} from '../../core/liquidaciones';

const TAMANO = 10;

/**
 * UI-COM-07 · Mis liquidaciones (HU-66, RF-54, CU-31). El comisionista ve lo que se le debe y
 * aún no se ha pagado (por cliente y por orden), los pagos que el administrador registró con su
 * fecha y referencia, y qué comisiones cubrió cada uno. Solo lectura: el pago lo registra el
 * administrador en UI-ADM-05 y ms08 le avisa por correo.
 */
@Component({
  selector: 'aud-mis-liquidaciones',
  imports: [Dinero, Fecha, NgTemplateOutlet, Revelar, RouterLink, TranslocoPipe],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'misLiquidaciones.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'misLiquidaciones.ayuda' | transloco }}</p>
      </div>
      <a class="boton" routerLink="/asesor/comisiones">
        {{ 'misLiquidaciones.verComisiones' | transloco }}
      </a>
    </div>

    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ e | transloco }}</div>
    }

    @if (pendiente(); as p) {
      <section class="kpis" audRevelar>
        <div class="tarjeta kpi">
          <span class="texto-suave">{{ 'misLiquidaciones.porCobrar' | transloco }}</span>
          <strong class="grande">{{ p.total | dinero }}</strong>
          <span class="texto-suave">{{
            'misLiquidaciones.hastaHoy' | transloco: { dia: p.hasta }
          }}</span>
        </div>
        <div class="tarjeta kpi">
          <span class="texto-suave">{{ 'misLiquidaciones.comisiones' | transloco }}</span>
          <strong>{{ p.comisiones }}</strong>
          @if (p.primeraComision && p.ultimaComision) {
            <span class="texto-suave">
              {{ p.primeraComision | fecha: 'mediumDate' }} –
              {{ p.ultimaComision | fecha: 'mediumDate' }}
            </span>
          }
        </div>
        @if (historial(); as h) {
          <div class="tarjeta kpi">
            <span class="texto-suave">{{ 'misLiquidaciones.pagos' | transloco }}</span>
            <strong>{{ h.total }}</strong>
            @if (h.contenido[0]; as ultimo) {
              <span class="texto-suave">{{
                'misLiquidaciones.ultimoPago'
                  | transloco: { dia: ultimo.fechaPago, total: (ultimo.total | dinero) }
              }}</span>
            }
          </div>
        }
      </section>

      <section class="tarjeta" audRevelar>
        <h2>{{ 'misLiquidaciones.pendiente' | transloco }}</h2>
        @if (p.clientes.length === 0) {
          <p class="texto-suave">{{ 'misLiquidaciones.sinPendiente' | transloco }}</p>
        } @else {
          <p class="texto-suave pequeno">{{ 'misLiquidaciones.notaPendiente' | transloco }}</p>
          <ng-container *ngTemplateOutlet="detalleClientes; context: { $implicit: p.clientes }" />
        }
      </section>
    } @else if (!error()) {
      <p class="texto-suave" role="status">{{ 'asesoria.cargando' | transloco }}</p>
    }

    <section class="tarjeta" audRevelar>
      <h2>{{ 'misLiquidaciones.historial' | transloco }}</h2>
      <div class="tabla-contenedor">
        <table class="tabla">
          <thead>
            <tr>
              <th>{{ 'liquidaciones.fechaPago' | transloco }}</th>
              <th>{{ 'liquidaciones.periodo' | transloco }}</th>
              <th>{{ 'liquidaciones.referencia' | transloco }}</th>
              <th class="num">{{ 'liquidaciones.comisiones' | transloco }}</th>
              <th class="num">{{ 'liquidaciones.total' | transloco }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (l of historial()?.contenido ?? []; track l.id) {
              <tr [attr.data-liquidacion]="l.id">
                <td>{{ l.fechaPago }}</td>
                <td>{{ l.periodoDesde }} – {{ l.periodoHasta }}</td>
                <td>
                  {{ l.referencia }}
                  @if (l.notas) {
                    <div class="texto-suave pequeno">{{ l.notas }}</div>
                  }
                </td>
                <td class="num">{{ l.comisiones }}</td>
                <td class="num">
                  <strong>{{ l.total | dinero }}</strong>
                </td>
                <td>
                  <button class="boton boton--texto" type="button" (click)="verDetalle(l.id)">
                    {{
                      (abierta()?.liquidacion?.id === l.id
                        ? 'liquidaciones.ocultar'
                        : 'liquidaciones.verComisiones'
                      ) | transloco
                    }}
                  </button>
                </td>
              </tr>
              @if (abierta()?.liquidacion?.id === l.id) {
                <tr class="detalle">
                  <td colspan="6">
                    <p class="texto-suave pequeno">
                      {{ 'misLiquidaciones.registrada' | transloco }}
                      {{ l.liquidadaEn | fecha: 'medium' }}
                    </p>
                    <ng-container
                      *ngTemplateOutlet="
                        detalleClientes;
                        context: { $implicit: abierta()!.clientes }
                      "
                    />
                  </td>
                </tr>
              }
            } @empty {
              <tr>
                <td colspan="6" class="texto-suave">
                  {{ 'misLiquidaciones.sinHistorial' | transloco }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (historial(); as h) {
        @if (h.total > h.tamano) {
          <div class="paginacion">
            <span class="texto-suave">{{ 'fondo.total' | transloco: { n: h.total } }}</span>
            <div>
              <button
                class="boton boton--texto"
                type="button"
                [disabled]="h.pagina === 0"
                (click)="cargarHistorial(h.pagina - 1)"
              >
                {{ 'fondo.anterior' | transloco }}
              </button>
              <button
                class="boton boton--texto"
                type="button"
                [disabled]="(h.pagina + 1) * h.tamano >= h.total"
                (click)="cargarHistorial(h.pagina + 1)"
              >
                {{ 'fondo.siguiente' | transloco }}
              </button>
            </div>
          </div>
        }
      }
    </section>

    <ng-template #detalleClientes let-clientes>
      @for (cl of clientes; track cl.clienteId) {
        <div class="cliente" [attr.data-cliente]="cl.clienteId">
          <div class="cliente-cabecera">
            <span>{{ nombre(cl.clienteId) }}</span>
            <strong>{{ cl.total | dinero }}</strong>
          </div>
          <div class="tabla-contenedor">
            <table class="tabla compacta">
              <thead>
                <tr>
                  <th>{{ 'liquidaciones.fecha' | transloco }}</th>
                  <th>{{ 'liquidaciones.orden' | transloco }}</th>
                  <th class="num">{{ 'liquidaciones.base' | transloco }}</th>
                  <th class="num">{{ 'liquidaciones.comisionCobrada' | transloco }}</th>
                  <th class="num">{{ 'comisionesAsesor.paraUsted' | transloco }}</th>
                </tr>
              </thead>
              <tbody>
                @for (o of cl.ordenes; track o.ordenId ?? o.ultimaEjecucion) {
                  <tr>
                    <td>{{ o.ultimaEjecucion | fecha: 'short' }}</td>
                    <td>
                      {{ o.tipoMovimiento }} {{ o.ticker ?? '' }}
                      @if (o.ejecuciones > 1) {
                        <span class="texto-suave">
                          ({{ 'liquidaciones.ejecuciones' | transloco: { n: o.ejecuciones } }})
                        </span>
                      }
                    </td>
                    <td class="num">{{ o.base | dinero }}</td>
                    <td class="num">
                      {{ o.comision | dinero }}
                      <span class="texto-suave">({{ o.porcentaje }} %)</span>
                    </td>
                    <td class="num">
                      <strong>{{ o.parteComisionista | dinero }}</strong>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    </ng-template>
  `,
  styles: `
    .encabezado {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 16px;
    }
    .encabezado h1 {
      margin: 0;
    }
    .encabezado p {
      margin: 4px 0 0;
    }
    .aviso,
    .kpis,
    section {
      margin-bottom: 16px;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
    }
    .kpi {
      display: grid;
      gap: 4px;
      align-content: start;
    }
    .kpi span {
      font-size: 0.8rem;
    }
    .kpi strong {
      font-size: 1.2rem;
    }
    .grande {
      font-size: 1.6rem !important;
      color: var(--positivo, var(--primario));
    }
    h2 {
      margin: 0 0 12px;
      font-size: 1.05rem;
    }
    .cliente {
      margin: 10px 0 0;
    }
    .cliente-cabecera {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      font-size: 0.9rem;
      margin-bottom: 4px;
    }
    .pequeno {
      font-size: 0.78rem;
    }
    .tabla-contenedor {
      overflow-x: auto;
    }
    .tabla {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.88rem;
    }
    .tabla th,
    .tabla td {
      padding: 8px 6px;
      border-bottom: 1px solid var(--borde);
      text-align: left;
      vertical-align: top;
    }
    .tabla th {
      color: var(--texto-suave);
      font-size: 0.75rem;
    }
    .compacta td,
    .compacta th {
      padding: 5px 6px;
      font-size: 0.8rem;
    }
    tr.detalle > td {
      background: var(--superficie-2, transparent);
    }
    .num {
      text-align: right !important;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    .paginacion {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 10px;
    }
  `,
})
export class MisLiquidaciones {
  private readonly api = inject(MisLiquidacionesApi);
  private readonly asesoria = inject(AsesoriaApi);

  protected readonly pendiente = signal<PendientePropio | null>(null);
  protected readonly historial = signal<PaginaLiquidacionesPropias | null>(null);
  protected readonly abierta = signal<DetalleLiquidacionPropia | null>(null);
  protected readonly error = signal<string | null>(null);
  /** Nombre de cada cliente vigente (ms12); los anteriores se muestran con su id corto. */
  private readonly nombres = signal<Record<string, string>>({});

  constructor() {
    this.asesoria.clientes().subscribe({
      next: ({ clientes }) =>
        this.nombres.set(
          Object.fromEntries(
            clientes
              .filter((c) => !!c.clienteNombre)
              .map((c) => [c.inversionistaId, c.clienteNombre as string]),
          ),
        ),
      error: () => undefined,
    });
    this.api.pendiente().subscribe({
      next: (p) => this.pendiente.set(p),
      error: () => this.error.set('liquidaciones.noDisponible'),
    });
    this.cargarHistorial(0);
  }

  protected cargarHistorial(pagina: number): void {
    this.api.historial(pagina, TAMANO).subscribe({
      next: (h) => this.historial.set(h),
      error: () => this.error.set('liquidaciones.noDisponible'),
    });
  }

  protected verDetalle(id: string): void {
    if (this.abierta()?.liquidacion.id === id) {
      this.abierta.set(null);
      return;
    }
    this.api.detalle(id).subscribe({
      next: (d) => this.abierta.set(d),
      error: () => this.error.set('liquidaciones.noDisponible'),
    });
  }

  protected nombre(id: string): string {
    return this.nombres()[id] || `${id.slice(0, 8)}…`;
  }
}
