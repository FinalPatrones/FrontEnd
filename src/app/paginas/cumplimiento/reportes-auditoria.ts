import { KeyValuePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { Idioma } from '../../core/idioma';
import { Dinero } from '../../compartido/dinero';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { FORMULARIO } from '../../compartido/formulario';
import {
  ClaveMetrica,
  FormatoDescarga,
  METRICAS,
  PaginaReportes,
  Reporte,
  ReportesAuditoriaApi,
  ResumenReporte,
  guardarArchivo,
} from '../../core/reportes-auditoria';
import { Sesion } from '../../core/sesion';

const LIMITE = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Lo mismo que valida ms09 en `POST /auditoria/reportes`. */
const CEDULA = /^[0-9A-Za-z-]{4,20}$/;

/** El motivo de `campos.cedula` que devuelve ms09 → clave de i18n. */
function errorCedulaDe(e: unknown): string | null {
  if (!(e instanceof HttpErrorResponse) || e.status !== 400) return null;
  const motivo = (e.error as { campos?: { cedula?: string } } | null)?.campos?.cedula;
  if (!motivo) return null;
  if (motivo.includes('no hay')) return 'reportesAuditoria.errCedulaSinUsuario';
  if (motivo.includes('no corresponde')) return 'reportesAuditoria.errCedulaNoCoincide';
  if (motivo.includes('varios')) return 'reportesAuditoria.errCedulaVarios';
  return 'reportesAuditoria.errCedula';
}

/**
 * UI-OFC-05 · Reportes de auditoría (HU-52, RF-58, CU-35). El oficial de cumplimiento (o el
 * administrador) genera un reporte de un periodo, de toda la plataforma o de un usuario:
 * resumen de actividad, comparación con el promedio y operaciones anómalas. Lo descarga en
 * CSV o PDF, y el historial dice quién generó cada uno y cuándo. ms09 guarda el contenido
 * con su huella SHA-256: volver a descargarlo entrega lo mismo.
 */
@Component({
  selector: 'aud-reportes-auditoria',
  imports: [Dinero, Fecha, KeyValuePipe, Revelar, RouterLink, TranslocoPipe, ...FORMULARIO],
  template: `
    <div class="encabezado" audRevelar>
      <span class="etiqueta">UI-OFC-05</span>
      <h1>{{ 'reportesAuditoria.titulo' | transloco }}</h1>
      <p class="texto-suave">{{ 'reportesAuditoria.subtitulo' | transloco }}</p>
    </div>

    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ e | transloco }}</div>
    }
    @if (generandoPdf()) {
      <p class="texto-suave" role="status">{{ 'reportesAuditoria.generandoPdf' | transloco }}</p>
    }

    <form
      novalidate
      class="filtros tarjeta"
      (submit)="$event.preventDefault(); generar()"
      audRevelar
    >
      <aud-campo para="rep-desde" [etiqueta]="'reportesAuditoria.desde' | transloco">
        <aud-fecha id="rep-desde" [(valor)]="desde" [max]="hasta() || hoy" />
      </aud-campo>
      <aud-campo para="rep-hasta" [etiqueta]="'reportesAuditoria.hasta' | transloco">
        <aud-fecha id="rep-hasta" [(valor)]="hasta" [min]="desde() || null" [max]="hoy" />
      </aud-campo>
      <aud-campo
        para="rep-cedula"
        [etiqueta]="'reportesAuditoria.cedula' | transloco"
        [error]="errorCedula() ? (errorCedula()! | transloco) : null"
      >
        <aud-texto
          id="rep-cedula"
          [valor]="cedula()"
          (valorChange)="cedula.set($event); cedulaRechazada.set(null)"
          modoTeclado="numeric"
          [maximo]="20"
          [placeholder]="'reportesAuditoria.cedulaPlaceholder' | transloco"
          [invalido]="!!errorCedula()"
        />
      </aud-campo>
      <aud-campo
        para="rep-usuario"
        [etiqueta]="'reportesAuditoria.usuario' | transloco"
        [error]="usuarioInvalido() ? ('reportesAuditoria.errUsuario' | transloco) : null"
      >
        <aud-texto
          id="rep-usuario"
          [(valor)]="usuario"
          placeholder="UUID"
          [invalido]="usuarioInvalido()"
        />
      </aud-campo>
      <button
        class="boton boton--primario"
        type="submit"
        [disabled]="generando() || usuarioInvalido() || cedulaInvalida()"
      >
        {{
          (generando() ? 'reportesAuditoria.generando' : 'reportesAuditoria.generar') | transloco
        }}
      </button>
    </form>

    @if (actual(); as r) {
      <section class="tarjeta reporte" audRevelar [attr.data-reporte]="r.numero">
        <header>
          <div>
            <h2>{{ 'reportesAuditoria.numero' | transloco: { n: r.numero } }}</h2>
            <p class="texto-suave pequeno">
              {{ r.periodo.desde | fecha: 'mediumDate' }} – {{ ultimoDia(r.periodo.hasta) }} ·
              @if (r.usuario; as u) {
                {{ 'reportesAuditoria.deUsuario' | transloco }}
                <a class="hash" [routerLink]="['/cumplimiento/usuarios', u.usuarioId]">{{
                  u.usuarioId.slice(0, 8)
                }}</a>
                @if (u.numeroDocumento) {
                  ({{ 'ficha.cedula' | transloco }} {{ u.numeroDocumento }})
                }
              } @else {
                {{ 'reportesAuditoria.plataforma' | transloco }}
              }
            </p>
          </div>
          <div class="botones">
            <button class="boton" type="button" (click)="descargar(r, 'csv')">CSV</button>
            <button class="boton" type="button" (click)="descargar(r, 'pdf')">PDF</button>
          </div>
        </header>

        <div class="kpis">
          <div class="kpi">
            <span class="texto-suave">{{ 'reportesAuditoria.usuariosActivos' | transloco }}</span>
            <strong>{{ r.contenido.resumen.usuariosActivos }}</strong>
          </div>
          <div class="kpi">
            <span class="texto-suave">{{ 'metricas.ordenes' | transloco }}</span>
            <strong>{{ r.contenido.resumen.ordenes }}</strong>
          </div>
          <div class="kpi">
            <span class="texto-suave">{{ 'metricas.montoEjecutado' | transloco }}</span>
            <strong>{{ numero(r.contenido.resumen.montoEjecutado) | dinero }}</strong>
          </div>
          <div class="kpi">
            <span class="texto-suave">{{ 'reportesAuditoria.anomalias' | transloco }}</span>
            <strong [class.negativo]="r.contenido.anomalias.total > 0">{{
              r.contenido.anomalias.total
            }}</strong>
          </div>
        </div>

        <h3>{{ 'reportesAuditoria.resumen' | transloco }}</h3>
        <dl class="resumen">
          @for (m of metricas; track m) {
            <div>
              <dt class="texto-suave">{{ 'metricas.' + m | transloco }}</dt>
              <dd>
                {{
                  esMonto(m) ? (numero(r.contenido.resumen[m]) | dinero) : r.contenido.resumen[m]
                }}
              </dd>
            </div>
          }
        </dl>

        <h3>{{ 'reportesAuditoria.comparacion' | transloco }}</h3>
        @if (r.contenido.comparacion.usuario; as suyas) {
          <div class="tabla-contenedor">
            <table class="tabla">
              <thead>
                <tr>
                  <th>{{ 'ficha.metrica' | transloco }}</th>
                  <th class="num">{{ 'ficha.usuario' | transloco }}</th>
                  <th class="num">{{ 'ficha.promedio' | transloco }}</th>
                  <th class="num">{{ 'ficha.veces' | transloco }}</th>
                </tr>
              </thead>
              <tbody>
                @for (m of metricas; track m) {
                  <tr>
                    <td>{{ 'metricas.' + m | transloco }}</td>
                    <td class="num">{{ suyas[m] }}</td>
                    <td class="num">{{ r.contenido.comparacion.promedio[m] }}</td>
                    <td class="num">{{ veces(r.contenido.comparacion.factores?.[m]) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <p class="texto-suave pequeno">
            {{
              'reportesAuditoria.promedioMonto'
                | transloco
                  : { monto: (numero(r.contenido.comparacion.promedio.montoEjecutado) | dinero) }
            }}
          </p>
          <div class="tabla-contenedor">
            <table class="tabla">
              <thead>
                <tr>
                  <th>{{ 'reportesAuditoria.destacado' | transloco }}</th>
                  <th class="num">{{ 'metricas.ordenes' | transloco }}</th>
                  <th class="num">{{ 'metricas.ejecuciones' | transloco }}</th>
                  <th class="num">{{ 'metricas.montoEjecutado' | transloco }}</th>
                  <th class="num">{{ 'ficha.veces' | transloco }}</th>
                </tr>
              </thead>
              <tbody>
                @for (x of r.contenido.comparacion.destacados; track x.usuarioId) {
                  <tr>
                    <td>
                      <a class="hash" [routerLink]="['/cumplimiento/usuarios', x.usuarioId]">{{
                        x.usuarioId.slice(0, 8)
                      }}</a>
                    </td>
                    <td class="num">{{ x.ordenes }}</td>
                    <td class="num">{{ x.ejecuciones }}</td>
                    <td class="num">{{ numero(x.montoEjecutado) | dinero }}</td>
                    <td class="num">{{ veces(x.vecesElPromedio) }}</td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="5" class="texto-suave">
                      {{ 'reportesAuditoria.sinActividad' | transloco }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }

        <h3>{{ 'reportesAuditoria.anomalas' | transloco }}</h3>
        <p class="pastillas">
          @for (e of r.contenido.anomalias.porEstado | keyvalue; track e.key) {
            <span class="pastilla">{{ e.key }} · {{ e.value }}</span>
          }
          @for (e of r.contenido.casosFraude.porEstado | keyvalue; track e.key) {
            <span class="pastilla pastilla--aviso"
              >{{ 'reportesAuditoria.casos' | transloco }} {{ e.key }} · {{ e.value }}</span
            >
          }
          @for (e of r.contenido.restricciones.porOrigen | keyvalue; track e.key) {
            <span class="pastilla pastilla--negativo"
              >{{ 'reportesAuditoria.restricciones' | transloco }} {{ e.key }} · {{ e.value }}</span
            >
          }
        </p>
        @if (r.contenido.anomalias.porRegla.length > 0) {
          <div class="tabla-contenedor">
            <table class="tabla">
              <thead>
                <tr>
                  <th>{{ 'reportesAuditoria.regla' | transloco }}</th>
                  <th class="num">{{ 'reportesAuditoria.total' | transloco }}</th>
                  <th class="num">{{ 'reportesAuditoria.confirmadas' | transloco }}</th>
                </tr>
              </thead>
              <tbody>
                @for (x of r.contenido.anomalias.porRegla; track x.regla) {
                  <tr>
                    <td>{{ x.nombre }}</td>
                    <td class="num">{{ x.total }}</td>
                    <td class="num">{{ x.confirmadas }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <p class="texto-suave">{{ 'reportesAuditoria.sinAnomalias' | transloco }}</p>
        }
        <p class="texto-suave pequeno huella">
          {{ 'reportesAuditoria.huella' | transloco }}: <span class="hash">{{ r.huella }}</span>
        </p>
      </section>
    }

    <section class="tarjeta" audRevelar>
      <h2>{{ 'reportesAuditoria.historial' | transloco }}</h2>
      <div class="tabla-contenedor">
        <table class="tabla">
          <thead>
            <tr>
              <th>N.º</th>
              <th>{{ 'reportesAuditoria.generado' | transloco }}</th>
              <th>{{ 'reportesAuditoria.por' | transloco }}</th>
              <th>{{ 'reportesAuditoria.periodo' | transloco }}</th>
              <th>{{ 'reportesAuditoria.alcance' | transloco }}</th>
              <th class="num">{{ 'reportesAuditoria.anomalias' | transloco }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (h of historial()?.reportes ?? []; track h.id) {
              <tr [attr.data-historial]="h.numero">
                <td>{{ h.numero }}</td>
                <td>{{ h.generadoEn | fecha: 'short' }}</td>
                <td>
                  {{
                    h.generadoPor === yo()
                      ? ('reportesAuditoria.tu' | transloco)
                      : h.generadoPor.slice(0, 8)
                  }}
                  <div class="texto-suave pequeno">{{ rolesTexto(h) }}</div>
                </td>
                <td>{{ h.periodo.desde.slice(0, 10) }} – {{ ultimoDia(h.periodo.hasta) }}</td>
                <td>
                  @if (h.usuario; as u) {
                    <span class="hash">{{ u.usuarioId.slice(0, 8) }}</span>
                  } @else {
                    {{ 'reportesAuditoria.plataforma' | transloco }}
                  }
                </td>
                <td class="num">{{ h.anomalias }}</td>
                <td class="acciones-fila">
                  <button class="boton boton--texto" type="button" (click)="ver(h.id)">
                    {{ 'reportesAuditoria.ver' | transloco }}
                  </button>
                  <button class="boton boton--texto" type="button" (click)="descargar(h, 'csv')">
                    CSV
                  </button>
                  <button class="boton boton--texto" type="button" (click)="descargar(h, 'pdf')">
                    PDF
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7" class="texto-suave">
                  {{ 'reportesAuditoria.sinHistorial' | transloco }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (historial(); as p) {
        @if (p.total > p.limite) {
          <div class="paginacion">
            <span class="texto-suave">{{ 'fondo.total' | transloco: { n: p.total } }}</span>
            <div>
              <button
                class="boton boton--texto"
                type="button"
                [disabled]="p.pagina <= 1"
                (click)="cargarHistorial(p.pagina - 1)"
              >
                {{ 'fondo.anterior' | transloco }}
              </button>
              <button
                class="boton boton--texto"
                type="button"
                [disabled]="p.pagina * p.limite >= p.total"
                (click)="cargarHistorial(p.pagina + 1)"
              >
                {{ 'fondo.siguiente' | transloco }}
              </button>
            </div>
          </div>
        }
      }
    </section>
  `,
  styles: `
    .encabezado h1 {
      margin: 4px 0 0;
    }
    .encabezado p {
      margin: 4px 0 16px;
    }
    .aviso,
    .filtros,
    section {
      margin-bottom: 16px;
    }
    .filtros {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 12px;
      align-items: end;
    }
    .reporte header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 12px;
      align-items: flex-start;
    }
    h2 {
      margin: 0 0 4px;
      font-size: 1.05rem;
    }
    h3 {
      margin: 16px 0 8px;
      font-size: 0.95rem;
    }
    .pequeno {
      font-size: 0.8rem;
    }
    .botones,
    .pastillas,
    .acciones-fila {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 12px;
      margin-top: 12px;
    }
    .kpi {
      display: grid;
      gap: 2px;
    }
    .kpi span {
      font-size: 0.78rem;
    }
    .kpi strong {
      font-size: 1.2rem;
    }
    .negativo {
      color: var(--negativo);
    }
    .resumen {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 6px 16px;
      margin: 0;
    }
    .resumen div {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      border-bottom: 1px dashed var(--borde);
      padding: 4px 0;
    }
    .resumen dt,
    .resumen dd {
      margin: 0;
      font-size: 0.85rem;
    }
    .hash {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.75rem;
      overflow-wrap: anywhere;
    }
    .huella {
      margin-top: 12px;
    }
    .tabla-contenedor {
      overflow-x: auto;
    }
    .tabla {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.86rem;
    }
    .tabla th,
    .tabla td {
      padding: 7px 6px;
      border-bottom: 1px solid var(--borde);
      text-align: left;
      vertical-align: top;
    }
    .tabla th {
      color: var(--texto-suave);
      font-size: 0.75rem;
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
export class ReportesAuditoria {
  private readonly api = inject(ReportesAuditoriaApi);
  private readonly sesion = inject(Sesion);
  private readonly idioma = inject(Idioma);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly hoy = new Date().toISOString().slice(0, 10);
  protected readonly metricas = METRICAS;
  protected readonly desde = signal('');
  protected readonly hasta = signal('');
  protected readonly cedula = signal('');
  protected readonly usuario = signal('');
  protected readonly actual = signal<Reporte | null>(null);
  protected readonly historial = signal<PaginaReportes | null>(null);
  protected readonly generando = signal(false);
  protected readonly generandoPdf = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Motivo con el que ms09 rechazó la cédula (se borra al editarla). */
  protected readonly cedulaRechazada = signal<string | null>(null);
  protected readonly yo = computed(() => this.sesion.usuario()?.id ?? '');
  protected readonly usuarioInvalido = computed(() => {
    const u = this.usuario().trim();
    return u.length > 0 && !UUID.test(u);
  });
  protected readonly cedulaInvalida = computed(() => {
    const c = this.cedula().trim();
    return c.length > 0 && !CEDULA.test(c);
  });
  protected readonly errorCedula = computed(() =>
    this.cedulaInvalida() ? 'reportesAuditoria.errCedula' : this.cedulaRechazada(),
  );

  constructor() {
    this.cargarHistorial(1);
  }

  protected generar(): void {
    if (this.generando() || this.usuarioInvalido() || this.cedulaInvalida()) {
      return;
    }
    this.generando.set(true);
    this.error.set(null);
    this.cedulaRechazada.set(null);
    this.api
      .generar({
        desde: this.desde(),
        hasta: this.hasta(),
        cedula: this.cedula().trim(),
        usuarioId: this.usuario().trim(),
      })
      .subscribe({
        next: (r) => {
          this.generando.set(false);
          this.actual.set(r);
          this.cargarHistorial(1);
        },
        error: (e: unknown) => {
          this.generando.set(false);
          const cedula = errorCedulaDe(e);
          if (cedula) {
            this.cedulaRechazada.set(cedula);
          } else {
            this.error.set('reportesAuditoria.errGenerar');
          }
        },
      });
  }

  protected cargarHistorial(pagina: number): void {
    this.api.historial(pagina, LIMITE).subscribe({
      next: (p) => this.historial.set(p),
      error: () => this.error.set('reportesAuditoria.noDisponible'),
    });
  }

  protected ver(id: string): void {
    this.api.detalle(id).subscribe({
      next: (r) => this.actual.set(r),
      error: () => this.error.set('reportesAuditoria.noDisponible'),
    });
  }

  protected descargar(r: ResumenReporte, formato: FormatoDescarga): void {
    if (formato === 'pdf') {
      void this.descargarPdf(r);
      return;
    }
    this.api.descargar(r.id, formato).subscribe({
      next: (blob) => guardarArchivo(blob, `reporte-auditoria-${r.numero}.${formato}`),
      error: () => this.error.set('reportesAuditoria.noDisponible'),
    });
  }

  /**
   * PDF con el formato de los informes del inversionista, armado en el navegador con el
   * contenido guardado del reporte (si es una fila del historial, se pide su detalle).
   */
  private async descargarPdf(r: ResumenReporte): Promise<void> {
    if (this.generandoPdf()) return;
    this.generandoPdf.set(true);
    this.error.set(null);
    const locale = this.idioma.locale();
    const lengua = this.transloco.getActiveLang();
    try {
      const completo =
        'contenido' in r ? (r as Reporte) : await firstValueFrom(this.api.detalle(r.id));
      if (this.destroyRef.destroyed) return;
      const { generarReporteAuditoriaPdf } = await import('./reporte-auditoria-pdf');
      const archivo = await generarReporteAuditoriaPdf(completo, locale, (clave) =>
        this.transloco.translate(clave, {}, lengua),
      );
      if (!this.destroyRef.destroyed) guardarArchivo(archivo.blob, archivo.nombre);
    } catch {
      if (!this.destroyRef.destroyed) this.error.set('reportesAuditoria.errPdf');
    } finally {
      this.generandoPdf.set(false);
    }
  }

  /** El periodo llega como [desde, hasta): se muestra el último día incluido. */
  protected ultimoDia(hasta: string): string {
    const dia = new Date(`${hasta.slice(0, 10)}T00:00:00Z`);
    dia.setUTCDate(dia.getUTCDate() - 1);
    return dia.toISOString().slice(0, 10);
  }

  protected rolesTexto(r: ResumenReporte): string {
    return r.generadoRoles.join(', ');
  }

  protected esMonto(m: ClaveMetrica): boolean {
    return m.startsWith('monto');
  }

  protected numero(valor: number | string | null | undefined): number {
    return Number(valor ?? 0);
  }

  protected veces(valor: number | null | undefined): string {
    return valor == null ? '—' : `${valor}×`;
  }
}
