import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { Dinero } from '../../compartido/dinero';
import { Fecha } from '../../compartido/formato';
import { Revelar } from '../../compartido/efectos';
import { FORMULARIO } from '../../compartido/formulario';
import { Idioma } from '../../core/idioma';
import { AsesoriaApi, ComisionesComisionista, errorAsesoria } from '../../core/asesoria';

/** Campo CSV con comillas si hace falta (RFC 4180). */
function campo(valor: string | number | null | undefined): string {
  const texto = valor === null || valor === undefined ? '' : String(valor);
  return /[",\n;]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** Reporte por orden en CSV (cliente, orden, comisión y su reparto). */
export function comisionesCsv(datos: ComisionesComisionista, encabezados: string[]): string {
  const filas = datos.ordenes.map((o) =>
    [
      o.firmadaEn,
      o.clienteNombre ?? o.clienteId,
      o.ordenId,
      o.ticker,
      o.lado,
      o.cantidad,
      o.origen,
      o.comision?.base ?? '',
      o.comision?.total ?? '',
      o.comision?.parteComisionista ?? '',
      o.liquidacion,
    ]
      .map(campo)
      .join(','),
  );
  return [encabezados.map(campo).join(','), ...filas].join('\n');
}

/** Columnas del CSV, en el orden de `comisionesCsv` (comisionesAsesor.columnasCsv.<clave>). */
export const COLUMNAS_CSV = [
  'fecha',
  'cliente',
  'orden',
  'ticker',
  'lado',
  'cantidad',
  'origen',
  'base',
  'comision',
  'paraUsted',
  'liquidacion',
] as const;

/** Primer día del mes actual en AAAA-MM-DD (hora local). */
export function inicioDeMes(hoy = new Date()): string {
  const m = String(hoy.getMonth() + 1).padStart(2, '0');
  return `${hoy.getFullYear()}-${m}-01`;
}

/**
 * UI-COM-06 · Mis comisiones y reportes (HU-56, RF-30, CU-18). Lo que le corresponde al
 * comisionista de cada orden que firmó, según el reparto que ms06 cobró al ejecutarse,
 * acumulado por cliente y por mes, con el detalle exportable en CSV. Cada orden dice si ms06
 * ya le pagó su parte (HU-66); los pagos están en UI-COM-07 (Mis liquidaciones).
 */
@Component({
  selector: 'aud-comisiones-comisionista',
  imports: [Fecha, Dinero, Revelar, RouterLink, TranslocoPipe, ...FORMULARIO],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'comisionesAsesor.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'comisionesAsesor.ayuda' | transloco }}</p>
      </div>
    </div>

    <form class="tarjeta filtros" novalidate (submit)="$event.preventDefault(); cargar()">
      <aud-campo para="comisiones-desde" [etiqueta]="'comisionesAsesor.desde' | transloco">
        <aud-fecha id="comisiones-desde" [(valor)]="desde" [max]="hasta() || null" />
      </aud-campo>
      <aud-campo para="comisiones-hasta" [etiqueta]="'comisionesAsesor.hasta' | transloco">
        <aud-fecha id="comisiones-hasta" [(valor)]="hasta" [min]="desde() || null" />
      </aud-campo>
      <button class="boton boton--primario" type="submit">
        {{ 'comisionesAsesor.consultar' | transloco }}
      </button>
      <button
        class="boton"
        type="button"
        [disabled]="!datos()?.ordenes?.length"
        (click)="descargar()"
      >
        {{ 'comisionesAsesor.csv' | transloco }}
      </button>
      <button
        class="boton pdf"
        type="button"
        data-prueba="descargar-pdf"
        [disabled]="generandoPdf() || !datos()?.ordenes?.length"
        [attr.aria-busy]="generandoPdf()"
        (click)="descargarPdf()"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M14 2H6v20h12V6zM14 2v5h5M12 10v8m-3-3 3 3 3-3" />
        </svg>
        {{
          (generandoPdf() ? 'comisionesAsesor.descargando' : 'comisionesAsesor.descargarPdf')
            | transloco
        }}
      </button>
    </form>

    @if (avisoPdf(); as aviso) {
      <div class="aviso" [class.aviso--error]="aviso.error" role="status" aria-live="polite">
        {{ aviso.clave | transloco }}
      </div>
    }

    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ e }}</div>
    }

    @if (datos(); as d) {
      <section class="resumen" audRevelar>
        <div class="tarjeta">
          <span class="etiqueta">{{ 'comisionesAsesor.porLiquidar' | transloco }}</span>
          <strong class="positivo">{{ +d.total.porLiquidar | dinero }}</strong>
        </div>
        <div class="tarjeta">
          <span class="etiqueta">{{ 'comisionesAsesor.liquidado' | transloco }}</span>
          <strong>{{ +d.total.liquidado | dinero }}</strong>
        </div>
        <div class="tarjeta">
          <span class="etiqueta">{{ 'comisionesAsesor.ordenes' | transloco }}</span>
          <strong>{{ d.total.cobradas }} / {{ d.total.ordenes }}</strong>
          <span class="texto-suave">{{ 'comisionesAsesor.cobradas' | transloco }}</span>
        </div>
      </section>
      <p class="texto-suave nota">
        {{ 'comisionesAsesor.notaLiquidacion' | transloco }}
        <a routerLink="/asesor/liquidaciones">{{
          'comisionesAsesor.verLiquidaciones' | transloco
        }}</a>
      </p>
      @if (d.truncado) {
        <div class="aviso" role="status">{{ 'comisionesAsesor.truncado' | transloco }}</div>
      }

      <div class="columnas">
        <section class="tarjeta" audRevelar>
          <h2>{{ 'comisionesAsesor.porCliente' | transloco }}</h2>
          @if (d.porCliente.length === 0) {
            <p class="texto-suave">{{ 'comisionesAsesor.vacio' | transloco }}</p>
          } @else {
            <div class="tabla-contenedor">
              <table class="tabla">
                <thead>
                  <tr>
                    <th>{{ 'asesoria.cliente' | transloco }}</th>
                    <th>{{ 'comisionesAsesor.ordenes' | transloco }}</th>
                    <th>{{ 'comisionesAsesor.paraUsted' | transloco }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (c of d.porCliente; track c.clienteId) {
                    <tr [attr.data-cliente]="c.clienteId">
                      <td>
                        <a [routerLink]="['/asesor/clientes', c.clienteId]">{{
                          c.clienteNombre ?? ('asesoria.cliente' | transloco)
                        }}</a>
                      </td>
                      <td>{{ c.ordenes }}</td>
                      <td>{{ +c.parteComisionista | dinero }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
        <section class="tarjeta" audRevelar>
          <h2>{{ 'comisionesAsesor.porMes' | transloco }}</h2>
          @if (d.porMes.length === 0) {
            <p class="texto-suave">{{ 'comisionesAsesor.vacio' | transloco }}</p>
          } @else {
            <div class="tabla-contenedor">
              <table class="tabla">
                <thead>
                  <tr>
                    <th>{{ 'comisionesAsesor.periodo' | transloco }}</th>
                    <th>{{ 'comisionesAsesor.ordenes' | transloco }}</th>
                    <th>{{ 'comisionesAsesor.paraUsted' | transloco }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (m of d.porMes; track m.periodo) {
                    <tr>
                      <td>{{ m.periodo }}</td>
                      <td>{{ m.ordenes }}</td>
                      <td>{{ +m.parteComisionista | dinero }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      </div>

      <section class="tarjeta" audRevelar>
        <h2>{{ 'comisionesAsesor.detalle' | transloco }}</h2>
        @if (d.ordenes.length === 0) {
          <p class="texto-suave">{{ 'comisionesAsesor.vacio' | transloco }}</p>
        } @else {
          <div class="tabla-contenedor">
            <table class="tabla">
              <thead>
                <tr>
                  <th>{{ 'comisionesAsesor.fecha' | transloco }}</th>
                  <th>{{ 'asesoria.cliente' | transloco }}</th>
                  <th>{{ 'comisionesAsesor.orden' | transloco }}</th>
                  <th>{{ 'asesoria.origen' | transloco }}</th>
                  <th>{{ 'comisionesAsesor.comision' | transloco }}</th>
                  <th>{{ 'comisionesAsesor.paraUsted' | transloco }}</th>
                  <th>{{ 'asesoria.estado' | transloco }}</th>
                </tr>
              </thead>
              <tbody>
                @for (o of d.ordenes; track o.ordenId) {
                  <tr [attr.data-orden]="o.ordenId">
                    <td>{{ o.firmadaEn | fecha: 'short' }}</td>
                    <td>{{ o.clienteNombre ?? ('asesoria.cliente' | transloco) }}</td>
                    <td>
                      {{
                        (o.lado === 'COMPRA' ? 'revisionAsesor.compra' : 'revisionAsesor.venta')
                          | transloco
                      }}
                      {{ o.cantidad }} {{ o.ticker }}
                    </td>
                    <td>{{ 'asesoria.origenes.' + o.origen | transloco }}</td>
                    <td>{{ o.comision ? (+o.comision.total | dinero) : '—' }}</td>
                    <td>{{ o.comision ? (+o.comision.parteComisionista | dinero) : '—' }}</td>
                    <td>{{ 'comisionesAsesor.liquidacion.' + o.liquidacion | transloco }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    } @else if (!error()) {
      <p class="texto-suave" role="status">{{ 'asesoria.cargando' | transloco }}</p>
    }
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
    .filtros {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 16px;
    }
    .filtros aud-campo {
      min-width: 180px;
    }
    .resumen {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
    }
    .resumen .tarjeta {
      display: grid;
      gap: 4px;
    }
    .resumen strong {
      font-size: 1.4rem;
    }
    .nota {
      margin: 8px 0 16px;
      font-size: 0.8125rem;
    }
    .columnas {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 14px;
      margin-bottom: 14px;
    }
    h2 {
      margin: 0 0 12px;
    }
    .tabla-contenedor {
      overflow-x: auto;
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
  `,
})
export class ComisionesComisionistaPagina {
  private readonly api = inject(AsesoriaApi);
  private readonly transloco = inject(TranslocoService);
  private readonly idioma = inject(Idioma);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly desde = signal(inicioDeMes());
  protected readonly hasta = signal('');
  protected readonly datos = signal<ComisionesComisionista | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly generandoPdf = signal(false);
  protected readonly avisoPdf = signal<{ clave: string; error: boolean } | null>(null);

  constructor() {
    this.cargar();
  }

  protected cargar(): void {
    this.error.set(null);
    this.api.comisiones({ desde: this.desde(), hasta: this.hasta() }).subscribe({
      next: (d) => this.datos.set(d),
      error: (e: unknown) => {
        this.datos.set(null);
        this.error.set(errorAsesoria(e).mensaje);
      },
    });
  }

  protected descargar(): void {
    const d = this.datos();
    if (!d) {
      return;
    }
    const encabezados = COLUMNAS_CSV.map((c) =>
      this.transloco.translate(`comisionesAsesor.columnasCsv.${c}`),
    );
    const blob = new Blob([comisionesCsv(d, encabezados)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `comisiones-${d.desde ?? 'inicio'}-${d.hasta ?? 'hoy'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  /**
   * Reporte del comisionista en PDF (HU-56, UI-COM-06), con el mismo enfoque del informe
   * del inversionista: reutiliza el dato ya cargado si corresponde al periodo actual y
   * carga jsPDF bajo demanda.
   */
  protected async descargarPdf(): Promise<void> {
    if (this.generandoPdf()) {
      return;
    }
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
        actual && actual.desde === (desde || null) && actual.hasta === (hasta || null)
          ? actual
          : await firstValueFrom(
              this.api.comisiones({ desde, hasta }).pipe(takeUntilDestroyed(this.destroyRef)),
            );
      if (this.destroyRef.destroyed) {
        return;
      }
      const { generarComisionesPdf, tieneDatosComisiones } = await import('./comisiones-pdf');
      if (!tieneDatosComisiones(datos)) {
        this.avisoPdf.set({ clave: 'comisionesAsesor.pdfVacio', error: false });
        return;
      }
      const archivo = await generarComisionesPdf(datos, locale, (clave) =>
        this.transloco.translate(clave, {}, lengua),
      );
      if (this.destroyRef.destroyed) {
        return;
      }
      const url = URL.createObjectURL(archivo.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = archivo.nombre;
      a.click();
      URL.revokeObjectURL(url);
      this.avisoPdf.set({ clave: 'comisionesAsesor.pdfListo', error: false });
    } catch {
      if (!this.destroyRef.destroyed) {
        this.avisoPdf.set({ clave: 'comisionesAsesor.pdfError', error: true });
      }
    } finally {
      this.generandoPdf.set(false);
    }
  }
}
