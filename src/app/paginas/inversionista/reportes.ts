import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { Idioma } from '../../core/idioma';
import { SelectorFecha } from '../../compartido/formulario';
import { Dinero } from '../../compartido/dinero';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import {
  ReportesApi,
  ResumenUsuario,
  guardarArchivo,
  nombreArchivo,
  numero,
} from '../../core/reportes';

const DIA_MS = 86_400_000;

/** AAAA-MM-DD del día local. */
function dia(fecha: Date): string {
  return new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/**
 * UI-INV-21 · Reportes (HU-54 · RF-30 · CU-18 · AUD-210): el inversionista elige un
 * periodo, ve el resumen (P&G realizada, compras, ventas, comisiones, depósitos y
 * retiros) con la hora hasta la que están actualizados los datos y descarga el CSV
 * de ms10 (GET /api/reportes/usuario/resumen?formato=csv), que abre en Excel.
 */
@Component({
  selector: 'aud-reportes',
  imports: [Dinero, Fecha, FocoLuz, FormsModule, Revelar, SelectorFecha, TranslocoPipe],
  template: `
    <span class="etiqueta">UI-INV-21</span>
    <h1>{{ 'reportes.titulo' | transloco }}</h1>
    <p class="texto-suave">{{ 'reportes.subtitulo' | transloco }}</p>

    <section class="tarjeta filtros" audRevelar>
      <div class="campo">
        <span class="etiqueta" id="rep-desde">{{ 'reportes.desde' | transloco }}</span>
        <aud-fecha
          [valor]="desde()"
          (valorChange)="desde.set($event)"
          [max]="hasta() || null"
          [borrable]="false"
          descritoPor="rep-desde"
        />
      </div>
      <div class="campo">
        <span class="etiqueta" id="rep-hasta">{{ 'reportes.hasta' | transloco }}</span>
        <aud-fecha
          [valor]="hasta()"
          (valorChange)="hasta.set($event)"
          [min]="desde() || null"
          [borrable]="false"
          descritoPor="rep-hasta"
        />
      </div>
      <button class="boton" type="button" (click)="consultar()">
        {{ 'reportes.consultar' | transloco }}
      </button>
      <button
        class="boton boton--primario"
        type="button"
        data-prueba="descargar"
        [disabled]="descargando() || !periodoValido()"
        (click)="descargar()"
      >
        {{ (descargando() ? 'reportes.descargando' : 'reportes.descargarCsv') | transloco }}
      </button>
      <button
        class="boton pdf"
        type="button"
        data-prueba="descargar-pdf"
        [disabled]="generandoPdf() || !periodoValido()"
        [attr.aria-busy]="generandoPdf()"
        (click)="descargarPdf()"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M14 2H6v20h12V6zM14 2v5h5M12 10v8m-3-3 3 3 3-3" />
        </svg>
        {{ (generandoPdf() ? 'reportes.descargando' : 'reportes.descargarPdf') | transloco }}
      </button>
    </section>

    @if (avisoPdf(); as aviso) {
      <div class="aviso" [class.aviso--error]="aviso.error" role="status" aria-live="polite">
        {{ aviso.clave | transloco }}
      </div>
    }

    @if (!periodoValido()) {
      <div class="aviso" role="alert">{{ 'reportes.periodoInvalido' | transloco }}</div>
    }
    @if (error()) {
      <div class="aviso aviso--error" role="alert">{{ error()! | transloco }}</div>
    }

    @if (datos(); as d) {
      <p class="texto-suave actualizado" role="status">
        @if (d.datosHasta) {
          {{ 'reportes.datosHasta' | transloco }} {{ d.datosHasta | fecha: 'medium' }}
        } @else {
          {{ 'reportes.sinDatos' | transloco }}
        }
      </p>
      <div class="metricas" audRevelar>
        <article class="tarjeta metrica" audFocoLuz>
          <span class="etiqueta">{{ 'reportes.pygRealizada' | transloco }}</span>
          <strong
            [class.positivo]="n(d.totales.pygRealizada) > 0"
            [class.negativo]="n(d.totales.pygRealizada) < 0"
            >{{ n(d.totales.pygRealizada) | dinero }}</strong
          >
        </article>
        <article class="tarjeta metrica" audFocoLuz>
          <span class="etiqueta">{{ 'reportes.compras' | transloco }}</span>
          <strong>{{ n(d.totales.compras) | dinero }}</strong>
        </article>
        <article class="tarjeta metrica" audFocoLuz>
          <span class="etiqueta">{{ 'reportes.ventas' | transloco }}</span>
          <strong>{{ n(d.totales.ventas) | dinero }}</strong>
        </article>
        <article class="tarjeta metrica" audFocoLuz>
          <span class="etiqueta">{{ 'reportes.comisiones' | transloco }}</span>
          <strong>{{ n(d.totales.comisiones) | dinero }}</strong>
        </article>
        <article class="tarjeta metrica" audFocoLuz>
          <span class="etiqueta">{{ 'reportes.depositos' | transloco }}</span>
          <strong>{{ n(d.totales.depositos) | dinero }}</strong>
          <span class="texto-suave"
            >{{ 'reportes.retiros' | transloco }} {{ n(d.totales.retiros) | dinero }}</span
          >
        </article>
        <article class="tarjeta metrica" audFocoLuz>
          <span class="etiqueta">{{ 'reportes.transacciones' | transloco }}</span>
          <strong>{{ d.totales.numeroTransacciones }}</strong>
        </article>
      </div>

      <section class="tarjeta" audRevelar>
        <h2>{{ 'reportes.activos' | transloco }}</h2>
        @if (d.posiciones.length === 0) {
          <p class="texto-suave">{{ 'reportes.sinPosiciones' | transloco }}</p>
        } @else {
          <div class="tabla-desplazable">
            <table>
              <thead>
                <tr>
                  <th>{{ 'reportes.col.ticker' | transloco }}</th>
                  <th>{{ 'reportes.col.mercado' | transloco }}</th>
                  <th class="num">{{ 'reportes.col.cantidad' | transloco }}</th>
                  <th class="num">{{ 'reportes.col.costoPromedio' | transloco }}</th>
                  <th class="num">{{ 'reportes.col.costoTotal' | transloco }}</th>
                </tr>
              </thead>
              <tbody>
                @for (p of d.posiciones; track p.ticker) {
                  <tr>
                    <td>{{ p.ticker }}</td>
                    <td>{{ p.mercadoCodigo }}</td>
                    <td class="num">{{ p.cantidad }}</td>
                    <td class="num">{{ n(p.costoPromedio) | dinero }}</td>
                    <td class="num">{{ n(p.costoTotal) | dinero }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>

      <section class="tarjeta" audRevelar>
        <h2>{{ 'reportes.ultimasTransacciones' | transloco }}</h2>
        @if (d.transacciones.length === 0) {
          <p class="texto-suave">{{ 'reportes.sinTransacciones' | transloco }}</p>
        } @else {
          <div class="tabla-desplazable">
            <table>
              <thead>
                <tr>
                  <th>{{ 'reportes.col.fecha' | transloco }}</th>
                  <th>{{ 'reportes.col.ticker' | transloco }}</th>
                  <th>{{ 'reportes.col.lado' | transloco }}</th>
                  <th class="num">{{ 'reportes.col.cantidad' | transloco }}</th>
                  <th class="num">{{ 'reportes.col.monto' | transloco }}</th>
                </tr>
              </thead>
              <tbody>
                @for (t of d.transacciones.slice(0, 10); track $index) {
                  <tr>
                    <td>{{ t.ejecutadaEn | fecha: 'short' }}</td>
                    <td>{{ t.ticker }}</td>
                    <td>{{ 'reportes.lado.' + t.lado | transloco }}</td>
                    <td class="num">{{ t.cantidad }}</td>
                    <td class="num">{{ n(t.monto) | dinero }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (d.transacciones.length > 10) {
            <p class="texto-suave">{{ 'reportes.verCsv' | transloco }}</p>
          }
        }
      </section>
    }
  `,
  styles: `
    h2 {
      margin-bottom: 12px;
    }
    section {
      margin-top: 16px;
    }
    .filtros {
      display: flex;
      gap: 12px;
      align-items: flex-end;
      flex-wrap: wrap;
    }
    .campo {
      min-width: 190px;
      display: grid;
      gap: 6px;
    }
    .pdf svg {
      width: 18px;
      height: 18px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .actualizado {
      margin: 16px 0 8px;
    }
    .metricas {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 12px;
    }
    .metrica {
      display: grid;
      gap: 6px;
    }
    .metrica strong {
      font-size: 1.3rem;
    }
    .positivo {
      color: var(--positivo);
    }
    .negativo {
      color: var(--negativo);
    }
    .tabla-desplazable {
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      padding: 6px 8px;
      border-bottom: 1px solid var(--borde);
      text-align: left;
      white-space: nowrap;
    }
    .num {
      text-align: right;
    }
  `,
})
export class Reportes {
  private readonly api = inject(ReportesApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly idioma = inject(Idioma);
  private readonly transloco = inject(TranslocoService);

  protected readonly hasta = signal(dia(new Date()));
  protected readonly desde = signal(dia(new Date(Date.now() - 90 * DIA_MS)));
  protected readonly datos = signal<ResumenUsuario | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly descargando = signal(false);
  protected readonly generandoPdf = signal(false);
  protected readonly avisoPdf = signal<{ clave: string; error: boolean } | null>(null);
  protected readonly n = numero;

  constructor() {
    this.consultar();
  }

  protected periodoValido(): boolean {
    return !!this.desde() && !!this.hasta() && this.desde() <= this.hasta();
  }

  protected consultar(): void {
    if (!this.periodoValido()) {
      return;
    }
    this.error.set(null);
    this.api
      .resumen(this.desde(), this.hasta())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.datos.set(d),
        error: (e: unknown) => {
          this.datos.set(null);
          this.error.set(mensaje(e));
        },
      });
  }

  protected descargar(): void {
    this.descargando.set(true);
    this.error.set(null);
    const respaldo = `reporte-acciones-ud-${this.desde()}-${this.hasta()}.csv`;
    this.api
      .csv(this.desde(), this.hasta())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.descargando.set(false);
          if (r.body) {
            guardarArchivo(r.body, nombreArchivo(r.headers.get('Content-Disposition'), respaldo));
          }
        },
        error: (e: unknown) => {
          this.descargando.set(false);
          this.error.set(mensaje(e));
        },
      });
  }

  protected async descargarPdf(): Promise<void> {
    if (this.generandoPdf() || !this.periodoValido()) return;
    this.generandoPdf.set(true);
    this.avisoPdf.set(null);
    const desde = this.desde();
    const hasta = this.hasta();
    const locale = this.idioma.locale();
    const lengua = this.transloco.getActiveLang();
    try {
      const actual = this.datos();
      // Reutilizar la instantánea solo si pertenece a los filtros seleccionados.
      const datos =
        actual?.desde === desde && actual.hasta === hasta
          ? actual
          : await firstValueFrom(
              this.api.resumen(desde, hasta).pipe(takeUntilDestroyed(this.destroyRef)),
            );
      if (this.destroyRef.destroyed) return;
      const { generarReportePersonalPdf, tieneDatosReporte } = await import('./reporte-pdf');
      if (!tieneDatosReporte(datos)) {
        this.avisoPdf.set({ clave: 'reportes.pdfVacio', error: false });
        return;
      }
      const archivo = await generarReportePersonalPdf(datos, locale, (clave) =>
        this.transloco.translate(clave, {}, lengua),
      );
      if (this.destroyRef.destroyed) return;
      guardarArchivo(archivo.blob, archivo.nombre);
      this.avisoPdf.set({ clave: 'reportes.pdfListo', error: false });
    } catch (e: unknown) {
      if (!this.destroyRef.destroyed) this.avisoPdf.set({ clave: mensaje(e), error: true });
    } finally {
      this.generandoPdf.set(false);
    }
  }
}

function mensaje(e: unknown): string {
  if (e instanceof HttpErrorResponse && e.status === 401) {
    return 'reportes.sinSesion';
  }
  return 'reportes.error';
}
