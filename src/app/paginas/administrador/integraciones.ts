import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { EstadoIntegraciones, EstadoProveedor } from '../../core/estado-integraciones';

/** Tono de la pastilla según el estado. */
export function tonoEstado(estado: EstadoProveedor): 'positivo' | 'aviso' | 'negativo' | 'neutro' {
  switch (estado) {
    case 'OPERATIVO':
      return 'positivo';
    case 'DEGRADADO':
    case 'SIMULADO':
      return 'aviso';
    case 'CAIDO':
    case 'SIN_RESPUESTA':
      return 'negativo';
    default:
      return 'neutro';
  }
}

/** Fecha ISO → texto; lo demás se deja igual. */
function esFecha(valor: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T/.test(valor);
}

/**
 * UI-ADM-08 · Integraciones: estado de cada API externa que consume la plataforma, sin
 * mostrar credenciales (viven en Infisical). Alpaca Broker (ms05) y Market Data (ms03),
 * WebSocket (ms13), Stripe (ms11), Resend, Twilio y Telegram (ms08) y la copia de los
 * respaldos en Azure Blob (inf05, leída por ms14).
 */
@Component({
  selector: 'aud-integraciones',
  imports: [DatePipe, FocoLuz, Revelar, TranslocoPipe],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'integraciones.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'integraciones.subtitulo' | transloco }}</p>
      </div>
      <div class="resumen">
        <span class="pastilla pastilla--positivo">
          {{ 'integraciones.operativas' | transloco: { n: operativas(), total: total() } }}
        </span>
        @if (conProblemas() > 0) {
          <span class="pastilla pastilla--negativo">
            {{ 'integraciones.conProblemas' | transloco: { n: conProblemas() } }}
          </span>
        }
        <button class="boton" type="button" (click)="estado.consultar()">
          {{ 'integraciones.actualizar' | transloco }}
        </button>
      </div>
    </div>

    <div class="cuadricula">
      @for (i of estado.integraciones(); track i.clave; let n = $index) {
        <article
          class="tarjeta integracion"
          [attr.data-integracion]="i.clave"
          audRevelar
          audFocoLuz
          [style.--retraso]="n * 50 + 'ms'"
        >
          <header>
            <div>
              <h2>{{ i.nombre }}</h2>
              <p class="texto-suave">
                {{ 'integraciones.proposito.' + i.clave | transloco }}
                <span class="servicio">· {{ i.servicio }}</span>
              </p>
            </div>
            <span class="pastilla" [class]="'pastilla pastilla--' + tono(i.estado)">
              {{ 'integraciones.estados.' + i.estado | transloco }}
            </span>
          </header>
          @if (i.detalle) {
            <p class="detalle">{{ i.detalle }}</p>
          }
          @if (i.datos.length > 0 || i.latenciaMs !== null) {
            <dl>
              @if (i.latenciaMs !== null) {
                <div>
                  <dt>{{ 'integraciones.datos.latencia' | transloco }}</dt>
                  <dd>{{ i.latenciaMs }} ms</dd>
                </div>
              }
              @for (d of i.datos; track d.etiqueta) {
                <div>
                  <dt>{{ d.etiqueta | transloco }}</dt>
                  <dd>
                    @if (esFecha(d.valor)) {
                      {{ d.valor | date: 'medium' }}
                    } @else {
                      {{ d.valor }}
                    }
                  </dd>
                </div>
              }
            </dl>
          }
        </article>
      }
    </div>
    <p class="nota texto-suave" audRevelar>{{ 'integraciones.nota' | transloco }}</p>
  `,
  styles: `
    .encabezado {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 16px;
    }
    .encabezado h1 {
      margin: 0;
    }
    .encabezado p {
      margin: 4px 0 0;
    }
    .resumen {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .cuadricula {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 16px;
    }
    .integracion {
      display: grid;
      align-content: start;
      gap: 10px;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 10px;
    }
    h2 {
      margin: 0;
      font-size: 1.05rem;
    }
    header p {
      margin: 4px 0 0;
      font-size: 0.85rem;
    }
    .servicio {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.75rem;
    }
    .pastilla--neutro {
      color: var(--texto-suave);
    }
    .detalle {
      margin: 0;
      font-size: 0.875rem;
      overflow-wrap: anywhere;
    }
    dl {
      display: grid;
      gap: 6px;
      margin: 0;
      padding-top: 10px;
      border-top: 1px dashed var(--borde);
      font-size: 0.875rem;
    }
    dl div {
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }
    dt {
      color: var(--texto-suave);
    }
    dd {
      margin: 0;
      text-align: right;
      overflow-wrap: anywhere;
    }
    .nota {
      margin-top: 16px;
      font-size: 0.85rem;
    }
  `,
})
export class Integraciones {
  protected readonly estado = inject(EstadoIntegraciones);
  protected readonly total = computed(() => this.estado.integraciones().length);
  protected readonly operativas = computed(
    () => this.estado.integraciones().filter((i) => i.estado === 'OPERATIVO').length,
  );
  protected readonly conProblemas = computed(
    () =>
      this.estado
        .integraciones()
        .filter((i) => i.estado === 'CAIDO' || i.estado === 'SIN_RESPUESTA').length,
  );
  protected readonly tono = tonoEstado;
  protected readonly esFecha = esFecha;

  constructor() {
    this.estado.consultar();
    inject(DestroyRef).onDestroy(() => this.estado.detener());
  }
}
