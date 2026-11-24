import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { Idioma } from '../../core/idioma';
import { DashboardJunta, ReportesApi, guardarArchivo } from '../../core/reportes';

/** Comparte la exportación PDF entre el dashboard y sus filtros de exportación. */
@Component({
  selector: 'aud-descargar-pdf-junta',
  imports: [TranslocoPipe],
  template: `
    <button
      class="boton"
      type="button"
      [disabled]="generando()"
      [attr.aria-busy]="generando()"
      (click)="descargar()"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M14 2H6v20h12V6zM14 2v5h5M12 10v8m-3-3 3 3 3-3" />
      </svg>
      {{ (generando() ? 'junta.exportando' : 'junta.descargarPdf') | transloco }}
    </button>
    @if (mensaje(); as m) {
      <div class="aviso" [class.aviso--error]="m.error" role="status" aria-live="polite">
        {{ m.clave | transloco }}
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      max-width: 100%;
    }
    svg {
      width: 18px;
      height: 18px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .aviso {
      max-width: 340px;
      margin-top: 8px;
    }
  `,
})
export class DescargarPdfJunta {
  readonly datos = input<DashboardJunta | null>(null);
  readonly trimestres = input(3);
  readonly sembrados = input(true);
  private readonly api = inject(ReportesApi);
  private readonly idioma = inject(Idioma);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly generando = signal(false);
  protected readonly mensaje = signal<{ clave: string; error: boolean } | null>(null);

  protected async descargar(): Promise<void> {
    if (this.generando()) return;
    this.generando.set(true);
    this.mensaje.set(null);
    // Capturar los filtros antes de cualquier operación asíncrona.
    const cantidad = this.trimestres();
    const sembrados = this.sembrados();
    const locale = this.idioma.locale();
    const lengua = this.transloco.getActiveLang();
    try {
      const datos =
        this.datos() ??
        (await firstValueFrom(
          this.api.dashboard(cantidad, sembrados).pipe(takeUntilDestroyed(this.destroyRef)),
        ));
      if (this.destroyRef.destroyed) return;
      if (!datos.trimestres.length) {
        this.mensaje.set({ clave: 'junta.pdfSinDatos', error: false });
        return;
      }
      const { generarInformePdf } = await import('./informe-pdf');
      const archivo = await generarInformePdf(datos, locale, (clave) =>
        this.transloco.translate(clave, {}, lengua),
      );
      if (this.destroyRef.destroyed) return;
      guardarArchivo(archivo.blob, archivo.nombre);
      this.mensaje.set({ clave: 'junta.pdfListo', error: false });
    } catch (e: unknown) {
      if (!this.destroyRef.destroyed)
        this.mensaje.set({
          clave:
            e instanceof HttpErrorResponse && e.status === 403
              ? 'junta.denegado'
              : 'junta.errorExportar',
          error: true,
        });
    } finally {
      this.generando.set(false);
    }
  }
}
