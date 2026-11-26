import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Dinero } from '../../compartido/dinero';
import { Fecha } from '../../compartido/formato';
import { Revelar } from '../../compartido/efectos';
import { FORMULARIO, OpcionSelector } from '../../compartido/formulario';
import { PCT_COMISION, PCT_COMISIONISTA } from '../../compartido/listas-asesoria';
import { AsesoriaApi, EstadoRevision, SolicitudRevision, errorAsesoria } from '../../core/asesoria';
import { TiempoReal } from '../../core/tiempo-real';

const ESTADOS: EstadoRevision[] = ['PENDIENTE', 'FIRMADA', 'RECHAZADA', 'EXPIRADA', 'CANCELADA'];

/** Reparto estimado de la comisión (2 %, 60 % Acciones UD / 40 % comisionista). */
export function repartoEstimado(total: string): {
  comision: number;
  comisionista: number;
  plataforma: number;
} {
  const comision = Number(total) * PCT_COMISION;
  return {
    comision,
    comisionista: comision * PCT_COMISIONISTA,
    plataforma: comision * (1 - PCT_COMISIONISTA),
  };
}

/** Horas que faltan para que venza (0 si ya pasó). */
export function horasRestantes(venceEn: string, ahora = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(venceEn).getTime() - ahora) / 3_600_000));
}

/**
 * UI-COM-03 · Órdenes por revisar (HU-62, RF-31, CU-19). El cliente arma una orden y la
 * envía a su comisionista; aquí el comisionista la firma (sale como `OrdenFirmada` con
 * origen REVISION, HU-61) o la rechaza con justificación. Mientras está pendiente no
 * reserva saldo; sin respuesta en el plazo vence (ms12).
 */
@Component({
  selector: 'aud-revision-comisionista',
  imports: [Fecha, Dinero, Revelar, RouterLink, TranslocoPipe, ...FORMULARIO],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'revisionAsesor.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'revisionAsesor.ayuda' | transloco }}</p>
      </div>
      <aud-selector
        id="filtro-estado-revision"
        [opciones]="opciones()"
        [valor]="estado()"
        (valorChange)="filtrar($event)"
        [etiquetaAccesible]="'asesoria.estado' | transloco"
      />
    </div>
    @if (aviso(); as a) {
      <div class="aviso aviso--exito" role="status">{{ a }}</div>
    }
    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ e }}</div>
    }
    @if (cargando()) {
      <p class="texto-suave" role="status">{{ 'asesoria.cargando' | transloco }}</p>
    } @else if (solicitudes().length === 0) {
      <p class="texto-suave tarjeta">{{ 'revisionAsesor.vacio' | transloco }}</p>
    }
    <div class="lista">
      @for (s of solicitudes(); track s.id) {
        <article class="tarjeta solicitud" [attr.data-solicitud]="s.id" audRevelar>
          <header>
            <div>
              <span class="etiqueta">{{
                s.clienteNombre ?? ('asesoria.cliente' | transloco)
              }}</span>
              <h2>
                {{
                  (s.lado === 'COMPRA' ? 'revisionAsesor.compra' : 'revisionAsesor.venta')
                    | transloco
                }}
                {{ s.cantidad }} {{ s.ticker }}
              </h2>
              <p class="texto-suave">
                {{ s.tipo }} · {{ s.mercadoCodigo }}
                @if (s.precioLimite) {
                  · {{ 'revisionAsesor.limite' | transloco }} {{ +s.precioLimite | dinero }}
                }
                @if (s.precioStop) {
                  · {{ 'revisionAsesor.stop' | transloco }} {{ +s.precioStop | dinero }}
                }
              </p>
            </div>
            <span class="pastilla" [class.pastilla--positivo]="s.estado === 'FIRMADA'">
              {{ 'revisionAsesor.estados.' + s.estado | transloco }}
            </span>
          </header>

          <dl class="desglose">
            <div>
              <dt>{{ 'revisionAsesor.total' | transloco }}</dt>
              <dd>{{ +s.totalEstimado | dinero }}</dd>
            </div>
            @if (reparto(s); as r) {
              <div>
                <dt>{{ 'revisionAsesor.comision' | transloco }}</dt>
                <dd>≈ {{ r.comision | dinero }}</dd>
              </div>
              <div>
                <dt>{{ 'revisionAsesor.paraUsted' | transloco }}</dt>
                <dd class="positivo">≈ {{ r.comisionista | dinero }}</dd>
              </div>
              <div>
                <dt>{{ 'revisionAsesor.paraPlataforma' | transloco }}</dt>
                <dd>≈ {{ r.plataforma | dinero }}</dd>
              </div>
            }
          </dl>

          @if (s.nota) {
            <blockquote>“{{ s.nota }}”</blockquote>
          }
          <p class="texto-suave pie">
            {{ 'revisionAsesor.enviada' | transloco }} {{ s.creadaEn | fecha: 'short' }}
            @if (s.estado === 'PENDIENTE') {
              · {{ 'revisionAsesor.vence' | transloco: { horas: horas(s) } }}
            } @else if (s.respondidaEn) {
              · {{ 'revisionAsesor.respondida' | transloco }} {{ s.respondidaEn | fecha: 'short' }}
            }
          </p>
          @if (s.motivoRechazo) {
            <p class="texto-suave">
              {{ 'revisionAsesor.motivo' | transloco }}: {{ s.motivoRechazo }}
            </p>
          }
          @if (s.ordenId) {
            <a [routerLink]="['/asesor/clientes', s.inversionistaId]">{{
              'revisionAsesor.verCliente' | transloco
            }}</a>
          }

          @if (s.estado === 'PENDIENTE') {
            @if (rechazando() === s.id) {
              <div class="rechazo">
                <aud-campo
                  [para]="'motivo-' + s.id"
                  [etiqueta]="'revisionAsesor.justificacion' | transloco"
                  [error]="errorMotivo()"
                >
                  <aud-area-texto
                    [id]="'motivo-' + s.id"
                    [(valor)]="motivo"
                    [maximo]="300"
                    [invalido]="!!errorMotivo()"
                  />
                </aud-campo>
                <div class="acciones">
                  <button class="boton" type="button" (click)="rechazando.set(null)">
                    {{ 'revisionAsesor.volver' | transloco }}
                  </button>
                  <button
                    class="boton boton--vender"
                    type="button"
                    [disabled]="procesando() === s.id"
                    (click)="rechazar(s)"
                  >
                    {{ 'revisionAsesor.confirmarRechazo' | transloco }}
                  </button>
                </div>
              </div>
            } @else {
              <div class="acciones">
                <button class="boton" type="button" (click)="abrirRechazo(s)">
                  {{ 'revisionAsesor.rechazar' | transloco }}
                </button>
                <button
                  class="boton boton--primario"
                  type="button"
                  [disabled]="procesando() === s.id"
                  (click)="firmar(s)"
                >
                  {{ 'revisionAsesor.firmar' | transloco }}
                </button>
              </div>
            }
          }
        </article>
      }
    </div>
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
    .encabezado h1,
    h2 {
      margin: 0;
    }
    .encabezado p {
      margin: 4px 0 0;
    }
    aud-selector {
      min-width: 220px;
    }
    .lista {
      display: grid;
      gap: 14px;
    }
    .solicitud {
      display: grid;
      gap: 10px;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
    }
    header p {
      margin: 4px 0 0;
    }
    .desglose {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 8px 16px;
      margin: 0;
    }
    .desglose dt {
      color: var(--texto-suave);
      font-size: 0.8125rem;
    }
    .desglose dd {
      margin: 2px 0 0;
      font-weight: 600;
    }
    blockquote {
      margin: 0;
      padding: 8px 12px;
      border-left: 3px solid var(--border-active);
      color: var(--texto-suave);
    }
    .pie {
      margin: 0;
      font-size: 0.8125rem;
    }
    .acciones {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 8px;
    }
    .rechazo {
      display: grid;
      gap: 8px;
    }
  `,
})
export class RevisionComisionista {
  private readonly api = inject(AsesoriaApi);
  private readonly transloco = inject(TranslocoService);
  private readonly traducciones = toSignal(this.transloco.selectTranslation());

  protected readonly solicitudes = signal<SolicitudRevision[]>([]);
  protected readonly estado = signal<EstadoRevision | ''>('PENDIENTE');
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly procesando = signal<string | null>(null);
  protected readonly rechazando = signal<string | null>(null);
  protected readonly motivo = signal('');
  protected readonly errorMotivo = signal<string | null>(null);
  protected readonly opciones = computed<OpcionSelector<EstadoRevision | ''>[]>(() => {
    this.traducciones();
    return [
      { valor: '', etiqueta: this.transloco.translate('asesoria.todos') },
      ...ESTADOS.map((e) => ({
        valor: e,
        etiqueta: this.transloco.translate(`revisionAsesor.estados.${e}`),
      })),
    ];
  });

  constructor() {
    this.cargar();
    // Una orden nueva del cliente (o una que él cancela) llega en vivo por ms13.
    inject(TiempoReal)
      .cambios('asesoria.revision')
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.cargar());
  }

  protected reparto(s: SolicitudRevision) {
    return repartoEstimado(s.totalEstimado);
  }

  protected horas(s: SolicitudRevision): number {
    return horasRestantes(s.venceEn);
  }

  protected filtrar(estado: EstadoRevision | '' | null): void {
    this.estado.set(estado ?? '');
    this.cargar();
  }

  private cargar(): void {
    const estado = this.estado();
    this.api.solicitudes(estado ? { estado } : {}).subscribe({
      next: (r) => {
        this.cargando.set(false);
        this.solicitudes.set(r.solicitudes);
      },
      error: (e: unknown) => {
        this.cargando.set(false);
        this.error.set(errorAsesoria(e).mensaje);
      },
    });
  }

  protected firmar(s: SolicitudRevision): void {
    this.procesando.set(s.id);
    this.error.set(null);
    this.aviso.set(null);
    this.api.firmarSolicitud(s.id).subscribe({
      next: () => {
        this.procesando.set(null);
        this.aviso.set(
          this.transloco.translate('revisionAsesor.okFirmada', {
            cantidad: s.cantidad,
            ticker: s.ticker,
          }),
        );
        this.cargar();
      },
      error: (e: unknown) => this.fallo(e),
    });
  }

  protected abrirRechazo(s: SolicitudRevision): void {
    this.motivo.set('');
    this.errorMotivo.set(null);
    this.rechazando.set(s.id);
  }

  protected rechazar(s: SolicitudRevision): void {
    const motivo = this.motivo().trim();
    if (motivo.length < 3) {
      this.errorMotivo.set(this.transloco.translate('revisionAsesor.errMotivo'));
      return;
    }
    this.errorMotivo.set(null);
    this.procesando.set(s.id);
    this.error.set(null);
    this.aviso.set(null);
    this.api.rechazarSolicitud(s.id, motivo).subscribe({
      next: () => {
        this.procesando.set(null);
        this.rechazando.set(null);
        this.aviso.set(this.transloco.translate('revisionAsesor.okRechazada'));
        this.cargar();
      },
      error: (e: unknown) => this.fallo(e),
    });
  }

  private fallo(e: unknown): void {
    this.procesando.set(null);
    this.error.set(errorAsesoria(e).mensaje);
    this.cargar();
  }
}
