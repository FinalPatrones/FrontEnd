import { Component, input, model } from '@angular/core';
import { ESTILOS_CONTROL } from './estilos';
import { nuevoId } from './ids';

/** CMP-22 · Texto de varias líneas con contador de caracteres. */
@Component({
  selector: 'aud-area-texto',
  // El id es del control interno: el anfitrión no lo repite (ids duplicados).
  host: { '[attr.id]': 'null' },
  template: `
    <div
      class="control area"
      [class.control--invalido]="invalido()"
      [class.control--deshabilitado]="deshabilitado()"
    >
      <textarea
        #entrada
        [id]="id()"
        [attr.name]="id()"
        [rows]="filas()"
        [value]="valor()"
        [attr.placeholder]="placeholder()"
        [attr.maxlength]="maximo()"
        [attr.aria-invalid]="invalido() || null"
        [attr.aria-describedby]="descritoPor()"
        [attr.aria-required]="requerido() || null"
        [disabled]="deshabilitado()"
        (input)="valor.set(entrada.value)"
      ></textarea>
    </div>
    @if (maximo()) {
      <span class="contador" [class.contador--corto]="valor().trim().length < minimo()">
        {{ valor().trim().length }}/{{ maximo() }}
        @if (minimo() > 0) {
          · {{ minimoTexto() }}
        }
      </span>
    }
  `,
  styles: [
    ESTILOS_CONTROL,
    `
      .area {
        align-items: stretch;
        padding: 0 12px;
      }
      textarea {
        resize: vertical;
        min-height: 72px;
      }
      .contador {
        display: block;
        margin-top: 4px;
        color: var(--texto-suave);
        font-size: 0.75rem;
        text-align: right;
        font-variant-numeric: tabular-nums;
      }
      .contador--corto {
        color: var(--aviso);
      }
    `,
  ],
})
export class AreaTexto {
  readonly valor = model('');
  readonly id = input(nuevoId('aud-area'));
  readonly filas = input(3);
  readonly placeholder = input<string | null>(null);
  readonly maximo = input<number | null>(null);
  /** Mínimo recomendado (solo pinta el contador; la validación es de quien lo usa). */
  readonly minimo = input(0);
  /** Texto del mínimo ya traducido, p. ej. "mínimo 5". */
  readonly minimoTexto = input('');
  readonly invalido = input(false);
  readonly requerido = input(false);
  readonly deshabilitado = input(false);
  readonly descritoPor = input<string | null>(null);
}
