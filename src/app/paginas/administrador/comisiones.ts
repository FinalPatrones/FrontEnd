import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { Revelar } from '../../compartido/efectos';
import { ComisionesApi, ParametrosComision, detalleError } from '../../core/trading';

/**
 * UI-ADM-04 · Parámetros de comisión (S4-03 · HU-36): porcentaje por mercado ('*' es el
 * valor por defecto) y división Acciones UD / comisionista. Los cambios rigen desde
 * ahora; las comisiones ya cobradas conservan su porcentaje (ms06).
 */
@Component({
  selector: 'aud-comisiones-admin',
  imports: [DatePipe, DecimalPipe, FormsModule, Revelar, TranslocoPipe],
  template: `
    <div class="encabezado" audRevelar>
      <h1>{{ 'comisionesAdmin.titulo' | transloco }}</h1>
      <p class="texto-suave">{{ 'comisionesAdmin.subtitulo' | transloco }}</p>
    </div>

    @if (parametros(); as p) {
      <div class="tabla-contenedor" audRevelar>
        <table class="tabla">
          <thead>
            <tr>
              <th>{{ 'comisionesAdmin.mercado' | transloco }}</th>
              <th class="num">{{ 'comisionesAdmin.porcentaje' | transloco }}</th>
              <th>{{ 'comisionesAdmin.vigente' | transloco }}</th>
            </tr>
          </thead>
          <tbody>
            @for (c of p.comisiones; track c.mercadoCodigo) {
              <tr>
                <td>
                  {{
                    c.mercadoCodigo === '*'
                      ? ('comisionesAdmin.porDefecto' | transloco)
                      : c.mercadoCodigo
                  }}
                </td>
                <td class="num">{{ c.porcentaje | number: '1.2-2' }} %</td>
                <td class="texto-suave">{{ c.vigenteDesde | date: 'medium' }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <p class="texto-suave" audRevelar>
        {{
          'comisionesAdmin.division'
            | transloco: { ud: p.pctAccionesUd, comisionista: p.pctComisionista }
        }}
      </p>
    }

    <section class="tarjeta formulario" audRevelar>
      <h2>{{ 'comisionesAdmin.cambiar' | transloco }}</h2>
      <label class="campo">
        <span class="etiqueta">{{ 'comisionesAdmin.mercadoCampo' | transloco }}</span>
        <input
          id="mercado"
          [ngModel]="mercado()"
          (ngModelChange)="mercado.set($event)"
          placeholder="*"
        />
      </label>
      <label class="campo">
        <span class="etiqueta">{{ 'comisionesAdmin.porcentajeCampo' | transloco }}</span>
        <input
          id="porcentaje"
          type="number"
          min="0"
          max="10"
          step="0.01"
          [ngModel]="porcentaje()"
          (ngModelChange)="porcentaje.set($event)"
        />
      </label>
      <label class="campo">
        <span class="etiqueta">{{ 'comisionesAdmin.udCampo' | transloco }}</span>
        <input
          id="ud"
          type="number"
          min="0"
          max="100"
          step="1"
          [ngModel]="pctUd()"
          (ngModelChange)="pctUd.set($event)"
        />
      </label>
      <button
        class="boton boton--primario"
        type="button"
        [disabled]="guardando()"
        (click)="guardar()"
      >
        {{ 'comisionesAdmin.guardar' | transloco }}
      </button>
      @if (mensaje()) {
        <div class="aviso aviso--exito" role="status">{{ mensaje() | transloco }}</div>
      }
      @if (error()) {
        <div class="aviso aviso--error" role="alert">{{ error() | transloco }}</div>
      }
    </section>
  `,
  styles: `
    .encabezado {
      margin-bottom: 16px;
    }
    .tabla-contenedor {
      overflow-x: auto;
      margin-bottom: 12px;
    }
    .num {
      text-align: right;
    }
    .formulario {
      display: grid;
      gap: 12px;
      max-width: 420px;
      margin-top: 20px;
    }
    .campo {
      display: grid;
      gap: 6px;
    }
  `,
})
export class ComisionesAdmin {
  private readonly api = inject(ComisionesApi);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly parametros = signal<ParametrosComision | null>(null);
  protected readonly mercado = signal('');
  protected readonly porcentaje = signal<number | null>(null);
  protected readonly pctUd = signal<number | null>(null);
  protected readonly guardando = signal(false);
  protected readonly mensaje = signal('');
  protected readonly error = signal('');

  constructor() {
    this.api
      .parametros()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (p) => this.parametros.set(p),
        error: (e: unknown) => this.error.set(detalleError(e) ?? 'comisionesAdmin.errorCarga'),
      });
  }

  /** PUT /api/admin/comisiones/parametros: los campos vacíos no cambian. */
  protected guardar(): void {
    this.guardando.set(true);
    this.mensaje.set('');
    this.error.set('');
    this.api
      .cambiar({
        mercadoCodigo: this.mercado().trim().toUpperCase() || '*',
        porcentaje: this.porcentaje(),
        pctAccionesUd: this.pctUd(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          this.guardando.set(false);
          this.parametros.set(p);
          this.mensaje.set('comisionesAdmin.guardado');
        },
        error: (e: unknown) => {
          this.guardando.set(false);
          this.error.set(detalleError(e) ?? 'comisionesAdmin.errorGuardar');
        },
      });
  }
}
