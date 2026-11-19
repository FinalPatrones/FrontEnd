import {
  Component,
  ElementRef,
  booleanAttribute,
  effect,
  input,
  model,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { nuevoId } from './ids';

/**
 * CMP-29 · Ventana modal sobre `<dialog>` (atrapa el foco y bloquea el fondo). Se abre y
 * se cierra con `[(abierto)]`; Escape, la X y el clic en el fondo la cierran. El pie va
 * en `<div pie>`.
 */
@Component({
  selector: 'aud-modal',
  // El id es del control interno: el anfitrión no lo repite (ids duplicados).
  host: { '[attr.id]': 'null' },
  imports: [TranslocoPipe],
  template: `
    <dialog
      #dialogo
      class="modal"
      [class.modal--ancho]="ancho()"
      [class.modal--lateral]="lateral()"
      [attr.aria-labelledby]="id() + '-titulo'"
      [attr.aria-describedby]="descripcion() ? id() + '-descripcion' : null"
      tabindex="-1"
      (cancel)="$event.preventDefault(); cerrar()"
      (click)="clicFondo($event)"
      (keydown.escape)="cerrar()"
    >
      <div class="contenido">
        <header>
          <div>
            <h2 [id]="id() + '-titulo'">{{ titulo() }}</h2>
            @if (descripcion()) {
              <p class="texto-suave" [id]="id() + '-descripcion'">{{ descripcion() }}</p>
            }
          </div>
          <button
            type="button"
            class="cerrar"
            [attr.aria-label]="'formulario.cerrar' | transloco"
            (click)="cerrar()"
          >
            ×
          </button>
        </header>
        <div class="cuerpo"><ng-content /></div>
        <footer><ng-content select="[pie]" /></footer>
      </div>
    </dialog>
  `,
  styles: `
    .modal {
      width: min(560px, calc(100vw - 32px));
      max-height: calc(100vh - 48px);
      padding: 0;
      border: 1px solid var(--border-default);
      border-radius: 18px;
      background: var(--emergente-fondo, #0f221c);
      color: var(--texto);
      box-shadow: 0 30px 80px rgb(0 0 0 / 45%);
    }
    .modal--ancho {
      width: min(760px, calc(100vw - 32px));
    }
    /* Panel lateral: ocupa el alto de la ventana pegado al borde derecho. */
    .modal--lateral {
      width: min(560px, 100vw);
      height: 100vh;
      max-height: 100vh;
      margin: 0 0 0 auto;
      border-radius: 18px 0 0 18px;
      border-right: 0;
    }
    .modal--lateral[open] {
      animation: deslizar 200ms ease-out;
    }
    @keyframes deslizar {
      from {
        transform: translateX(40px);
        opacity: 0;
      }
    }
    .modal::backdrop {
      background: rgb(4 10 8 / 65%);
      backdrop-filter: blur(3px);
    }
    .modal[open] {
      animation: entrar 160ms ease-out;
    }
    @keyframes entrar {
      from {
        opacity: 0;
        transform: translateY(8px) scale(0.98);
      }
    }
    .contenido {
      display: grid;
      gap: 16px;
      padding: 20px 22px;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
    }
    h2 {
      margin: 0;
      font-size: 1.15rem;
    }
    header p {
      margin: 4px 0 0;
      font-size: 0.875rem;
    }
    .cerrar {
      width: 32px;
      height: 32px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--texto-suave);
      font-size: 1.4rem;
      line-height: 1;
      cursor: pointer;
    }
    .cerrar:hover {
      background: var(--superficie-suave);
      color: var(--texto);
    }
    footer:empty {
      display: none;
    }
    footer {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      flex-wrap: wrap;
    }
    @media (prefers-reduced-motion: reduce) {
      .modal[open] {
        animation: none;
      }
    }
  `,
})
export class Modal {
  readonly abierto = model(false);
  readonly titulo = input.required<string>();
  readonly descripcion = input<string | null>(null);
  readonly ancho = input(false, { transform: booleanAttribute });
  /** Se abre como panel pegado al borde derecho (p. ej. el gráfico de una acción). */
  readonly lateral = input(false, { transform: booleanAttribute });
  readonly id = input(nuevoId('aud-modal'));

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  constructor() {
    effect(() => {
      const d = this.dialogo().nativeElement;
      if (this.abierto() && !d.open) {
        // jsdom no implementa showModal: en las pruebas basta con el atributo.
        if (typeof d.showModal === 'function') {
          d.showModal();
        } else {
          d.setAttribute('open', '');
        }
      } else if (!this.abierto() && d.open) {
        if (typeof d.close === 'function') {
          d.close();
        } else {
          d.removeAttribute('open');
        }
      }
    });
  }

  cerrar(): void {
    this.abierto.set(false);
  }

  /** El clic cae en el propio <dialog> solo fuera del contenido (el fondo). */
  protected clicFondo(e: MouseEvent): void {
    if (e.target === this.dialogo().nativeElement) {
      this.cerrar();
    }
  }
}
