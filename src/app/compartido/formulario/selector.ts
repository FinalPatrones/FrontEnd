import {
  Component,
  ElementRef,
  computed,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { ESTILOS_CONTROL } from './estilos';
import { Flotante } from './flotante';
import { nuevoId } from './ids';

export interface OpcionSelector<T> {
  valor: T;
  etiqueta: string;
  descripcion?: string;
  deshabilitada?: boolean;
}

/**
 * CMP-23 · Lista desplegable (patrón combobox de solo selección de WAI-ARIA): botón con
 * el valor elegido y una lista emergente. Flechas, Inicio/Fin, Enter o espacio para
 * elegir, Escape para cerrar; clic fuera también cierra. Las etiquetas llegan
 * traducidas.
 */
@Component({
  imports: [Flotante],
  selector: 'aud-selector',
  host: { '[attr.id]': 'null', '(document:click)': 'clicFuera($event)' },
  template: `
    <div class="contenedor">
      <button
        #boton
        type="button"
        class="control disparador"
        [class.control--abierto]="abierto()"
        [class.control--invalido]="invalido()"
        [class.control--deshabilitado]="deshabilitado()"
        [id]="id()"
        role="combobox"
        aria-haspopup="listbox"
        [attr.aria-expanded]="abierto()"
        [attr.aria-controls]="id() + '-lista'"
        [attr.aria-activedescendant]="abierto() && activa() >= 0 ? id() + '-op-' + activa() : null"
        [attr.aria-invalid]="invalido() || null"
        [attr.aria-describedby]="descritoPor()"
        [attr.aria-label]="etiquetaAccesible()"
        [disabled]="deshabilitado()"
        (click)="alternar()"
        (keydown)="tecla($event)"
      >
        <span class="valor" [class.marcador]="!elegida()">
          {{ elegida()?.etiqueta ?? placeholder() }}
        </span>
        <svg class="icono" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.8" />
        </svg>
      </button>
      @if (abierto()) {
        <ul
          audFlotante
          class="emergente"
          role="listbox"
          [id]="id() + '-lista'"
          [attr.aria-labelledby]="id()"
        >
          @for (o of opciones(); track o.valor; let i = $index) {
            <li
              class="opcion"
              role="option"
              [id]="id() + '-op-' + i"
              [class.opcion--activa]="i === activa()"
              [class.opcion--elegida]="o.valor === valor()"
              [attr.aria-selected]="o.valor === valor()"
              [attr.aria-disabled]="o.deshabilitada || null"
              tabindex="-1"
              (mouseenter)="activa.set(i)"
              (click)="elegir(i)"
              (keydown.enter)="elegir(i)"
            >
              {{ o.etiqueta }}
              @if (o.descripcion) {
                <small>{{ o.descripcion }}</small>
              }
            </li>
          }
        </ul>
      }
    </div>
  `,
  styles: [ESTILOS_CONTROL, '.emergente { list-style: none; margin: 0; }'],
})
export class Selector<T extends string | number> {
  readonly valor = model<T | null>(null);
  readonly opciones = input.required<OpcionSelector<T>[]>();
  readonly id = input(nuevoId('aud-selector'));
  readonly placeholder = input('—');
  readonly invalido = input(false);
  readonly deshabilitado = input(false);
  readonly descritoPor = input<string | null>(null);
  readonly etiquetaAccesible = input<string | null>(null);

  protected readonly abierto = signal(false);
  protected readonly activa = signal(-1);
  protected readonly elegida = computed(
    () => this.opciones().find((o) => o.valor === this.valor()) ?? null,
  );

  private readonly anfitrion = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly boton = viewChild.required<ElementRef<HTMLButtonElement>>('boton');

  protected alternar(): void {
    if (this.abierto()) {
      this.cerrar();
    } else {
      this.abrir();
    }
  }

  private abrir(): void {
    const i = this.opciones().findIndex((o) => o.valor === this.valor());
    this.activa.set(i >= 0 ? i : this.siguienteHabilitada(-1, 1));
    this.abierto.set(true);
  }

  private cerrar(enfocar = false): void {
    this.abierto.set(false);
    if (enfocar) {
      this.boton().nativeElement.focus();
    }
  }

  protected elegir(i: number): void {
    const o = this.opciones()[i];
    if (!o || o.deshabilitada) {
      return;
    }
    this.valor.set(o.valor);
    this.cerrar(true);
  }

  protected tecla(e: KeyboardEvent): void {
    const n = this.opciones().length;
    if (n === 0) {
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        e.preventDefault();
        if (!this.abierto()) {
          this.abrir();
          return;
        }
        this.activa.set(this.siguienteHabilitada(this.activa(), e.key === 'ArrowDown' ? 1 : -1));
        return;
      }
      case 'Home':
      case 'End':
        if (this.abierto()) {
          e.preventDefault();
          this.activa.set(
            e.key === 'Home' ? this.siguienteHabilitada(-1, 1) : this.siguienteHabilitada(n, -1),
          );
        }
        return;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (this.abierto()) {
          this.elegir(this.activa());
        } else {
          this.abrir();
        }
        return;
      case 'Escape':
      case 'Tab':
        if (this.abierto()) {
          if (e.key === 'Escape') {
            e.preventDefault();
          }
          this.cerrar(e.key === 'Escape');
        }
        return;
    }
  }

  private siguienteHabilitada(desde: number, paso: 1 | -1): number {
    const lista = this.opciones();
    for (let i = desde + paso; i >= 0 && i < lista.length; i += paso) {
      if (!lista[i].deshabilitada) {
        return i;
      }
    }
    return desde >= 0 && desde < lista.length ? desde : -1;
  }

  protected clicFuera(e: Event): void {
    if (this.abierto() && !this.anfitrion.nativeElement.contains(e.target as Node)) {
      this.cerrar();
    }
  }
}
