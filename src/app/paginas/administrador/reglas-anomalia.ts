import { KeyValuePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { AnomaliasApi, ReglaAnomalia, camposConError } from '../../core/anomalias';

/** Copia editable de una regla. */
interface Borrador {
  activa: boolean;
  parametros: Record<string, number | boolean>;
}

/**
 * UI-ADM-09 · Reglas de anomalía (S6-07, AUD-173, RF-20): el administrador activa o
 * desactiva cada regla de ms09 y ajusta sus umbrales. Los campos salen del esquema que
 * publica ms09 (límites y descripción de cada parámetro), así que una regla nueva aparece
 * sin tocar esta pantalla.
 */
@Component({
  selector: 'aud-reglas-anomalia',
  imports: [Fecha, FormsModule, KeyValuePipe, Revelar, TranslocoPipe],
  template: `
    <div class="encabezado" audRevelar>
      <span class="etiqueta">UI-ADM-09</span>
      <h1>{{ 'reglas.titulo' | transloco }}</h1>
      <p class="texto-suave">{{ 'reglas.subtitulo' | transloco }}</p>
    </div>

    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ e | transloco }}</div>
    } @else if (reglas().length === 0) {
      <p class="texto-suave" role="status">{{ 'reglas.cargando' | transloco }}</p>
    }

    @for (r of reglas(); track r.codigo) {
      <form class="tarjeta regla" (ngSubmit)="guardar(r)" audRevelar>
        <div class="cabecera">
          <div>
            <h2>{{ r.nombre }}</h2>
            <p class="texto-suave">{{ r.descripcion }}</p>
            <p class="texto-suave eventos">
              {{ 'reglas.eventos' | transloco }}: {{ r.eventos.join(', ') }}
            </p>
          </div>
          <label class="interruptor">
            <input
              type="checkbox"
              [id]="r.codigo + '-activa'"
              [name]="r.codigo + '-activa'"
              [(ngModel)]="borradores[r.codigo].activa"
            />
            {{ (borradores[r.codigo].activa ? 'reglas.activa' : 'reglas.inactiva') | transloco }}
          </label>
        </div>

        <div class="parametros">
          @for (p of r.esquema | keyvalue; track p.key) {
            <div class="parametro">
              @if (esBooleano(p.value.defecto)) {
                <label class="casilla">
                  <input
                    type="checkbox"
                    [id]="r.codigo + '-' + p.key"
                    [name]="r.codigo + '-' + p.key"
                    [(ngModel)]="borradores[r.codigo].parametros[p.key]"
                  />
                  {{ 'reglas.parametro.' + p.key | transloco }}
                </label>
              } @else {
                <label>
                  {{ 'reglas.parametro.' + p.key | transloco }}
                  <input
                    type="number"
                    [id]="r.codigo + '-' + p.key"
                    [name]="r.codigo + '-' + p.key"
                    [min]="p.value.minimo"
                    [max]="p.value.maximo"
                    [step]="esEntero(p.value.defecto) && esEntero(p.value.minimo ?? 0) ? 1 : 0.1"
                    [(ngModel)]="borradores[r.codigo].parametros[p.key]"
                  />
                </label>
              }
              <small class="texto-suave">
                {{ p.value.descripcion }}
                @if (p.value.minimo !== null) {
                  ({{ p.value.minimo }}–{{ p.value.maximo }})
                }
              </small>
              @if (errores()[r.codigo]?.[p.key]; as msg) {
                <small class="error" role="alert">{{ msg }}</small>
              }
            </div>
          }
        </div>

        <div class="pie">
          @if (r.actualizadaEn) {
            <span class="texto-suave">
              {{ 'reglas.actualizada' | transloco }} {{ r.actualizadaEn | fecha: 'medium' }}
            </span>
          } @else {
            <span class="texto-suave">{{ 'reglas.porDefecto' | transloco }}</span>
          }
          @if (guardada() === r.codigo) {
            <span class="aviso aviso--exito" role="status">{{
              'reglas.guardada' | transloco
            }}</span>
          }
          <button class="boton boton--primario" type="submit" [disabled]="guardando() === r.codigo">
            {{ 'reglas.guardar' | transloco }}
          </button>
        </div>
      </form>
    }
  `,
  styles: `
    .encabezado h1 {
      margin: 4px 0;
    }
    .encabezado p {
      margin: 0 0 16px;
      max-width: 680px;
    }
    .regla {
      display: grid;
      gap: 14px;
      margin-bottom: 16px;
    }
    .cabecera {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }
    .cabecera h2 {
      margin: 0 0 4px;
    }
    .cabecera p {
      margin: 0;
    }
    .eventos {
      font-size: 0.8rem;
    }
    .interruptor {
      display: flex;
      gap: 8px;
      align-items: center;
      font-weight: 600;
    }
    .parametros {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px 16px;
    }
    .parametro {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .parametro label {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .parametro label.casilla {
      flex-direction: row;
      align-items: center;
      gap: 8px;
    }
    .error {
      color: var(--negativo);
    }
    .pie {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
  `,
})
export class ReglasAnomalia {
  private readonly api = inject(AnomaliasApi);

  protected readonly reglas = signal<ReglaAnomalia[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly guardando = signal<string | null>(null);
  protected readonly guardada = signal<string | null>(null);
  protected readonly errores = signal<Record<string, Record<string, string>>>({});
  protected borradores: Record<string, Borrador> = {};

  constructor() {
    this.api.reglas().subscribe({
      next: ({ reglas }) => {
        for (const r of reglas) {
          this.borradores[r.codigo] = { activa: r.activa, parametros: { ...r.parametros } };
        }
        this.reglas.set(reglas);
      },
      error: (e: unknown) =>
        this.error.set(
          e instanceof HttpErrorResponse && e.status === 403
            ? 'reglas.error.sinPermiso'
            : 'reglas.error.carga',
        ),
    });
  }

  protected guardar(r: ReglaAnomalia): void {
    const borrador = this.borradores[r.codigo];
    this.guardando.set(r.codigo);
    this.guardada.set(null);
    this.errores.update((e) => ({ ...e, [r.codigo]: {} }));
    this.api
      .configurar(r.codigo, { activa: borrador.activa, parametros: borrador.parametros })
      .subscribe({
        next: (actualizada) => {
          this.reglas.update((lista) =>
            lista.map((x) => (x.codigo === r.codigo ? actualizada : x)),
          );
          this.borradores[r.codigo] = {
            activa: actualizada.activa,
            parametros: { ...actualizada.parametros },
          };
          this.guardando.set(null);
          this.guardada.set(r.codigo);
        },
        error: (e: unknown) => {
          this.guardando.set(null);
          const campos = camposConError(e);
          if (campos) {
            this.errores.update((x) => ({ ...x, [r.codigo]: campos }));
          } else {
            this.error.set(
              e instanceof HttpErrorResponse && e.status === 403
                ? 'reglas.error.sinPermiso'
                : 'reglas.error.guardar',
            );
          }
        },
      });
  }

  protected esBooleano(v: unknown): boolean {
    return typeof v === 'boolean';
  }

  protected esEntero(v: unknown): boolean {
    return Number.isInteger(v);
  }
}
