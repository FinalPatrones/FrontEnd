import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Dinero } from '../../compartido/dinero';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { FORMULARIO } from '../../compartido/formulario';
import { Administracion } from '../../core/administracion';
import {
  CierrePeriodo,
  DetalleLiquidacion,
  LiquidacionesApi,
  PaginaLiquidaciones,
  PendienteComisionista,
  errorDeLiquidacion,
} from '../../core/liquidaciones';

const TAMANO = 10;

/** Día de hoy en UTC (ms06 cierra los periodos por días UTC). */
export function hoyUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * UI-ADM-05 · Liquidación de comisionistas (HU-66, RF-54, CU-31). El administrador cierra el
 * periodo hasta una fecha, ve lo que se le debe a cada comisionista con el detalle por cliente
 * y por orden, y registra el pago con su fecha y referencia. El pago es definitivo: marca esas
 * comisiones como liquidadas en ms06 y queda en el historial.
 */
@Component({
  selector: 'aud-liquidaciones',
  imports: [Dinero, Fecha, NgTemplateOutlet, Revelar, TranslocoPipe, ...FORMULARIO],
  template: `
    <div class="encabezado" audRevelar>
      <span class="etiqueta">UI-ADM-05</span>
      <h1>{{ 'liquidaciones.titulo' | transloco }}</h1>
      <p class="texto-suave">{{ 'liquidaciones.subtitulo' | transloco }}</p>
    </div>

    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ e | transloco }}</div>
    }
    @if (exito(); as x) {
      <div class="aviso aviso--exito" role="status">
        {{ 'liquidaciones.registrada' | transloco: x }}
      </div>
    }

    <form
      novalidate
      class="filtros tarjeta"
      (submit)="$event.preventDefault(); consultar()"
      audRevelar
    >
      <aud-campo
        para="liq-hasta"
        [etiqueta]="'liquidaciones.cerrarHasta' | transloco"
        [ayuda]="'liquidaciones.cerrarHastaAyuda' | transloco"
      >
        <aud-fecha id="liq-hasta" [(valor)]="hasta" [max]="hoy" [borrable]="false" />
      </aud-campo>
      <button class="boton boton--primario" type="submit">
        {{ 'liquidaciones.consultar' | transloco }}
      </button>
    </form>

    @if (cierre(); as c) {
      <section class="kpis" audRevelar>
        <div class="tarjeta kpi">
          <span class="texto-suave">{{ 'liquidaciones.porPagar' | transloco }}</span>
          <strong class="grande">{{ c.total | dinero }}</strong>
          <span class="texto-suave">{{
            'liquidaciones.hastaDia' | transloco: { dia: c.hasta }
          }}</span>
        </div>
        <div class="tarjeta kpi">
          <span class="texto-suave">{{ 'liquidaciones.comisionistas' | transloco }}</span>
          <strong>{{ c.comisionistas.length }}</strong>
        </div>
        <div class="tarjeta kpi">
          <span class="texto-suave">{{ 'liquidaciones.comisiones' | transloco }}</span>
          <strong>{{ c.comisiones }}</strong>
        </div>
      </section>

      <section class="tarjeta" audRevelar>
        <h2>{{ 'liquidaciones.pendientes' | transloco }}</h2>
        @for (p of c.comisionistas; track p.comisionistaId) {
          <article class="comisionista" [attr.data-comisionista]="p.comisionistaId">
            <header>
              <div>
                <strong>{{ nombre(p.comisionistaId) }}</strong>
                <div class="texto-suave pequeno">
                  {{ 'liquidaciones.rango' | transloco: { n: p.comisiones } }}
                  {{ p.primeraComision | fecha: 'mediumDate' }} –
                  {{ p.ultimaComision | fecha: 'mediumDate' }}
                </div>
              </div>
              <div class="monto">
                <strong>{{ p.total | dinero }}</strong>
                <button class="boton boton--primario" type="button" (click)="abrirPago(p)">
                  {{ 'liquidaciones.registrarPago' | transloco }}
                </button>
              </div>
            </header>
            <details>
              <summary>
                {{ 'liquidaciones.verDetalle' | transloco: { n: p.clientes.length } }}
              </summary>
              <ng-container
                *ngTemplateOutlet="detalleClientes; context: { $implicit: p.clientes }"
              />
            </details>
          </article>
        } @empty {
          <p class="texto-suave">{{ 'liquidaciones.sinPendientes' | transloco }}</p>
        }
      </section>
    }

    <section class="tarjeta" audRevelar>
      <h2>{{ 'liquidaciones.historial' | transloco }}</h2>
      <div class="tabla-contenedor">
        <table class="tabla">
          <thead>
            <tr>
              <th>{{ 'liquidaciones.fechaPago' | transloco }}</th>
              <th>{{ 'liquidaciones.comisionista' | transloco }}</th>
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
                <td>{{ nombre(l.comisionistaId) }}</td>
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
                  <td colspan="7">
                    <p class="texto-suave pequeno">
                      {{
                        'liquidaciones.registradaPor'
                          | transloco
                            : {
                                quien: nombre(l.registradaPor),
                                cuando: (l.liquidadaEn | fecha: 'medium'),
                              }
                      }}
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
                <td colspan="7" class="texto-suave">
                  {{ 'liquidaciones.sinHistorial' | transloco }}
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
        <div class="cliente">
          <div class="cliente-cabecera">
            <span>{{ 'liquidaciones.cliente' | transloco }}: {{ nombre(cl.clienteId) }}</span>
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
                  <th class="num">{{ 'liquidaciones.parteComisionista' | transloco }}</th>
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
                      <div class="ids texto-suave">{{ o.ordenId ?? '—' }}</div>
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

    <aud-modal
      [(abierto)]="modalAbierto"
      [titulo]="'liquidaciones.registrarPago' | transloco"
      [descripcion]="'liquidaciones.definitivo' | transloco"
    >
      @if (aPagar(); as p) {
        <form novalidate class="pago" (submit)="$event.preventDefault(); pagar()">
          <p>
            {{ nombre(p.comisionistaId) }} ·
            <strong class="total-pago">{{ p.total | dinero }}</strong>
            <span class="texto-suave">
              ({{ 'liquidaciones.rango' | transloco: { n: p.comisiones } }})</span
            >
          </p>
          <aud-campo para="liq-fecha-pago" [etiqueta]="'liquidaciones.fechaPago' | transloco">
            <aud-fecha id="liq-fecha-pago" [(valor)]="fechaPago" [borrable]="false" />
          </aud-campo>
          <aud-campo
            para="liq-referencia"
            [etiqueta]="'liquidaciones.referencia' | transloco"
            [ayuda]="'liquidaciones.referenciaAyuda' | transloco"
            [error]="referenciaInvalida() ? ('liquidaciones.errReferenciaCorta' | transloco) : null"
            [requerido]="true"
          >
            <aud-texto
              id="liq-referencia"
              [(valor)]="referencia"
              [maximo]="100"
              [invalido]="referenciaInvalida()"
            />
          </aud-campo>
          <aud-campo para="liq-notas" [etiqueta]="'liquidaciones.notas' | transloco">
            <aud-area-texto id="liq-notas" [(valor)]="notas" [maximo]="500" />
          </aud-campo>
          @if (errorPago(); as e) {
            <div class="aviso aviso--error" role="alert">{{ e | transloco }}</div>
          }
          <div class="botones">
            <button class="boton" type="button" (click)="modalAbierto.set(false)">
              {{ 'liquidaciones.cancelar' | transloco }}
            </button>
            <button
              class="boton boton--primario"
              type="submit"
              [disabled]="enviando() || !referenciaValida()"
            >
              {{ 'liquidaciones.confirmarPago' | transloco }}
            </button>
          </div>
        </form>
      }
    </aud-modal>
  `,
  styles: `
    .encabezado {
      margin-bottom: 16px;
    }
    .encabezado h1 {
      margin: 4px 0 0;
    }
    .encabezado p {
      margin: 4px 0 0;
    }
    .aviso,
    .filtros,
    .kpis,
    section {
      margin-bottom: 16px;
    }
    .filtros {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: flex-end;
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
      color: var(--alerta, var(--primario));
    }
    h2 {
      margin: 0 0 12px;
      font-size: 1.05rem;
    }
    .comisionista {
      border-top: 1px solid var(--borde);
      padding: 12px 0;
    }
    .comisionista header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .monto {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .monto strong {
      font-size: 1.1rem;
    }
    details summary {
      cursor: pointer;
      margin-top: 8px;
      color: var(--primario);
      font-size: 0.88rem;
    }
    .cliente {
      margin: 10px 0 0 12px;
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
    .ids {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.7rem;
      overflow-wrap: anywhere;
    }
    .paginacion {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 10px;
    }
    .pago {
      display: grid;
      gap: 12px;
    }
    .botones {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
  `,
})
export class Liquidaciones {
  private readonly api = inject(LiquidacionesApi);
  private readonly usuarios = inject(Administracion);

  protected readonly hoy = hoyUtc();
  protected readonly hasta = signal(this.hoy);
  protected readonly cierre = signal<CierrePeriodo | null>(null);
  protected readonly historial = signal<PaginaLiquidaciones | null>(null);
  protected readonly abierta = signal<DetalleLiquidacion | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly exito = signal<{ nombre: string; total: string } | null>(null);
  /** Nombre de cada usuario de ms01 ya resuelto (o en camino: cadena vacía). */
  private readonly nombres = signal<Record<string, string>>({});

  protected readonly modalAbierto = signal(false);
  protected readonly aPagar = signal<PendienteComisionista | null>(null);
  protected readonly fechaPago = signal(this.hoy);
  protected readonly referencia = signal('');
  protected readonly notas = signal('');
  protected readonly enviando = signal(false);
  protected readonly errorPago = signal<string | null>(null);
  protected readonly referenciaValida = computed(() => this.referencia().trim().length >= 3);
  protected readonly referenciaInvalida = computed(
    () => this.referencia().length > 0 && !this.referenciaValida(),
  );

  constructor() {
    this.consultar();
    this.cargarHistorial(0);
  }

  protected consultar(): void {
    this.error.set(null);
    this.api.pendientes(this.hasta() || this.hoy).subscribe({
      next: (c) => {
        this.cierre.set(c);
        for (const p of c.comisionistas) {
          this.resolver(p.comisionistaId);
          p.clientes.forEach((cl) => this.resolver(cl.clienteId));
        }
      },
      error: () => this.error.set('liquidaciones.noDisponible'),
    });
  }

  protected cargarHistorial(pagina: number): void {
    this.api.historial(pagina, TAMANO).subscribe({
      next: (h) => {
        this.historial.set(h);
        h.contenido.forEach((l) => this.resolver(l.comisionistaId));
      },
      error: () => this.error.set('liquidaciones.noDisponible'),
    });
  }

  protected verDetalle(id: string): void {
    if (this.abierta()?.liquidacion.id === id) {
      this.abierta.set(null);
      return;
    }
    this.api.detalle(id).subscribe({
      next: (d) => {
        this.abierta.set(d);
        this.resolver(d.liquidacion.registradaPor);
        d.clientes.forEach((cl) => this.resolver(cl.clienteId));
      },
      error: () => this.error.set('liquidaciones.noDisponible'),
    });
  }

  protected abrirPago(p: PendienteComisionista): void {
    this.aPagar.set(p);
    this.fechaPago.set(this.hoy);
    this.referencia.set('');
    this.notas.set('');
    this.errorPago.set(null);
    this.modalAbierto.set(true);
  }

  protected pagar(): void {
    const p = this.aPagar();
    const cierre = this.cierre();
    if (!p || !cierre || !this.referenciaValida() || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.errorPago.set(null);
    this.api
      .registrar({
        comisionistaId: p.comisionistaId,
        hasta: cierre.hasta,
        fechaPago: this.fechaPago() || this.hoy,
        referencia: this.referencia().trim(),
        ...(this.notas().trim() ? { notas: this.notas().trim() } : {}),
        totalEsperado: p.total,
      })
      .subscribe({
        next: (d) => {
          this.enviando.set(false);
          this.modalAbierto.set(false);
          this.exito.set({
            nombre: this.nombre(p.comisionistaId),
            total: d.liquidacion.total.toFixed(2),
          });
          this.consultar();
          this.cargarHistorial(0);
        },
        error: (e: unknown) => {
          this.enviando.set(false);
          this.errorPago.set(errorDeLiquidacion(e));
        },
      });
  }

  /** Nombre del usuario según ms01; mientras llega (o si no se puede), su id corto. */
  protected nombre(id: string): string {
    return this.nombres()[id] || id.slice(0, 8);
  }

  private resolver(id: string): void {
    if (id in this.nombres()) {
      return;
    }
    this.nombres.update((n) => ({ ...n, [id]: '' }));
    this.usuarios.detalle(id).subscribe({
      next: (u) =>
        this.nombres.update((n) => ({
          ...n,
          [id]: `${u.nombre} ${u.apellido}`.trim() || u.correo,
        })),
      error: () => undefined,
    });
  }
}
