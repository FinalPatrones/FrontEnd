import { Component, ElementRef, inject, signal, viewChild, viewChildren } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { CodigoIdioma, IDIOMAS, Idioma } from '../core/idioma';

/**
 * Selector de idioma: un globo con el código activo ("ES") que abre un menú con
 * "Español" y "English", cada uno escrito en su propio idioma. Va en la barra
 * superior y en el header público; en celular solo se ve el globo.
 */
@Component({
  selector: 'aud-selector-idioma',
  imports: [TranslocoPipe],
  host: {
    '(document:click)': 'alClicFuera($event)',
    '(keydown.escape)': 'cerrar(true)',
  },
  template: `
    <button
      #disparador
      class="boton boton--texto disparador"
      type="button"
      aria-haspopup="menu"
      [attr.aria-expanded]="abierto()"
      [attr.aria-label]="
        ('idioma.etiqueta' | transloco) + ': ' + ('idioma.' + idioma.actual() | transloco)
      "
      (click)="alternar()"
      (keydown.arrowDown)="abrir(); $event.preventDefault()"
    >
      <svg class="globo" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path
          d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"
        />
      </svg>
      <span class="codigo">{{ idioma.actual().toUpperCase() }}</span>
      <svg class="chevron" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </button>
    @if (abierto()) {
      <ul class="menu" role="menu" [attr.aria-label]="'idioma.etiqueta' | transloco">
        @for (i of idiomas; track i; let n = $index) {
          <li role="none">
            <button
              #opcion
              type="button"
              role="menuitemradio"
              [attr.aria-checked]="i === idioma.actual()"
              [attr.lang]="i"
              [class.activo]="i === idioma.actual()"
              (click)="elegir(i)"
              (keydown.arrowDown)="mover(n, 1, $event)"
              (keydown.arrowUp)="mover(n, -1, $event)"
            >
              <span>{{ nombres[i] }}</span>
              @if (i === idioma.actual()) {
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                  <path d="m5 12 5 5 9-10" />
                </svg>
              }
            </button>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: inline-flex;
    }
    .disparador {
      gap: 6px;
      padding: 0 10px;
      color: var(--texto-suave);
      font-size: 0.8rem;
      letter-spacing: 0.04em;
    }
    .disparador:hover,
    .disparador[aria-expanded='true'] {
      color: var(--texto);
    }
    svg {
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .chevron {
      transition: transform 160ms ease;
    }
    [aria-expanded='true'] .chevron {
      transform: rotate(180deg);
    }
    .menu {
      position: absolute;
      top: calc(100% + 8px);
      right: 0;
      z-index: 30;
      min-width: 150px;
      margin: 0;
      padding: 6px;
      list-style: none;
      background: rgb(16 37 31 / 88%);
      border: 1px solid var(--border-default);
      border-radius: 12px;
      box-shadow: 0 12px 32px rgb(0 0 0 / 45%);
      -webkit-backdrop-filter: blur(14px) saturate(140%);
      backdrop-filter: blur(14px) saturate(140%);
      animation: aparecer 120ms ease-out;
    }
    .menu button {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      width: 100%;
      padding: 8px 10px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--texto);
      font: inherit;
      font-size: 0.9rem;
      text-align: left;
      cursor: pointer;
    }
    .menu button:hover,
    .menu button:focus-visible {
      background: rgb(255 255 255 / 6%);
      outline: none;
    }
    .menu button.activo {
      color: var(--primario);
      font-weight: 600;
    }
    @keyframes aparecer {
      from {
        opacity: 0;
        transform: translateY(-4px);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .menu,
      .chevron {
        animation: none;
        transition: none;
      }
    }
    @media (max-width: 768px) {
      .codigo,
      .chevron {
        display: none;
      }
    }
  `,
})
export class SelectorIdioma {
  protected readonly idioma = inject(Idioma);
  private readonly elemento = inject(ElementRef<HTMLElement>);
  private readonly disparador = viewChild.required<ElementRef<HTMLButtonElement>>('disparador');
  private readonly opciones = viewChildren<ElementRef<HTMLButtonElement>>('opcion');

  protected readonly idiomas = IDIOMAS;
  /** Cada idioma con su nombre propio, sin traducir. */
  protected readonly nombres: Record<CodigoIdioma, string> = { es: 'Español', en: 'English' };
  protected readonly abierto = signal(false);

  protected alternar(): void {
    if (this.abierto()) {
      this.cerrar();
    } else {
      this.abrir();
    }
  }

  protected abrir(): void {
    this.abierto.set(true);
    // Foco en el idioma activo cuando el menú ya está en el DOM.
    queueMicrotask(() => {
      const activo = IDIOMAS.indexOf(this.idioma.actual());
      this.opciones()[activo]?.nativeElement.focus();
    });
  }

  protected cerrar(devolverFoco = false): void {
    if (!this.abierto()) {
      return;
    }
    this.abierto.set(false);
    if (devolverFoco) {
      this.disparador().nativeElement.focus();
    }
  }

  protected elegir(idioma: CodigoIdioma): void {
    this.idioma.cambiar(idioma);
    this.cerrar(true);
  }

  protected mover(indice: number, paso: number, evento: Event): void {
    evento.preventDefault();
    const total = this.opciones().length;
    this.opciones()[(indice + paso + total) % total]?.nativeElement.focus();
  }

  protected alClicFuera(evento: MouseEvent): void {
    if (!this.elemento.nativeElement.contains(evento.target as Node)) {
      this.cerrar();
    }
  }
}
