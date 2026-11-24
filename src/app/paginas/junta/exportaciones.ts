import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Revelar } from '../../compartido/efectos';
import { Interruptor, OpcionSelector, Selector } from '../../compartido/formulario';
import { ReportesApi, guardarArchivo, nombreArchivo } from '../../core/reportes';
import { DescargarPdfJunta } from './descargar-pdf';

/**
 * UI-JUN-02 · Exportaciones de la junta (escenario 9): descarga el dashboard ejecutivo en
 * CSV para Excel (ms10 `GET /reportes/junta/dashboard?formato=csv`), eligiendo cuántos
 * trimestres y si se incluyen los datos de demostración. El archivo trae la tabla de
 * indicadores por trimestre y el detalle por mercado, sector, grupo de usuarios e interés.
 */
@Component({
  selector: 'aud-exportaciones-junta',
  imports: [Interruptor, Revelar, RouterLink, Selector, TranslocoPipe, DescargarPdfJunta],
  template: `
    <span class="etiqueta">UI-JUN-02</span>
    <h1>{{ 'junta.exp.titulo' | transloco }}</h1>
    <p class="texto-suave">{{ 'junta.exp.subtitulo' | transloco }}</p>

    <section class="tarjeta formulario" audRevelar>
      <div class="campo">
        <span class="etiqueta" id="exp-trimestres">{{ 'junta.exp.trimestres' | transloco }}</span>
        <aud-selector
          [opciones]="opcionesTrimestres()"
          [valor]="trimestres()"
          (valorChange)="trimestres.set($event ?? 3)"
          descritoPor="exp-trimestres"
        />
      </div>
      <aud-interruptor [(encendido)]="sembrados">
        {{ 'junta.exp.sembrados' | transloco }}
      </aud-interruptor>
      <ul class="contenido texto-suave">
        <li>{{ 'junta.exp.incluye1' | transloco }}</li>
        <li>{{ 'junta.exp.incluye2' | transloco }}</li>
        <li>{{ 'junta.exp.incluye3' | transloco }}</li>
      </ul>
      <div class="acciones">
        <a class="boton" routerLink="/junta/dashboard">{{
          'junta.exp.verDashboard' | transloco
        }}</a>
        <button
          class="boton boton--primario"
          type="button"
          [disabled]="descargando()"
          (click)="descargar()"
        >
          {{ (descargando() ? 'junta.exportando' : 'junta.exp.descargar') | transloco }}
        </button>
        <aud-descargar-pdf-junta [trimestres]="trimestres()" [sembrados]="sembrados()" />
      </div>
      @if (mensaje(); as m) {
        <div
          class="aviso"
          [class.aviso--error]="m.error"
          [class.aviso--exito]="!m.error"
          role="status"
        >
          {{ m.texto | transloco: { nombre: m.nombre } }}
        </div>
      }
    </section>
  `,
  styles: `
    .formulario {
      display: grid;
      gap: 14px;
      max-width: 560px;
    }
    .campo {
      display: grid;
      gap: 6px;
      max-width: 260px;
    }
    .contenido {
      margin: 0;
      padding-left: 18px;
      font-size: 0.9rem;
    }
    .acciones {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
  `,
})
export class ExportacionesJunta {
  private readonly api = inject(ReportesApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly transloco = inject(TranslocoService);
  private readonly idioma = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly trimestres = signal(3);
  protected readonly sembrados = signal(true);
  protected readonly descargando = signal(false);
  protected readonly mensaje = signal<{ texto: string; nombre?: string; error: boolean } | null>(
    null,
  );
  protected readonly opcionesTrimestres = computed<OpcionSelector<number>[]>(() => {
    this.idioma();
    return [1, 2, 3, 4, 6, 8].map((n) => ({
      valor: n,
      etiqueta: this.transloco.translate('junta.exp.nTrimestres', { n }),
    }));
  });

  protected descargar(): void {
    this.descargando.set(true);
    this.mensaje.set(null);
    this.api
      .dashboardCsv(this.trimestres(), this.sembrados())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.descargando.set(false);
          const nombre = nombreArchivo(r.headers.get('Content-Disposition'), 'dashboard-junta.csv');
          guardarArchivo(r.body ?? new Blob(), nombre);
          this.mensaje.set({ texto: 'junta.exp.listo', nombre, error: false });
        },
        error: (e: unknown) => {
          this.descargando.set(false);
          const denegado = e instanceof HttpErrorResponse && e.status === 403;
          this.mensaje.set({
            texto: denegado ? 'junta.denegado' : 'junta.errorExportar',
            error: true,
          });
        },
      });
  }
}
