import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { SelectorFecha } from '../../compartido/formulario';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import {
  AlarmaTecnica,
  EstadoTuberia,
  ResumenServicio,
  Severidad,
  TuberiaApi,
} from '../../core/tuberia';

type ErrorPanel = 'sinPermiso' | 'general';

const TONO: Record<Severidad, string> = { CRITICA: 'negativo', ALTA: 'negativo', MEDIA: 'aviso' };

/** Ayer en la zona del navegador, AAAA-MM-DD (el día que suele reprocesarse). */
export function ayer(hoy: Date = new Date()): string {
  const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 1);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/**
 * UI-ADM-07 · Tubería de logs y alarmas técnicas (S6-22, AUD-211): la última ejecución
 * de ms14 (líneas por servicio, niveles, líneas ilegibles), el historial, las alarmas
 * técnicas recientes y el botón para procesar o reprocesar un día. Solo administrador.
 */
@Component({
  selector: 'aud-alarmas-tecnicas',
  imports: [Fecha, FormsModule, Revelar, SelectorFecha, TranslocoPipe],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <span class="etiqueta">UI-ADM-07</span>
        <h1>{{ 'tuberia.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'tuberia.subtitulo' | transloco }}</p>
      </div>
      <form class="reproceso" (ngSubmit)="ejecutar()">
        <div class="campo-fecha">
          <span id="tub-dia">{{ 'tuberia.dia' | transloco }}</span>
          <aud-fecha [(valor)]="fecha" [borrable]="false" descritoPor="tub-dia" />
        </div>
        <button class="boton boton--primario" type="submit" [disabled]="ejecutando() || !fecha">
          {{ (ejecutando() ? 'tuberia.procesando' : 'tuberia.reprocesar') | transloco }}
        </button>
      </form>
    </div>

    @if (mensaje(); as m) {
      <p class="aviso" [class.aviso--exito]="!m.error" [class.aviso--error]="m.error" role="status">
        {{ m.clave | transloco: m.params }}
      </p>
    }

    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ 'tuberia.error.' + e | transloco }}</div>
    } @else if (!cargado()) {
      <p class="texto-suave" role="status">{{ 'tuberia.cargando' | transloco }}</p>
    } @else if (estado(); as s) {
      <section class="cifras" audRevelar>
        <div class="tarjeta cifra">
          <span class="texto-suave">{{ 'tuberia.ultima' | transloco }}</span>
          <strong>{{ s.fecha }}</strong>
          <span
            class="pastilla"
            [class.pastilla--positivo]="s.estado === 'completada'"
            [class.pastilla--negativo]="s.estado === 'fallida'"
          >
            {{ 'tuberia.estado.' + s.estado | transloco }}
          </span>
          <small class="texto-suave">{{ s.finalizada_en | fecha: 'medium' }}</small>
          @if (s.origen) {
            <small class="texto-suave">{{ 'tuberia.origen.' + s.origen | transloco }}</small>
          }
        </div>
        <div class="tarjeta cifra">
          <span class="texto-suave">{{ 'tuberia.lineas' | transloco }}</span>
          <strong>{{ s.lineas_procesadas }}</strong>
        </div>
        <div class="tarjeta cifra">
          <span class="texto-suave">{{ 'tuberia.normalizadas' | transloco }}</span>
          <strong>{{ s.documentos_indexados }}</strong>
        </div>
        <div class="tarjeta cifra" [title]="'tuberia.ayudaContinuaciones' | transloco">
          <span class="texto-suave">{{ 'tuberia.continuaciones' | transloco }}</span>
          <strong>{{ s.continuaciones ?? 0 }}</strong>
        </div>
        <div class="tarjeta cifra">
          <span class="texto-suave">{{ 'tuberia.ilegibles' | transloco }}</span>
          <strong>{{ s.errores }}</strong>
        </div>
        <div class="tarjeta cifra">
          <span class="texto-suave">{{ 'tuberia.erroresServicios' | transloco }}</span>
          <strong>{{ (s.niveles['ERROR'] ?? 0) + (s.niveles['FATAL'] ?? 0) }}</strong>
        </div>
        @if (s.indexacion; as ix) {
          <div class="tarjeta cifra" data-cifra="indexacion">
            <span class="texto-suave">{{ 'tuberia.indexados' | transloco }}</span>
            @if (ix.activa) {
              <strong>{{ ix.nuevos }}</strong>
              <small class="texto-suave">{{
                'tuberia.repetidos' | transloco: { n: ix.repetidos, indices: ix.indices.join(', ') }
              }}</small>
            } @else {
              <strong>—</strong>
              <small class="texto-suave">{{ 'tuberia.sinDb06' | transloco }}</small>
            }
          </div>
        }
        @if (s.publicacion; as pub) {
          <div class="tarjeta cifra" data-cifra="publicacion">
            <span class="texto-suave">{{ 'tuberia.enviadas' | transloco }}</span>
            @if (pub.activa) {
              <strong>{{ s.salida?.publicadas ?? pub.publicadas }}</strong>
              <small
                [class.texto-suave]="!(s.salida?.pendientes ?? pub.pendientes)"
                [class.pendiente]="!!(s.salida?.pendientes ?? pub.pendientes)"
              >
                {{
                  'tuberia.pendientes' | transloco: { n: s.salida?.pendientes ?? pub.pendientes }
                }}
              </small>
            } @else {
              <strong>—</strong>
              <small class="texto-suave">{{ 'tuberia.sinInf02' | transloco }}</small>
            }
          </div>
        }
      </section>
      @if (s.mensaje_error) {
        <p class="aviso aviso--error" role="alert">{{ s.mensaje_error }}</p>
      }
      @if (s.indexacion?.error; as e) {
        <p class="aviso aviso--error" role="alert">
          {{ 'tuberia.errorIndexacion' | transloco: { e } }}
        </p>
      }
      @if (s.publicacion?.error; as e) {
        <p class="aviso aviso--error" role="alert">
          {{ 'tuberia.errorPublicacion' | transloco: { e } }}
        </p>
      }
      @if (s.programacion; as p) {
        <p class="texto-suave nota" data-nota="programacion">
          @if (p.cada_segundos > 0) {
            {{ 'tuberia.programada' | transloco: { min: p.cada_segundos / 60 } }}
            @if (p.ultima_programada) {
              {{
                'tuberia.ultimaProgramada'
                  | transloco: { fecha: (p.ultima_programada | fecha: 'short') }
              }}
            }
          } @else {
            {{ 'tuberia.sinProgramacion' | transloco }}
          }
        </p>
      }

      <h2>{{ 'tuberia.alarmas' | transloco }}</h2>
      @if (s.alarmas_recientes.length === 0) {
        <p class="texto-suave">{{ 'tuberia.sinAlarmas' | transloco }}</p>
      } @else {
        <ul class="alarmas">
          @for (a of s.alarmas_recientes; track $index) {
            <li class="tarjeta alarma">
              <span class="pastilla" [class]="'pastilla pastilla--' + tono(a.severidad)">
                {{ 'tuberia.severidad.' + a.severidad | transloco }}
              </span>
              <strong>{{ 'tuberia.tipo.' + a.tipo | transloco }}</strong>
              <span>{{ a.mensaje }}</span>
              <small class="texto-suave">{{ a.detectada_en | fecha: 'short' }}</small>
              @if (envio(a); as estadoEnvio) {
                <span
                  class="pastilla envio"
                  [class.pastilla--positivo]="estadoEnvio === 'enviada'"
                  [class.pastilla--aviso]="estadoEnvio === 'pendiente'"
                  [attr.data-envio]="estadoEnvio"
                >
                  {{ 'tuberia.envio.' + estadoEnvio | transloco }}
                </span>
              }
            </li>
          }
        </ul>
        <p class="texto-suave nota">
          {{
            'tuberia.umbrales'
              | transloco
                : {
                    errores: s.umbrales.errores,
                    descartadas: s.umbrales.descartadas,
                    minimo: s.umbrales.minimo_lineas,
                  }
          }}
          @if (s.umbrales.rafaga) {
            {{
              'tuberia.umbralRafaga'
                | transloco: { n: s.umbrales.rafaga, s: s.umbrales.ventana_rafaga }
            }}
          }
        </p>
      }

      <h2>{{ 'tuberia.servicios' | transloco: { fecha: s.fecha } }}</h2>
      <p class="texto-suave nota">{{ 'tuberia.ayudaContinuaciones' | transloco }}</p>
      <div class="tabla-contenedor tarjeta">
        <table class="tabla">
          <thead>
            <tr>
              <th>{{ 'tuberia.col.servicio' | transloco }}</th>
              <th>{{ 'tuberia.col.lineas' | transloco }}</th>
              <th>{{ 'tuberia.col.ok' | transloco }}</th>
              <th [title]="'tuberia.ayudaContinuaciones' | transloco">
                {{ 'tuberia.col.continuaciones' | transloco }}
              </th>
              <th>{{ 'tuberia.col.ilegibles' | transloco }}</th>
              <th>WARN</th>
              <th>ERROR</th>
              <th>FATAL</th>
            </tr>
          </thead>
          <tbody>
            @for (fila of servicios(); track fila.nombre) {
              <tr [class.alerta]="fila.datos.descartadas > fila.datos.ok">
                <td>{{ fila.nombre }}</td>
                <td class="numero">{{ fila.datos.lineas }}</td>
                <td class="numero">{{ fila.datos.ok }}</td>
                <td class="numero">{{ fila.datos.continuaciones ?? 0 }}</td>
                <td class="numero">{{ fila.datos.descartadas }}</td>
                <td class="numero">{{ fila.datos.niveles['WARN'] ?? 0 }}</td>
                <td class="numero">{{ fila.datos.niveles['ERROR'] ?? 0 }}</td>
                <td class="numero">{{ fila.datos.niveles['FATAL'] ?? 0 }}</td>
              </tr>
            } @empty {
              <tr>
                <td colspan="8" class="texto-suave">{{ 'tuberia.sinArchivos' | transloco }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <h2>{{ 'tuberia.historial' | transloco }}</h2>
      <div class="tabla-contenedor tarjeta">
        <table class="tabla">
          <thead>
            <tr>
              <th>{{ 'tuberia.col.dia' | transloco }}</th>
              <th>{{ 'tuberia.col.ejecutada' | transloco }}</th>
              <th>{{ 'tuberia.col.origen' | transloco }}</th>
              <th>{{ 'tuberia.col.estado' | transloco }}</th>
              <th>{{ 'tuberia.col.lineas' | transloco }}</th>
              <th>{{ 'tuberia.col.continuaciones' | transloco }}</th>
              <th>{{ 'tuberia.col.ilegibles' | transloco }}</th>
              <th>{{ 'tuberia.col.indexados' | transloco }}</th>
              <th>{{ 'tuberia.col.alarmas' | transloco }}</th>
            </tr>
          </thead>
          <tbody>
            @for (h of s.historial; track h.ejecucion_id) {
              <tr>
                <td>{{ h.fecha }}</td>
                <td>{{ h.finalizada_en | fecha: 'short' }}</td>
                <td>{{ 'tuberia.origen.' + (h.origen ?? 'manual') | transloco }}</td>
                <td>{{ 'tuberia.estado.' + h.estado | transloco }}</td>
                <td class="numero">{{ h.lineas_procesadas }}</td>
                <td class="numero">{{ h.continuaciones ?? 0 }}</td>
                <td class="numero">{{ h.errores }}</td>
                <td class="numero">{{ h.indexados ?? '—' }}</td>
                <td class="numero">{{ h.alarmas }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    } @else {
      <section class="tarjeta" audRevelar>
        <p>{{ 'tuberia.sinEjecucion' | transloco }}</p>
      </section>
    }
  `,
  styles: `
    .encabezado {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .encabezado h1 {
      margin: 4px 0;
    }
    .encabezado p {
      margin: 0;
      max-width: 640px;
    }
    .reproceso {
      display: flex;
      gap: 8px;
      align-items: flex-end;
      flex-wrap: wrap;
    }
    .reproceso label,
    .reproceso .campo-fecha {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 200px;
      font-size: 0.85rem;
    }
    .cifras {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .cifra {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .cifra strong {
      font-size: 1.5rem;
      font-variant-numeric: tabular-nums;
    }
    .alarmas {
      list-style: none;
      padding: 0;
      display: grid;
      gap: 8px;
    }
    .alarma {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 12px;
      align-items: baseline;
    }
    .nota {
      font-size: 0.85rem;
    }
    .tabla-contenedor {
      overflow-x: auto;
      margin-bottom: 16px;
    }
    .numero {
      font-variant-numeric: tabular-nums;
      text-align: right;
    }
    tr.alerta td {
      background: var(--aviso-fondo);
    }
    .pendiente {
      color: var(--aviso);
      font-weight: 600;
    }
    .envio {
      margin-left: auto;
    }
  `,
})
export class AlarmasTecnicas {
  private readonly api = inject(TuberiaApi);

  protected readonly estado = signal<EstadoTuberia | null>(null);
  protected readonly cargado = signal(false);
  protected readonly error = signal<ErrorPanel | null>(null);
  protected readonly ejecutando = signal(false);
  protected readonly mensaje = signal<{
    clave: string;
    params: Record<string, unknown>;
    error: boolean;
  } | null>(null);
  protected fecha = ayer();

  protected readonly servicios = computed(() =>
    Object.entries(this.estado()?.servicios ?? {})
      .map(([nombre, datos]: [string, ResumenServicio]) => ({ nombre, datos }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre)),
  );

  constructor() {
    this.cargar();
  }

  private cargar(): void {
    this.api.estado().subscribe({
      next: (s) => {
        this.estado.set(s);
        this.cargado.set(true);
      },
      error: (e: unknown) => {
        if (e instanceof HttpErrorResponse && e.status === 404) {
          this.estado.set(null);
          this.cargado.set(true);
        } else {
          this.error.set(
            e instanceof HttpErrorResponse && e.status === 403 ? 'sinPermiso' : 'general',
          );
        }
      },
    });
  }

  /**
   * Envío de la alarma a ms08 como AlarmaTecnica: enviada, pendiente (en la salida de
   * ms14) o solo panel. Las alarmas de un ms14 anterior a S6-10b no traen el dato.
   */
  protected envio(a: AlarmaTecnica): 'enviada' | 'pendiente' | 'soloPanel' | null {
    if (a.publicable === undefined) {
      return null;
    }
    if (!a.publicable) {
      return 'soloPanel';
    }
    return a.publicada ? 'enviada' : 'pendiente';
  }

  protected ejecutar(): void {
    this.ejecutando.set(true);
    this.mensaje.set(null);
    this.api.ejecutar(this.fecha).subscribe({
      next: (r) => {
        this.ejecutando.set(false);
        this.mensaje.set({
          clave: r.indexados === undefined ? 'tuberia.ejecutada' : 'tuberia.ejecutadaIndexada',
          params: {
            fecha: r.fecha,
            alarmas: r.alarmas,
            indexados: r.indexados ?? 0,
            publicadas: r.publicadas ?? 0,
          },
          error: false,
        });
        this.cargar();
      },
      error: () => {
        this.ejecutando.set(false);
        this.mensaje.set({
          clave: 'tuberia.error.ejecutar',
          params: { fecha: this.fecha },
          error: true,
        });
        this.cargar();
      },
    });
  }

  protected tono(severidad: Severidad): string {
    return TONO[severidad];
  }
}
