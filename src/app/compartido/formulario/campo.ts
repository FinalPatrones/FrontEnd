import { Component, input } from '@angular/core';

/**
 * CMP-20 · Campo de formulario: etiqueta, control (contenido), ayuda y error. El control
 * recibe el mismo `para` como id para que la etiqueta lo enfoque y el lector de
 * pantalla lea la ayuda o el error (`aria-describedby`: `{para}-ayuda` / `{para}-error`).
 *
 *   <aud-campo para="motivo" [etiqueta]="'x' | transloco" [error]="err()">
 *     <aud-texto id="motivo" [(valor)]="motivo" [invalido]="!!err()" />
 *   </aud-campo>
 */
@Component({
  selector: 'aud-campo',
  template: `
    @if (etiqueta()) {
      <label class="etiqueta-campo" [attr.for]="para()" [id]="para() + '-etiqueta'">
        {{ etiqueta() }}
        @if (requerido()) {
          <span class="requerido" aria-hidden="true">*</span>
        }
      </label>
    }
    <ng-content />
    @if (error()) {
      <p class="mensaje mensaje--error" [id]="para() + '-error'" role="alert">{{ error() }}</p>
    } @else if (ayuda()) {
      <p class="mensaje" [id]="para() + '-ayuda'">{{ ayuda() }}</p>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 6px;
      min-width: 0;
    }
    .etiqueta-campo {
      color: var(--texto-suave);
      font-size: 0.8125rem;
      font-weight: 600;
    }
    .requerido {
      color: var(--negativo);
      margin-left: 2px;
    }
    .mensaje {
      margin: 0;
      color: var(--texto-suave);
      font-size: 0.8125rem;
    }
    .mensaje--error {
      color: var(--negativo);
      font-weight: 600;
    }
  `,
})
export class Campo {
  /** Id del control que envuelve. */
  readonly para = input.required<string>();
  readonly etiqueta = input<string | null>(null);
  readonly ayuda = input<string | null>(null);
  readonly error = input<string | null>(null);
  readonly requerido = input(false);
}

/** `aria-describedby` del control según haya error o ayuda. */
export function descritoPor(id: string, error: boolean, ayuda: boolean): string | null {
  if (error) {
    return `${id}-error`;
  }
  return ayuda ? `${id}-ayuda` : null;
}
