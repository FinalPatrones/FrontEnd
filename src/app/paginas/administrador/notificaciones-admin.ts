import { DatePipe } from '@angular/common';
import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { FORMULARIO, OpcionSelector } from '../../compartido/formulario';
import {
  AvisoFallido,
  NotificacionesAdminApi,
  PaginaFallidos,
  Plantilla,
} from '../../core/notificaciones-admin';

type Vista = 'texto' | 'correo';

/**
 * UI-ADM-06 · Notificaciones (ms08): catálogo de plantillas de los avisos con una vista
 * previa del mensaje y del correo, y los envíos que fallaron con su reintento. Las
 * plantillas viven en el código de ms08: aquí se consultan, no se editan.
 *
 * UI-OFC-06 usa la misma pantalla en solo lectura (`data: { soloLectura: true }` en la
 * ruta del oficial de cumplimiento): consulta plantillas y fallidos, pero no reintenta.
 */
@Component({
  selector: 'aud-notificaciones-admin',
  imports: [DatePipe, FocoLuz, Revelar, TranslocoPipe, ...FORMULARIO],
  template: `
    <div class="encabezado" audRevelar>
      @if (soloLectura()) {
        <h1>{{ 'notificacionesOficial.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'notificacionesOficial.subtitulo' | transloco }}</p>
      } @else {
        <h1>{{ 'notificacionesAdmin.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'notificacionesAdmin.subtitulo' | transloco }}</p>
      }
    </div>

    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ e | transloco }}</div>
    }

    <section class="tarjeta plantillas" audRevelar audFocoLuz>
      <div class="cabecera">
        <h2>{{ 'notificacionesAdmin.plantillas' | transloco }}</h2>
        <aud-campo para="plantilla" class="elegir">
          <aud-selector
            id="plantilla"
            [opciones]="opcionesPlantilla()"
            [(valor)]="codigo"
            [etiquetaAccesible]="'notificacionesAdmin.elegir' | transloco"
          />
        </aud-campo>
      </div>
      @if (seleccionada(); as p) {
        <div class="detalle">
          <dl>
            <dt>{{ 'notificacionesAdmin.descripcion' | transloco }}</dt>
            <dd>{{ p.descripcion }}</dd>
            <dt>{{ 'notificacionesAdmin.eventos' | transloco }}</dt>
            <dd class="eventos">
              @for (e of p.eventos; track e) {
                <code>{{ e }}</code>
              }
            </dd>
            <dt>{{ 'notificacionesAdmin.destinatarios' | transloco }}</dt>
            <dd>{{ 'notificacionesAdmin.a.' + p.destinatarios | transloco }}</dd>
            <dt>{{ 'notificacionesAdmin.asunto' | transloco }}</dt>
            <dd>{{ p.ejemplo.asunto }}</dd>
          </dl>
          <div class="vista">
            <div class="pestanas" role="tablist">
              @for (v of vistas; track v) {
                <button
                  type="button"
                  role="tab"
                  class="boton boton--texto"
                  [class.activa]="vista() === v"
                  [attr.aria-selected]="vista() === v"
                  (click)="vista.set(v)"
                >
                  {{ 'notificacionesAdmin.vistas.' + v | transloco }}
                </button>
              }
            </div>
            @if (vista() === 'texto') {
              <div class="mensaje" role="tabpanel">
                <strong>{{ p.ejemplo.titulo }}</strong>
                <p>{{ p.ejemplo.texto }}</p>
              </div>
            } @else {
              <iframe
                #correo
                role="tabpanel"
                class="correo"
                sandbox=""
                [title]="'notificacionesAdmin.vistaCorreo' | transloco"
              ></iframe>
            }
          </div>
        </div>
        <p class="texto-suave nota">{{ 'notificacionesAdmin.nota' | transloco }}</p>
      } @else if (cargandoPlantillas()) {
        <p class="texto-suave">{{ 'notificacionesAdmin.cargando' | transloco }}</p>
      }
    </section>

    <section class="tarjeta" audRevelar audFocoLuz>
      <div class="cabecera">
        <h2>{{ 'notificacionesAdmin.fallidos' | transloco }}</h2>
        <button class="boton" type="button" (click)="cargarFallidos(1)">
          {{ 'notificacionesAdmin.actualizar' | transloco }}
        </button>
      </div>
      @if (aviso(); as a) {
        <div class="aviso aviso--exito" role="status">{{ a }}</div>
      }
      @if (fallidos(); as f) {
        @if (f.items.length === 0) {
          <p class="texto-suave">{{ 'notificacionesAdmin.sinFallidos' | transloco }}</p>
        } @else {
          <div class="tabla-contenedor">
            <table class="tabla">
              <thead>
                <tr>
                  <th>{{ 'notificacionesAdmin.columnas.fecha' | transloco }}</th>
                  <th>{{ 'notificacionesAdmin.columnas.aviso' | transloco }}</th>
                  <th>{{ 'notificacionesAdmin.columnas.destinatario' | transloco }}</th>
                  <th>{{ 'notificacionesAdmin.columnas.canales' | transloco }}</th>
                  @if (!soloLectura()) {
                    <th></th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (n of f.items; track n.id) {
                  <tr [attr.data-aviso]="n.id">
                    <td>{{ n.creadaEn | date: 'short' }}</td>
                    <td>
                      <strong>{{ n.titulo }}</strong>
                      <div class="texto-suave codigo">{{ n.codigo }}</div>
                    </td>
                    <td class="hash">{{ n.destinatario }}</td>
                    <td>
                      @for (e of n.entregas; track e.canal) {
                        <span
                          class="pastilla"
                          [class.pastilla--negativo]="e.estado === 'fallido'"
                          [class.pastilla--positivo]="e.estado === 'enviado'"
                          [title]="e.detalle ?? ''"
                        >
                          {{ e.canal }} ·
                          {{ 'notificacionesAdmin.entrega.' + e.estado | transloco }}
                        </span>
                      }
                    </td>
                    @if (!soloLectura()) {
                      <td>
                        <button
                          class="boton"
                          type="button"
                          [disabled]="reintentando() === n.id"
                          (click)="reintentar(n)"
                        >
                          {{
                            (reintentando() === n.id
                              ? 'notificacionesAdmin.reintentando'
                              : 'notificacionesAdmin.reintentar'
                            ) | transloco
                          }}
                        </button>
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <div class="paginacion">
            <span class="texto-suave">
              {{ 'notificacionesAdmin.total' | transloco: { n: f.total } }}
            </span>
            <div>
              <button
                class="boton boton--texto"
                type="button"
                [disabled]="f.pagina <= 1"
                (click)="cargarFallidos(f.pagina - 1)"
              >
                {{ 'usuarios.anterior' | transloco }}
              </button>
              <button
                class="boton boton--texto"
                type="button"
                [disabled]="f.pagina * f.tamano >= f.total"
                (click)="cargarFallidos(f.pagina + 1)"
              >
                {{ 'usuarios.siguiente' | transloco }}
              </button>
            </div>
          </div>
        }
      } @else {
        <p class="texto-suave">{{ 'notificacionesAdmin.cargando' | transloco }}</p>
      }
    </section>
  `,
  styles: `
    .encabezado {
      margin-bottom: 16px;
    }
    .encabezado h1 {
      margin: 0;
    }
    .encabezado p {
      margin: 4px 0 0;
    }
    section {
      margin-bottom: 16px;
    }
    .cabecera {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
    }
    h2 {
      margin: 0;
      font-size: 1.1rem;
    }
    .elegir {
      min-width: min(320px, 100%);
    }
    .detalle {
      display: grid;
      grid-template-columns: minmax(220px, 1fr) minmax(0, 2fr);
      gap: 16px;
    }
    @media (max-width: 860px) {
      .detalle {
        grid-template-columns: 1fr;
      }
    }
    dl {
      display: grid;
      gap: 4px 0;
      margin: 0;
      align-content: start;
    }
    dt {
      margin-top: 8px;
      color: var(--texto-suave);
      font-size: 0.8rem;
      font-weight: 600;
    }
    dd {
      margin: 0;
    }
    .eventos {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    code {
      padding: 2px 6px;
      border-radius: 6px;
      background: var(--superficie-suave);
      font-size: 0.8rem;
    }
    .pestanas {
      display: flex;
      gap: 4px;
      margin-bottom: 8px;
    }
    .pestanas .activa {
      background: var(--superficie-suave);
      color: var(--primario);
    }
    .mensaje {
      padding: 14px;
      border: 1px solid var(--borde);
      border-radius: 12px;
      background: var(--superficie-suave);
    }
    .mensaje p {
      margin: 6px 0 0;
    }
    .correo {
      width: 100%;
      height: 460px;
      border: 1px solid var(--borde);
      border-radius: 12px;
      background: #f4f7f5;
    }
    .nota {
      margin: 12px 0 0;
      font-size: 0.85rem;
    }
    .tabla-contenedor {
      overflow-x: auto;
    }
    .tabla {
      width: 100%;
      border-collapse: collapse;
    }
    .tabla th,
    .tabla td {
      padding: 10px 8px;
      border-bottom: 1px solid var(--borde);
      text-align: left;
      vertical-align: top;
    }
    .tabla th {
      color: var(--texto-suave);
      font-size: 0.8rem;
    }
    .tabla td .pastilla {
      margin: 0 4px 4px 0;
    }
    .codigo,
    .hash {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.75rem;
      overflow-wrap: anywhere;
    }
    .paginacion {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 10px;
    }
  `,
})
export class NotificacionesAdmin {
  /** Oficial de cumplimiento (UI-OFC-06): sin reintentos. Llega por `data` de la ruta. */
  readonly soloLectura = input(false);

  private readonly api = inject(NotificacionesAdminApi);

  protected readonly vistas: readonly Vista[] = ['texto', 'correo'];
  protected readonly plantillas = signal<Plantilla[]>([]);
  protected readonly cargandoPlantillas = signal(true);
  protected readonly codigo = signal<string | null>(null);
  protected readonly vista = signal<Vista>('texto');
  protected readonly fallidos = signal<PaginaFallidos | null>(null);
  protected readonly reintentando = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);

  protected readonly opcionesPlantilla = computed<OpcionSelector<string>[]>(() =>
    this.plantillas().map((p) => ({ valor: p.codigo, etiqueta: p.nombre, descripcion: p.codigo })),
  );
  protected readonly seleccionada = computed(
    () => this.plantillas().find((p) => p.codigo === this.codigo()) ?? null,
  );
  private readonly marcoCorreo = viewChild<ElementRef<HTMLIFrameElement>>('correo');

  constructor() {
    /*
     * El correo lo arma ms08 (escapa los datos del evento) y se pinta en un iframe con
     * `sandbox` vacío: sin scripts, formularios ni navegación, en un origen aparte. Se
     * asigna `srcdoc` al elemento porque el sanitizador de Angular quitaría los estilos
     * en línea del correo.
     */
    effect(() => {
      const marco = this.marcoCorreo()?.nativeElement;
      const p = this.seleccionada();
      if (marco && p) {
        marco.srcdoc = p.ejemplo.html;
      }
    });
    this.cargarInicial();
  }

  private cargarInicial(): void {
    this.api.plantillas().subscribe({
      next: (lista) => {
        this.plantillas.set(lista);
        this.codigo.set(lista[0]?.codigo ?? null);
        this.cargandoPlantillas.set(false);
      },
      error: () => {
        this.cargandoPlantillas.set(false);
        this.error.set('notificacionesAdmin.noDisponible');
      },
    });
    this.cargarFallidos(1);
  }

  protected cargarFallidos(pagina: number): void {
    this.api.fallidos(pagina).subscribe({
      next: (p) => this.fallidos.set(p),
      error: () => this.error.set('notificacionesAdmin.noDisponible'),
    });
  }

  protected reintentar(n: AvisoFallido): void {
    if (this.soloLectura()) {
      return;
    }
    this.reintentando.set(n.id);
    this.aviso.set(null);
    this.api.reintentar(n.id).subscribe({
      next: (r) => {
        this.reintentando.set(null);
        const siguenFallando = r.entregas.filter((e) => e.estado === 'fallido').length;
        this.aviso.set(
          siguenFallando === 0
            ? `✓ ${r.titulo}`
            : `${r.titulo}: ${r.entregas
                .filter((e) => e.estado === 'fallido')
                .map((e) => `${e.canal} (${e.detalle ?? '—'})`)
                .join(', ')}`,
        );
        this.cargarFallidos(this.fallidos()?.pagina ?? 1);
      },
      error: () => {
        this.reintentando.set(null);
        this.error.set('notificacionesAdmin.noDisponible');
      },
    });
  }
}
