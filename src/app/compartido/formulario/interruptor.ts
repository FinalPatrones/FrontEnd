import { Component, input, model, output } from '@angular/core';
import { nuevoId } from './ids';

/** CMP-25 · Interruptor de encendido y apagado (`role="switch"`). */
@Component({
  selector: 'aud-interruptor',
  // El id es del control interno: el anfitrión no lo repite (ids duplicados).
  host: { '[attr.id]': 'null' },
  template: `
    <button
      type="button"
      role="switch"
      class="interruptor"
      [id]="id()"
      [attr.aria-checked]="encendido()"
      [attr.aria-label]="etiquetaAccesible()"
      [disabled]="deshabilitado()"
      (click)="alternar()"
    >
      <span class="riel" aria-hidden="true"><span class="perilla"></span></span>
      <span class="texto"><ng-content /></span>
    </button>
  `,
  styles: `
    .interruptor {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
    .interruptor:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .riel {
      position: relative;
      width: 38px;
      height: 22px;
      border-radius: 999px;
      border: 1px solid var(--border-default);
      background: var(--control-fondo, rgb(8 21 18 / 55%));
      transition: background 160ms ease;
    }
    .perilla {
      position: absolute;
      top: 2px;
      left: 2px;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: var(--texto-suave);
      transition:
        transform 160ms ease,
        background 160ms ease;
    }
    [aria-checked='true'] .riel {
      background: var(--primario);
      border-color: var(--primario);
    }
    [aria-checked='true'] .perilla {
      transform: translateX(16px);
      background: var(--primario-texto);
    }
    .interruptor:focus-visible .riel {
      outline: 2px solid var(--primario);
      outline-offset: 2px;
    }
    .texto:empty {
      display: none;
    }
  `,
})
export class Interruptor {
  readonly encendido = model(false);
  readonly id = input(nuevoId('aud-interruptor'));
  readonly deshabilitado = input(false);
  readonly etiquetaAccesible = input<string | null>(null);
  readonly cambio = output<boolean>();

  protected alternar(): void {
    const nuevo = !this.encendido();
    this.encendido.set(nuevo);
    this.cambio.emit(nuevo);
  }
}
