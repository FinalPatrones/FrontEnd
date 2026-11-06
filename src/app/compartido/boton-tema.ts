import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tema } from '../core/tema';

/** Botón de la barra superior para alternar entre el modo oscuro y el claro. */
@Component({
  selector: 'aud-boton-tema',
  imports: [TranslocoPipe],
  template: `
    <button
      class="boton boton--texto tema"
      type="button"
      [attr.aria-label]="(tema.esClaro() ? 'tema.oscuro' : 'tema.claro') | transloco"
      [attr.title]="(tema.esClaro() ? 'tema.oscuro' : 'tema.claro') | transloco"
      [attr.aria-pressed]="tema.esClaro()"
      (click)="tema.alternar()"
    >
      @if (tema.esClaro()) {
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      } @else {
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path
            d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
          />
        </svg>
      }
    </button>
  `,
  styles: `
    .tema {
      padding: 0 10px;
    }
    .tema svg {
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
export class BotonTema {
  protected readonly tema = inject(Tema);
}
