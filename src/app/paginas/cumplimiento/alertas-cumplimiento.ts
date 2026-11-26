import { KeyValuePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { OpcionesPipe, Selector } from '../../compartido/formulario';
import { TranslocoPipe } from '@jsverse/transloco';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import {
  Anomalia,
  AnomaliasApi,
  ESTADOS_ANOMALIA,
  ESTADOS_REVISION,
  EstadoAnomalia,
  FiltrosAnomalias,
  camposConError,
} from '../../core/anomalias';
import { CasosFraudeApi } from '../../core/casos-fraude';

const POR_PAGINA = 20;

type ErrorCarga = 'sinPermiso' | 'filtros' | 'general';

const TONO: Record<EstadoAnomalia, string> = {
  NUEVA: 'aviso',
  EN_INVESTIGACION: 'info',
  DESCARTADA: 'neutro',
  CONFIRMADA: 'negativo',
};

function tipoDeError(e: unknown): ErrorCarga {
  if (e instanceof HttpErrorResponse) {
    if (e.status === 403) return 'sinPermiso';
    if (e.status === 400) return 'filtros';
  }
  return 'general';
}

/**
 * UI-OFC-01 · Alertas de cumplimiento (S6-07, AUD-173, HU-51, CU-06): las anomalías que
 * detectan las reglas de ms09 (ráfaga de órdenes, volumen atípico), con la explicación de
 * por qué se marcó al usuario y la restricción automática si la hubo. El oficial las
 * investiga: las pasa a En investigación, Descartada o Confirmada y deja notas.
 */
@Component({
  selector: 'aud-alertas-cumplimiento',
  imports: [
    Fecha,
    FormsModule,
    KeyValuePipe,
    OpcionesPipe,
    Revelar,
    RouterLink,
    Selector,
    TranslocoPipe,
  ],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <span class="etiqueta">UI-OFC-01</span>
        <h1>{{ 'anomalias.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'anomalias.subtitulo' | transloco }}</p>
      </div>
      @if (nuevas() > 0) {
        <span class="pastilla pastilla--aviso" role="status">
          {{ 'anomalias.nuevas' | transloco: { n: nuevas() } }}
        </span>
      }
    </div>

    <form class="tarjeta filtros" (ngSubmit)="aplicar()" audRevelar>
      <label>
        <span>{{ 'anomalias.filtros.estado' | transloco }}</span>
        <aud-selector
          name="estado"
          [opciones]="estados | opciones: 'anomalias.estado.' : 'anomalias.filtros.todos'"
          [valor]="filtros.estado ?? ''"
          (valorChange)="filtros.estado = $event ?? ''"
        />
      </label>
      <label>
        <span>{{ 'anomalias.filtros.regla' | transloco }}</span>
        <aud-selector
          name="regla"
          [opciones]="reglas | opciones: 'anomalias.regla.' : 'anomalias.filtros.todas'"
          [valor]="filtros.regla ?? ''"
          (valorChange)="filtros.regla = $event ?? ''"
        />
      </label>
      <label>
        <span>{{ 'anomalias.filtros.cedula' | transloco }}</span>
        <input
          type="text"
          name="cedula"
          inputmode="numeric"
          [(ngModel)]="filtros.cedula"
          [attr.placeholder]="'anomalias.filtros.cedulaPlaceholder' | transloco"
        />
      </label>
      <label>
        <span>{{ 'anomalias.filtros.usuario' | transloco }}</span>
        <input type="text" name="usuario" [(ngModel)]="filtros.usuario" placeholder="UUID" />
      </label>
      <button class="boton boton--primario" type="submit">
        {{ 'anomalias.filtros.buscar' | transloco }}
      </button>
    </form>

    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ 'anomalias.error.' + e | transloco }}</div>
    } @else if (!cargado()) {
      <p class="texto-suave" role="status">{{ 'anomalias.cargando' | transloco }}</p>
    } @else if (alertas().length === 0) {
      <section class="tarjeta" audRevelar>
        <p>{{ 'anomalias.vacio' | transloco }}</p>
      </section>
    } @else {
      <ul class="lista">
        @for (a of alertas(); track a.id) {
          <li class="tarjeta anomalia" audRevelar>
            <div class="cabecera">
              <span class="pastilla" [class]="'pastilla pastilla--' + tono(a.estado)">
                {{ 'anomalias.estado.' + a.estado | transloco }}
              </span>
              <strong>{{ a.nombreRegla }}</strong>
              <time [attr.datetime]="a.detectadaEn">{{ a.detectadaEn | fecha: 'medium' }}</time>
              @if (a.numeroDocumento) {
                <span class="texto-suave">
                  {{ 'anomalias.cedula' | transloco }} {{ a.numeroDocumento }}
                </span>
              }
              <span class="texto-suave hash" [title]="a.usuarioId">
                {{ 'anomalias.usuario' | transloco }} {{ corto(a.usuarioId) }}
              </span>
            </div>
            <p class="explicacion">{{ a.explicacion }}</p>
            @if (a.restriccion; as r) {
              <p class="aviso" [class.aviso--info]="!r.vigente">
                @if (r.vigente && r.origen === 'FRAUDE') {
                  {{ 'anomalias.restringidoFraude' | transloco }}
                } @else {
                  {{
                    (r.vigente ? 'anomalias.restringido' : 'anomalias.restriccionLevantada')
                      | transloco: { horas: r.horas }
                  }}
                }
              </p>
            }
            <button
              class="boton boton--texto"
              type="button"
              [attr.aria-expanded]="abierta() === a.id"
              (click)="alternar(a)"
            >
              {{ (abierta() === a.id ? 'anomalias.ocultar' : 'anomalias.revisar') | transloco }}
            </button>

            @if (abierta() === a.id) {
              <div class="detalle">
                <dl>
                  <dt>{{ 'anomalias.ventana' | transloco }}</dt>
                  <dd>
                    {{ a.ventanaDesde | fecha: 'short' }} – {{ a.ventanaHasta | fecha: 'short' }}
                  </dd>
                  @for (m of a.metricas | keyvalue; track m.key) {
                    <dt>{{ m.key }}</dt>
                    <dd>{{ m.value ?? '—' }}</dd>
                  }
                  @if (a.revisadaEn) {
                    <dt>{{ 'anomalias.revisada' | transloco }}</dt>
                    <dd>{{ a.revisadaEn | fecha: 'medium' }}</dd>
                  }
                </dl>
                <a
                  [routerLink]="['/cumplimiento/busqueda']"
                  [queryParams]="{ usuario: a.usuarioId }"
                  >{{ 'anomalias.verEventos' | transloco }}</a
                >
                <button
                  class="boton"
                  type="button"
                  [disabled]="abriendoCaso()"
                  (click)="abrirCaso(a)"
                >
                  {{ 'anomalias.abrirCaso' | transloco }}
                </button>
                <form class="investigacion" (ngSubmit)="guardar(a)">
                  <label>
                    <span>{{ 'anomalias.nuevoEstado' | transloco }}</span>
                    <aud-selector
                      name="estado-revision"
                      [opciones]="estadosRevision | opciones: 'anomalias.estado.'"
                      [valor]="estadoRevision"
                      (valorChange)="estadoRevision = $event ?? estadoRevision"
                    />
                  </label>
                  <label class="notas">
                    <span>{{ 'anomalias.notas' | transloco }}</span>
                    <textarea name="notas" rows="3" maxlength="2000" [(ngModel)]="notas"></textarea>
                  </label>
                  @if (errorRevision(); as er) {
                    <p class="aviso aviso--error" role="alert">{{ er | transloco }}</p>
                  }
                  <button class="boton boton--primario" type="submit" [disabled]="guardando()">
                    {{ 'anomalias.guardar' | transloco }}
                  </button>
                </form>
              </div>
            }
          </li>
        }
      </ul>
      @if (paginas() > 1) {
        <nav class="paginacion" [attr.aria-label]="'anomalias.paginacion' | transloco">
          <button class="boton" type="button" [disabled]="pagina() <= 1" (click)="ir(pagina() - 1)">
            ←
          </button>
          <span>{{ 'anomalias.pagina' | transloco: { n: pagina(), total: paginas() } }}</span>
          <button
            class="boton"
            type="button"
            [disabled]="pagina() >= paginas()"
            (click)="ir(pagina() + 1)"
          >
            →
          </button>
        </nav>
      }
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
      max-width: 680px;
    }
    .filtros {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 10px 14px;
      align-items: end;
      margin-bottom: 16px;
    }
    label {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 0.85rem;
    }
    .lista {
      list-style: none;
      padding: 0;
      display: grid;
      gap: 12px;
    }
    .cabecera {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 12px;
      align-items: baseline;
    }
    .explicacion {
      margin: 8px 0;
    }
    .hash {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.8rem;
    }
    .detalle {
      margin-top: 8px;
      display: grid;
      gap: 10px;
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
    .investigacion {
      display: grid;
      gap: 10px;
      max-width: 560px;
    }
    .paginacion {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 12px;
      margin-top: 16px;
    }
  `,
})
export class AlertasCumplimiento {
  private readonly api = inject(AnomaliasApi);

  protected readonly estados = ESTADOS_ANOMALIA;
  protected readonly estadosRevision = ESTADOS_REVISION;
  private readonly casos = inject(CasosFraudeApi);
  private readonly router = inject(Router);
  protected readonly abriendoCaso = signal(false);
  protected readonly reglas: readonly string[] = [
    'RAFAGA_ORDENES',
    'VOLUMEN_ATIPICO',
    'ORDEN_MONTO_ELEVADO',
    'CANCELACIONES_MASIVAS',
    'RETIRO_TRAS_DEPOSITO',
  ];
  protected readonly alertas = signal<Anomalia[]>([]);
  protected readonly cargado = signal(false);
  protected readonly error = signal<ErrorCarga | null>(null);
  protected readonly pagina = signal(1);
  protected readonly paginas = signal(0);
  protected readonly nuevas = signal(0);
  protected readonly abierta = signal<string | null>(null);
  protected readonly guardando = signal(false);
  protected readonly errorRevision = signal<string | null>(null);

  protected filtros: FiltrosAnomalias = { estado: '', regla: '', usuario: '', cedula: '' };
  private aplicados: FiltrosAnomalias = {};
  protected estadoRevision: EstadoAnomalia = 'EN_INVESTIGACION';
  protected notas = '';

  constructor() {
    this.cargar();
  }

  protected aplicar(): void {
    this.aplicados = { ...this.filtros };
    this.pagina.set(1);
    this.cargar();
  }

  protected ir(pagina: number): void {
    this.pagina.set(pagina);
    this.cargar();
  }

  private cargar(): void {
    this.cargado.set(false);
    this.error.set(null);
    this.api.alertas(this.aplicados, this.pagina(), POR_PAGINA).subscribe({
      next: (p) => {
        this.alertas.set(p.alertas);
        this.paginas.set(p.paginas);
        this.nuevas.set(p.nuevas);
        this.cargado.set(true);
      },
      error: (e: unknown) => this.error.set(tipoDeError(e)),
    });
  }

  protected alternar(a: Anomalia): void {
    if (this.abierta() === a.id) {
      this.abierta.set(null);
      return;
    }
    this.abierta.set(a.id);
    this.estadoRevision = a.estado === 'NUEVA' ? 'EN_INVESTIGACION' : a.estado;
    this.notas = a.notas ?? '';
    this.errorRevision.set(null);
  }

  protected guardar(a: Anomalia): void {
    this.guardando.set(true);
    this.errorRevision.set(null);
    this.api.revisar(a.id, { estado: this.estadoRevision, notas: this.notas }).subscribe({
      next: (actualizada) => {
        this.alertas.update((lista) => lista.map((x) => (x.id === a.id ? actualizada : x)));
        if (a.estado === 'NUEVA') {
          this.nuevas.update((n) => Math.max(0, n - 1));
        }
        this.guardando.set(false);
        this.abierta.set(null);
      },
      error: (e: unknown) => {
        this.guardando.set(false);
        const campos = camposConError(e);
        this.errorRevision.set(
          e instanceof HttpErrorResponse && e.status === 403
            ? 'anomalias.error.soloOficial'
            : campos
              ? 'anomalias.error.datos'
              : 'anomalias.error.general',
        );
      },
    });
  }

  /**
   * Abre un caso de fraude con la anomalía (S7-08) y lleva a su detalle. Si el usuario ya
   * tiene un caso activo (409), lleva a ese caso.
   */
  protected abrirCaso(a: Anomalia): void {
    this.abriendoCaso.set(true);
    this.errorRevision.set(null);
    const resumen = `${a.nombreRegla}: ${a.explicacion}`.slice(0, 500);
    this.casos.abrir(a.usuarioId, resumen, [a.id]).subscribe({
      next: (caso) => {
        this.abriendoCaso.set(false);
        void this.router.navigate(['/cumplimiento/casos-fraude', caso.id]);
      },
      error: (e: unknown) => {
        this.abriendoCaso.set(false);
        const existente =
          e instanceof HttpErrorResponse && e.status === 409
            ? (e.error as { casoId?: string } | null)?.casoId
            : undefined;
        if (existente) {
          void this.router.navigate(['/cumplimiento/casos-fraude', existente]);
          return;
        }
        this.errorRevision.set('anomalias.error.abrirCaso');
      },
    });
  }

  protected tono(estado: EstadoAnomalia): string {
    return TONO[estado];
  }

  protected corto(valor: string): string {
    return valor.length > 12 ? `${valor.slice(0, 8)}…` : valor;
  }
}
