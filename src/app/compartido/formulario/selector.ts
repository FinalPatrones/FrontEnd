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

/** Minúsculas y sin tildes, para buscar "colombia" en "Colombia" o "peru" en "Perú". */
function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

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
 * traducidas. Con `buscable`, la lista abre con un campo que filtra las opciones (sin
 * tildes ni mayúsculas) y las flechas y Enter siguen funcionando desde él.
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
          @if (buscable()) {
            <li class="buscar" role="presentation">
              <input
                #busqueda
                type="search"
                autocomplete="off"
                [attr.aria-label]="etiquetaBuscar()"
                [placeholder]="etiquetaBuscar()"
                [attr.aria-controls]="id() + '-lista'"
                [attr.aria-activedescendant]="activa() >= 0 ? id() + '-op-' + activa() : null"
                [value]="filtro()"
                (input)="filtrar(busqueda.value)"
                (keydown)="tecla($event)"
              />
            </li>
          }
          @for (o of visibles(); track o.valor; let i = $index) {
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
          } @empty {
            <li class="opcion sin" aria-disabled="true">—</li>
          }
        </ul>
      }
    </div>
  `,
  styles: [
    ESTILOS_CONTROL,
    `
      .emergente {
        list-style: none;
        margin: 0;
      }
      .buscar {
        position: sticky;
        top: -6px;
        padding: 0 0 6px;
        background: var(--emergente-fondo, #0f221c);
      }
      .buscar input {
        width: 100%;
        min-height: 34px;
        padding: 0 10px;
        border: 1px solid var(--border-default);
        border-radius: 8px;
        background: var(--control-fondo, rgb(8 21 18 / 55%));
        color: var(--texto);
        font: inherit;
      }
      .buscar input:focus-visible {
        outline: none;
        border-color: var(--border-active);
      }
      .sin {
        color: var(--texto-suave);
        cursor: default;
      }
    `,
  ],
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
  /** Campo de búsqueda arriba de la lista (listas largas como los países). */
  readonly buscable = input(false);
  readonly etiquetaBuscar = input('Buscar…');

  protected readonly abierto = signal(false);
  protected readonly filtro = signal('');
  /** Opciones que coinciden con la búsqueda (sin tildes ni mayúsculas). */
  protected readonly visibles = computed(() => {
    const q = normalizar(this.filtro().trim());
    return q
      ? this.opciones().filter((o) =>
          normalizar(`${o.etiqueta} ${o.descripcion ?? ''}`).includes(q),
        )
      : this.opciones();
  });
  private readonly busqueda = viewChild<ElementRef<HTMLInputElement>>('busqueda');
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
    this.filtro.set('');
    const i = this.opciones().findIndex((o) => o.valor === this.valor());
    this.activa.set(i >= 0 ? i : this.siguienteHabilitada(-1, 1));
    this.abierto.set(true);
    if (this.buscable()) {
      setTimeout(() => this.busqueda()?.nativeElement.focus());
    }
  }

  protected filtrar(texto: string): void {
    this.filtro.set(texto);
    this.activa.set(this.siguienteHabilitada(-1, 1));
  }

  private cerrar(enfocar = false): void {
    this.abierto.set(false);
    this.filtro.set('');
    if (enfocar) {
      this.boton().nativeElement.focus();
    }
  }

  protected elegir(i: number): void {
    const o = this.visibles()[i];
    if (!o || o.deshabilitada) {
      return;
    }
    this.valor.set(o.valor);
    this.cerrar(true);
  }

  protected tecla(e: KeyboardEvent): void {
    const n = this.visibles().length;
    if (n === 0 && e.key !== 'Escape') {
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
        if (e.key === ' ' && e.target instanceof HTMLInputElement) {
          return; // espacio dentro de la búsqueda
        }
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
    const lista = this.visibles();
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
