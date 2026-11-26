import { JsonPipe, KeyValuePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { InsigniaEstadoOrden } from '../../compartido/insignia-estado-orden';
import { AuditoriaApi, EtapaOrden, TrazaOrden } from '../../core/auditoria';
import { EstadoOrden } from '../../core/modelos';

type ErrorTraza = 'sinEventos' | 'sinPermiso' | 'noDisponible' | 'general';

const ESTADOS_CONOCIDOS: readonly string[] = [
  'PENDIENTE',
  'FIRMADA_COMISIONISTA',
  'ENVIADA',
  'EN_EJECUCION',
  'EJECUTADA',
  'CANCELADA',
  'RECHAZADA',
  'EXPIRADA',
  'EN_REVISION',
  'FALLIDA',
  'DETENIDA',
];

/** Tono de la etapa en la línea de tiempo. */
const TONO_ETAPA: Record<EtapaOrden, string> = {
  CREACION: 'info',
  VALIDACION: 'info',
  ENVIO: 'info',
  EJECUCION: 'positivo',
  REVISION: 'aviso',
  RECHAZO: 'negativo',
  CANCELACION: 'neutro',
  OTRO: 'neutro',
};

function tipoDeError(e: unknown): ErrorTraza {
  if (e instanceof HttpErrorResponse) {
    if (e.status === 404) return 'sinEventos';
    if (e.status === 403) return 'sinPermiso';
    if (e.status === 503) return 'noDisponible';
  }
  return 'general';
}

/**
 * UI-OFC-04 · Trazabilidad de una orden (S6-06, AUD-172, HU-49, CU-23): qué pasó con la
 * orden (creación, validación, envío, ejecución o su final), en qué condiciones de mercado
 * y con qué eventos del registro inmutable. Se llega desde la búsqueda de auditoría.
 */
@Component({
  selector: 'aud-traza-orden',
  imports: [Fecha, InsigniaEstadoOrden, JsonPipe, KeyValuePipe, Revelar, RouterLink, TranslocoPipe],
  template: `
    <a class="volver" routerLink="/cumplimiento/busqueda">← {{ 'traza.volver' | transloco }}</a>
    <div class="encabezado" audRevelar>
      <span class="etiqueta">UI-OFC-04</span>
      <h1>{{ 'traza.titulo' | transloco }}</h1>
      <p class="texto-suave hash">{{ ordenId() }}</p>
    </div>

    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ 'traza.error.' + e | transloco }}</div>
    } @else if (traza(); as t) {
      @if (!t.datosCompletos) {
        <p class="aviso aviso--info" role="note">{{ 'auditoria.enmascarado' | transloco }}</p>
      }
      <section class="tarjeta resumen" audRevelar>
        <dl>
          @for (campo of camposOrden; track campo) {
            @if (presente(t.orden[campo])) {
              <dt>{{ 'traza.orden.' + campo | transloco }}</dt>
              <dd [class.hash]="campo === 'usuarioId'">{{ t.orden[campo] }}</dd>
            }
          }
          @if (t.orden.cedula?.numeroDocumento) {
            <dt>{{ 'traza.orden.cedula' | transloco }}</dt>
            <dd>
              {{ t.orden.cedula?.numeroDocumento }}
              @if (t.orden.cedula?.tipoDocumento) {
                <span class="texto-suave"> ({{ t.orden.cedula?.tipoDocumento }})</span>
              }
            </dd>
          }
          <dt>{{ 'traza.estadoActual' | transloco }}</dt>
          <dd>
            @if (estadoConocido(t.estadoActual)) {
              <aud-insignia-estado-orden [estado]="$any(t.estadoActual)" />
            } @else {
              {{ t.estadoActual ?? '—' }}
            }
          </dd>
        </dl>
        <ol class="hitos" [attr.aria-label]="'traza.hitos' | transloco">
          @for (h of hitos; track h) {
            <li [class.cumplido]="t.hitos[h]">
              <span aria-hidden="true">{{ t.hitos[h] ? '✓' : '○' }}</span>
              {{ 'traza.etapa.' + h.toUpperCase() | transloco }}
              <span class="oculto">{{
                (t.hitos[h] ? 'traza.cumplido' : 'traza.pendiente') | transloco
              }}</span>
            </li>
          }
        </ol>
      </section>

      <h2>{{ 'traza.lineaTiempo' | transloco }}</h2>
      <ol class="linea">
        @for (e of t.etapas; track e.secuencia) {
          <li class="tarjeta paso" audRevelar>
            <div class="paso-cabecera">
              <span class="pastilla" [class]="'pastilla pastilla--' + tono(e.etapa)">
                {{ 'traza.etapa.' + e.etapa | transloco }}
              </span>
              <strong>{{ e.tipo }}</strong>
              <time [attr.datetime]="e.ocurridoEn">{{ e.ocurridoEn | fecha: 'medium' }}</time>
              <span class="texto-suave">#{{ e.secuencia }} · {{ e.productor ?? '—' }}</span>
            </div>
            @if (e.estado) {
              <p class="estado">
                {{ 'traza.estado' | transloco }}:
                @if (e.detalle['estadoAnterior']) {
                  {{ e.detalle['estadoAnterior'] }} →
                }
                <strong>{{ e.estado }}</strong>
              </p>
            }
            <div class="datos">
              @for (d of e.detalle | keyvalue; track d.key) {
                @if (d.key !== 'estadoAnterior' && d.key !== 'estadoNuevo') {
                  <span
                    ><span class="texto-suave">{{ d.key }}:</span> {{ d.value }}</span
                  >
                }
              }
            </div>
            @if (tieneDatos(e.mercado)) {
              <div class="datos mercado">
                <span class="texto-suave">{{ 'traza.mercado' | transloco }}</span>
                @for (m of e.mercado | keyvalue; track m.key) {
                  <span
                    >{{ 'traza.campoMercado.' + m.key | transloco }}:
                    <strong>{{ valor(m.value) }}</strong></span
                  >
                }
              </div>
            }
          </li>
        }
      </ol>

      <h2>{{ 'traza.condiciones' | transloco }}</h2>
      @if (t.condicionesMercado.length === 0) {
        <p class="texto-suave">{{ 'traza.sinCondiciones' | transloco }}</p>
      } @else {
        <ul class="condiciones tarjeta">
          @for (c of t.condicionesMercado; track c.secuencia) {
            <li>
              <time [attr.datetime]="c.ocurridoEn">{{ c.ocurridoEn | fecha: 'medium' }}</time>
              <strong>{{ c.tipo }}</strong>
              <span class="texto-suave">{{ c.detalle | json }}</span>
            </li>
          }
        </ul>
      }

      <details class="tarjeta eventos">
        <summary>{{ 'traza.eventos' | transloco: { n: t.eventos.length } }}</summary>
        <pre>{{ t.eventos | json }}</pre>
      </details>
    } @else {
      <p class="texto-suave" role="status">{{ 'traza.cargando' | transloco }}</p>
    }
  `,
  styles: `
    .volver {
      display: inline-block;
      margin-bottom: 8px;
    }
    .encabezado h1 {
      margin: 4px 0;
    }
    .hash {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.8rem;
      overflow-wrap: anywhere;
    }
    .resumen {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 16px;
      margin: 16px 0;
    }
    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 4px 12px;
      margin: 0;
    }
    dt {
      color: var(--texto-suave);
    }
    dd {
      margin: 0;
    }
    .hitos {
      list-style: none;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0;
      padding: 0;
      align-self: center;
    }
    .hitos li {
      padding: 4px 10px;
      border-radius: 999px;
      border: 1px solid var(--borde);
      color: var(--texto-suave);
    }
    .hitos li.cumplido {
      color: var(--positivo);
      border-color: var(--positivo);
      background: var(--positivo-fondo);
    }
    .linea {
      list-style: none;
      padding: 0;
      display: grid;
      gap: 10px;
    }
    .paso-cabecera {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 12px;
      align-items: baseline;
    }
    .estado {
      margin: 6px 0 0;
    }
    .datos {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 14px;
      margin-top: 6px;
      font-size: 0.85rem;
      overflow-wrap: anywhere;
    }
    .mercado {
      padding-top: 6px;
      border-top: 1px dashed var(--borde);
    }
    .condiciones {
      list-style: none;
      display: grid;
      gap: 6px;
      padding: 12px 16px;
    }
    .condiciones li {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 12px;
      font-size: 0.85rem;
    }
    .eventos {
      margin-top: 16px;
    }
    .eventos pre {
      max-height: 320px;
      overflow: auto;
      font-size: 0.8rem;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .oculto {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  `,
})
export class TrazaOrdenPagina implements OnInit {
  private readonly api = inject(AuditoriaApi);

  /** Parámetro de ruta :ordenId. */
  readonly ordenId = input.required<string>();

  protected readonly traza = signal<TrazaOrden | null>(null);
  protected readonly error = signal<ErrorTraza | null>(null);

  protected readonly camposOrden = [
    'ticker',
    'lado',
    'tipoOrden',
    'cantidad',
    'moneda',
    'mercadoCodigo',
    'vigencia',
    'usuarioId',
  ];
  protected readonly hitos = ['creacion', 'validacion', 'envio', 'ejecucion'] as const;

  ngOnInit(): void {
    this.api.traza(this.ordenId()).subscribe({
      next: (t) => this.traza.set(t),
      error: (e: unknown) => this.error.set(tipoDeError(e)),
    });
  }

  protected tono(etapa: EtapaOrden): string {
    return TONO_ETAPA[etapa] ?? 'neutro';
  }

  protected estadoConocido(estado: string | null): estado is EstadoOrden {
    return !!estado && ESTADOS_CONOCIDOS.includes(estado);
  }

  protected presente(v: unknown): boolean {
    return v !== null && v !== undefined;
  }

  protected tieneDatos(datos: Record<string, unknown>): boolean {
    return Object.keys(datos).length > 0;
  }

  protected valor(v: unknown): string {
    if (v === true) return '✓';
    if (v === false) return '✗';
    return String(v);
  }
}
