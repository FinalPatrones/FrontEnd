import { DecimalPipe } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { EntradaBitacora, OrdenFirmada, Plan } from '../core/asesoria';
import { Fecha } from './formato';

/** Planes de un comisionista: el cliente los aprueba o rechaza; el comisionista los retira. */
@Component({
  selector: 'aud-lista-planes',
  imports: [Fecha, TranslocoPipe],
  template: `
    @for (p of planes(); track p.id) {
      <article class="tarjeta plan" [attr.data-plan]="p.id">
        <header>
          <div>
            <h3>{{ p.titulo }}</h3>
            <p class="texto-suave">
              {{ p.creadoEn | fecha: 'short' }}
              @if (p.estado === 'PENDIENTE') {
                · {{ 'asesoria.vence' | transloco }} {{ p.venceEn | fecha: 'short' }}
              }
            </p>
          </div>
          <span
            class="pastilla"
            [class.pastilla--aviso]="p.estado === 'PENDIENTE'"
            [class.pastilla--positivo]="p.estado === 'APROBADO'"
            [class.pastilla--negativo]="p.estado === 'RECHAZADO'"
            >{{ 'asesoria.estadosPlan.' + p.estado | transloco }}</span
          >
        </header>
        @if (p.justificacion) {
          <p class="justificacion">{{ p.justificacion }}</p>
        }
        <table class="items">
          <thead>
            <tr>
              <th>{{ 'asesoria.accion' | transloco }}</th>
              <th>{{ 'asesoria.operacion' | transloco }}</th>
              <th class="num">{{ 'asesoria.cantidad' | transloco }}</th>
              <th class="num">{{ 'asesoria.totalEstimado' | transloco }}</th>
            </tr>
          </thead>
          <tbody>
            @for (i of p.items; track $index) {
              <tr>
                <td>
                  <strong>{{ i.ticker }}</strong>
                  <span class="texto-suave">{{ i.mercadoCodigo }}</span>
                </td>
                <td>
                  {{ 'asesoria.lados.' + i.lado | transloco }} ·
                  {{ 'asesoria.tipos.' + i.tipo | transloco }}
                  @if (i.precioLimite) {
                    · USD {{ i.precioLimite }}
                  }
                </td>
                <td class="num">{{ i.cantidad }}</td>
                <td class="num">USD {{ i.totalEstimado }}</td>
              </tr>
            }
          </tbody>
          <tfoot>
            <tr>
              <td colspan="3">{{ 'asesoria.total' | transloco }}</td>
              <td class="num">
                <strong>USD {{ p.totalEstimado }}</strong>
              </td>
            </tr>
          </tfoot>
        </table>
        @if (p.motivoRechazo) {
          <p class="texto-suave">{{ 'asesoria.motivo' | transloco }}: {{ p.motivoRechazo }}</p>
        }
        @if (p.estado === 'PENDIENTE') {
          <div class="acciones">
            @if (modo() === 'inversionista') {
              <button class="boton" type="button" (click)="rechazar.emit(p)">
                {{ 'asesoria.rechazar' | transloco }}
              </button>
              <button class="boton boton--primario" type="button" (click)="aprobar.emit(p)">
                {{ 'asesoria.aprobar' | transloco }}
              </button>
            } @else {
              <button class="boton" type="button" (click)="retirar.emit(p)">
                {{ 'asesoria.retirar' | transloco }}
              </button>
            }
          </div>
        }
      </article>
    } @empty {
      <p class="texto-suave">{{ 'asesoria.sinPlanes' | transloco }}</p>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 12px;
    }
    .plan {
      display: grid;
      gap: 10px;
    }
    header {
      display: flex;
      justify-content: space-between;
      gap: 10px;
      align-items: flex-start;
    }
    h3 {
      margin: 0;
      font-size: 1rem;
    }
    header p,
    .justificacion {
      margin: 4px 0 0;
    }
    .items {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.9rem;
    }
    .items th,
    .items td {
      padding: 6px 4px;
      border-bottom: 1px solid var(--borde);
      text-align: left;
    }
    .items th {
      color: var(--texto-suave);
      font-size: 0.75rem;
    }
    .num {
      text-align: right !important;
      font-variant-numeric: tabular-nums;
    }
    tfoot td {
      border-bottom: 0;
    }
    .acciones {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
  `,
})
export class ListaPlanes {
  readonly planes = input.required<Plan[]>();
  readonly modo = input<'inversionista' | 'comisionista'>('inversionista');
  readonly aprobar = output<Plan>();
  readonly rechazar = output<Plan>();
  readonly retirar = output<Plan>();
}

/** Comisión de la plataforma sobre el valor operado (la misma que muestra Confirmar orden). */
export const PCT_COMISION = 0.02;
/** Parte de la comisión que recibe el comisionista (reparto 60 % Acciones UD / 40 %). */
export const PCT_COMISIONISTA = 0.4;

/**
 * Reparto de una orden firmada entre el comisionista y el cliente: el real de ms06 si ya se
 * liquidó; si no, estimado con las constantes de arriba.
 */
export interface RepartoOrden {
  /** Valor operado: ejecutado si ms04 ya lo informa; si no, el total estimado. */
  valor: number;
  ejecutada: boolean;
  comision: number;
  comisionista: number;
  /** Venta: lo que recibe el cliente. Compra: lo que invierte el cliente (valor + comisión). */
  cliente: number;
}

export function repartoOrden(o: OrdenFirmada): RepartoOrden | null {
  // Comisión real de ms06 (por mercado y con el reparto vigente): no se estima.
  if (o.comision) {
    const valor = Number(o.comision.base);
    const comision = Number(o.comision.total);
    return {
      valor,
      ejecutada: true,
      comision,
      comisionista: Number(o.comision.parteComisionista),
      cliente: o.lado === 'VENTA' ? valor - comision : valor + comision,
    };
  }
  const ejecutada = !!o.cantidadEjecutada && o.precioPromedio !== null;
  const valor = ejecutada ? o.cantidadEjecutada! * o.precioPromedio! : Number(o.totalEstimado);
  if (!Number.isFinite(valor) || valor <= 0) {
    return null;
  }
  const comision = valor * PCT_COMISION;
  return {
    valor,
    ejecutada,
    comision,
    comisionista: comision * PCT_COMISIONISTA,
    cliente: o.lado === 'VENTA' ? valor - comision : valor + comision,
  };
}

/**
 * Órdenes que el comisionista firmó, con su estado en ms04. Con `reparto` (vista del
 * comisionista) agrega cuánto le queda a él por la operación y cuánto al cliente.
 */
@Component({
  selector: 'aud-tabla-ordenes-asesoria',
  imports: [DecimalPipe, Fecha, TranslocoPipe],
  template: `
    <div class="tabla-contenedor">
      <table class="tabla">
        <thead>
          <tr>
            <th>{{ 'asesoria.firmada' | transloco }}</th>
            <th>{{ 'asesoria.accion' | transloco }}</th>
            <th>{{ 'asesoria.operacion' | transloco }}</th>
            <th class="num">{{ 'asesoria.cantidad' | transloco }}</th>
            <th class="num">{{ 'asesoria.totalEstimado' | transloco }}</th>
            <th>{{ 'asesoria.origen' | transloco }}</th>
            <th>{{ 'asesoria.estado' | transloco }}</th>
            @if (reparto()) {
              <th class="num">{{ 'asesoria.paraUsted' | transloco }}</th>
              <th class="num">{{ 'asesoria.paraCliente' | transloco }}</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (o of ordenes(); track o.ordenId) {
            <tr [attr.data-orden]="o.ordenId">
              <td>{{ o.firmadaEn | fecha: 'short' }}</td>
              <td>
                <strong>{{ o.ticker }}</strong>
              </td>
              <td>{{ 'asesoria.lados.' + o.lado | transloco }}</td>
              <td class="num">{{ o.cantidad }}</td>
              <td class="num">USD {{ o.totalEstimado }}</td>
              <td>{{ 'asesoria.origenes.' + o.origen | transloco }}</td>
              <td>
                <span class="pastilla" [title]="o.motivo ?? ''">{{
                  o.estado
                    ? ('estadoOrden.' + o.estado + '.texto' | transloco)
                    : ('asesoria.enCamino' | transloco)
                }}</span>
              </td>
              @if (reparto()) {
                @let r = calcular(o);
                <td class="num positivo">
                  @if (r) {
                    {{ r.ejecutada ? '' : '≈ ' }}USD {{ r.comisionista | number: '1.2-2' }}
                  } @else {
                    —
                  }
                </td>
                <td class="num">
                  @if (r) {
                    {{ r.ejecutada ? '' : '≈ ' }}USD {{ r.cliente | number: '1.2-2' }}
                    <div class="texto-suave detalle">
                      {{
                        (o.lado === 'VENTA' ? 'asesoria.clienteRecibe' : 'asesoria.clienteInvierte')
                          | transloco
                      }}
                    </div>
                  } @else {
                    —
                  }
                </td>
              }
            </tr>
          } @empty {
            <tr>
              <td [attr.colspan]="reparto() ? 9 : 7" class="texto-suave">
                {{ 'asesoria.sinOrdenes' | transloco }}
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
    @if (reparto() && ordenes().length > 0) {
      <p class="texto-suave nota">{{ 'asesoria.repartoNota' | transloco }}</p>
    }
  `,
  styles: `
    .tabla-contenedor {
      overflow-x: auto;
    }
    .tabla {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.9rem;
    }
    .tabla th,
    .tabla td {
      padding: 8px 6px;
      border-bottom: 1px solid var(--borde);
      text-align: left;
      white-space: nowrap;
    }
    .tabla th {
      color: var(--texto-suave);
      font-size: 0.75rem;
    }
    .num {
      text-align: right !important;
      font-variant-numeric: tabular-nums;
    }
    .positivo {
      color: var(--positivo);
      font-weight: 600;
    }
    .detalle {
      font-size: 0.72rem;
    }
    .nota {
      margin: 8px 0 0;
      font-size: 0.78rem;
    }
  `,
})
export class TablaOrdenesAsesoria {
  readonly ordenes = input.required<OrdenFirmada[]>();
  /** Columnas del reparto de la comisión (solo en la vista del comisionista). */
  readonly reparto = input(false);

  protected calcular(o: OrdenFirmada): RepartoOrden | null {
    return repartoOrden(o);
  }
}

/** Trazabilidad de la asociación: quién hizo qué y cuándo. */
@Component({
  selector: 'aud-bitacora-asesoria',
  imports: [Fecha, TranslocoPipe],
  template: `
    <ol class="bitacora">
      @for (b of entradas(); track b.id) {
        <li>
          <time [attr.datetime]="b.ocurridoEn">{{ b.ocurridoEn | fecha: 'medium' }}</time>
          <strong>{{ 'asesoria.acciones.' + b.accion | transloco }}</strong>
          <span class="texto-suave">{{ resumen(b) }}</span>
        </li>
      } @empty {
        <li class="texto-suave">{{ 'asesoria.sinBitacora' | transloco }}</li>
      }
    </ol>
  `,
  styles: `
    .bitacora {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 8px;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 10px;
      padding: 8px 0;
      border-bottom: 1px solid var(--borde);
      font-size: 0.9rem;
    }
    time {
      color: var(--texto-suave);
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class BitacoraAsesoria {
  readonly entradas = input.required<EntradaBitacora[]>();

  protected resumen(b: EntradaBitacora): string {
    const d = b.detalle;
    const partes = [
      d['ticker'] &&
        `${String(d['lado'] ?? '')} ${String(d['cantidad'] ?? '')} ${String(d['ticker'])}`,
      d['totalEstimado'] && `USD ${String(d['totalEstimado'])}`,
      d['montoAutorizado'] && `USD ${String(d['montoAutorizado'])}`,
      d['anterior'] && `USD ${String(d['anterior'])} → ${String(d['nuevo'])}`,
      d['motivo'] && String(d['motivo']),
    ];
    return partes.filter(Boolean).join(' · ');
  }
}
