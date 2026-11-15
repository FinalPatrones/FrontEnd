import { Component, input, model, output } from '@angular/core';
import { nuevoId } from './ids';

/**
 * CMP-24 · Casilla de verificación con la casilla nativa (accesible) oculta detrás de
 * una caja con el estilo de la aplicación. El texto va como contenido.
 */
@Component({
  selector: 'aud-casilla',
  // El id es del control interno: el anfitrión no lo repite (ids duplicados).
  host: { '[attr.id]': 'null' },
  template: `
    <label class="casilla" [class.casilla--deshabilitada]="deshabilitado()">
      <input
        type="checkbox"
        [id]="id()"
        [checked]="marcado()"
        [indeterminate]="indeterminado()"
        [disabled]="deshabilitado()"
        [attr.aria-label]="etiquetaAccesible()"
        [attr.aria-describedby]="descritoPor()"
        (change)="cambiar($any($event.target).checked)"
      />
      <span class="caja" aria-hidden="true">
        <svg viewBox="0 0 16 16">
          @if (indeterminado()) {
            <path d="M4 8h8" />
          } @else {
            <path d="M3.5 8.5l3 3 6-7" />
          }
        </svg>
      </span>
      <span class="texto"><ng-content /></span>
    </label>
  `,
  styles: `
    :host {
      display: inline-block;
    }
    .casilla {
      position: relative;
      display: inline-flex;
      align-items: flex-start;
      gap: 10px;
      cursor: pointer;
      line-height: 1.35;
    }
    .casilla--deshabilitada {
      opacity: 0.55;
      cursor: not-allowed;
    }
    input {
      position: absolute;
      opacity: 0;
      width: 18px;
      height: 18px;
      margin: 0;
      cursor: inherit;
    }
    .caja {
      flex: none;
      display: grid;
      place-items: center;
      width: 18px;
      height: 18px;
      margin-top: 1px;
      border: 1.5px solid var(--border-default);
      border-radius: 5px;
      background: var(--control-fondo, rgb(8 21 18 / 55%));
      transition:
        background 140ms ease,
        border-color 140ms ease;
    }
    .caja svg {
      width: 14px;
      height: 14px;
      fill: none;
      stroke: var(--primario-texto);
      stroke-width: 2.2;
      stroke-linecap: round;
      stroke-linejoin: round;
      opacity: 0;
    }
    input:checked + .caja,
    input:indeterminate + .caja {
      background: var(--primario);
      border-color: var(--primario);
    }
    input:checked + .caja svg,
    input:indeterminate + .caja svg {
      opacity: 1;
    }
    input:focus-visible + .caja {
      outline: 2px solid var(--primario);
      outline-offset: 2px;
    }
    .texto:empty {
      display: none;
    }
  `,
})
export class Casilla {
  readonly marcado = model(false);
  readonly id = input(nuevoId('aud-casilla'));
  readonly indeterminado = input(false);
  readonly deshabilitado = input(false);
  readonly etiquetaAccesible = input<string | null>(null);
  readonly descritoPor = input<string | null>(null);
  /** Además de `marcadoChange`: el valor nuevo, cómodo para `(cambio)="guardar($event)"`. */
  readonly cambio = output<boolean>();

  protected cambiar(valor: boolean): void {
    this.marcado.set(valor);
    this.cambio.emit(valor);
  }
}
