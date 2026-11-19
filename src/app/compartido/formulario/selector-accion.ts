import { DecimalPipe } from '@angular/common';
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

/** Acción que se puede elegir: ticker, empresa y, si se conoce, su precio. */
export interface OpcionAccion {
  ticker: string;
  empresa: string;
  precio?: number | null;
  /** Texto corto a la derecha (p. ej. "Promedio 1M: 182,40"). */
  detalle?: string | null;
}

/** Cuántas opciones se muestran a la vez. */
const MAXIMO_VISIBLE = 50;

/**
 * CMP-28 · Selector de acción con búsqueda (combobox de WAI-ARIA con lista filtrada).
 * Se escribe el ticker o parte del nombre de la empresa y se elige de la lista; solo
 * acepta acciones del catálogo, así no hay símbolos mal escritos. Flechas, Enter y
 * Escape; la lista sale en la capa superior (Flotante).
 */
@Component({
  selector: 'aud-selector-accion',
  imports: [DecimalPipe, Flotante],
  host: { '[attr.id]': 'null', '(document:click)': 'clicFuera($event)' },
  template: `
    <div class="contenedor">
      <div
        class="control"
        [class.control--abierto]="abierto()"
        [class.control--invalido]="invalido()"
        [class.control--deshabilitado]="deshabilitado()"
      >
        <svg class="icono" viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" stroke-width="1.6" />
          <path d="M13.2 13.2L17 17" stroke="currentColor" stroke-width="1.6" />
        </svg>
        <input
          #entrada
          [id]="id()"
          autocomplete="off"
          role="combobox"
          aria-autocomplete="list"
          [attr.aria-expanded]="abierto()"
          [attr.aria-controls]="id() + '-lista'"
          [attr.aria-activedescendant]="
            abierto() && activa() >= 0 ? id() + '-op-' + activa() : null
          "
          [attr.aria-invalid]="invalido() || null"
          [attr.aria-describedby]="descritoPor()"
          [attr.aria-label]="etiquetaAccesible()"
          [placeholder]="placeholder()"
          [value]="texto()"
          [disabled]="deshabilitado()"
          (focus)="abrir()"
          (click)="abrir()"
          (input)="escribir(entrada.value)"
          (keydown)="tecla($event)"
        />
        @if (elegida(); as e) {
          <span class="elegida">{{ e.empresa }}</span>
        }
      </div>
      @if (abierto() && !deshabilitado()) {
        <ul
          audFlotante
          class="emergente"
          role="listbox"
          [id]="id() + '-lista'"
          [attr.aria-labelledby]="id()"
        >
          @for (o of filtradas(); track o.ticker; let i = $index) {
            <li
              class="opcion fila"
              role="option"
              [id]="id() + '-op-' + i"
              [class.opcion--activa]="i === activa()"
              [class.opcion--elegida]="o.ticker === valor()"
              [attr.aria-selected]="o.ticker === valor()"
              tabindex="-1"
              (mousedown)="$event.preventDefault()"
              (mouseenter)="activa.set(i)"
              (click)="elegir(o)"
              (keydown.enter)="elegir(o)"
            >
              <span class="ticker">{{ o.ticker }}</span>
              <span class="empresa">{{ o.empresa }}</span>
              <span class="derecha">
                @if (o.precio !== null && o.precio !== undefined) {
                  <span class="precio">{{ o.precio | number: '1.2-2' }}</span>
                }
                @if (o.detalle) {
                  <small>{{ o.detalle }}</small>
                }
              </span>
            </li>
          } @empty {
            <li class="opcion sin" aria-disabled="true">{{ sinResultados() }}</li>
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
        max-height: 320px;
      }
      .fila {
        display: grid;
        grid-template-columns: 64px 1fr auto;
        align-items: center;
        gap: 10px;
      }
      .ticker {
        font-weight: 700;
      }
      .empresa {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--texto-suave);
      }
      .derecha {
        display: grid;
        justify-items: end;
        font-variant-numeric: tabular-nums;
      }
      .elegida {
        max-width: 45%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--texto-suave);
        font-size: 0.85rem;
      }
      .sin {
        cursor: default;
        color: var(--texto-suave);
      }
    `,
  ],
})
export class SelectorAccion {
  /** Ticker elegido ('' sin elección). */
  readonly valor = model('');
  readonly opciones = input.required<OpcionAccion[]>();
  readonly id = input(nuevoId('aud-accion'));
  readonly placeholder = input('');
  readonly sinResultados = input('—');
  readonly invalido = input(false);
  readonly deshabilitado = input(false);
  readonly descritoPor = input<string | null>(null);
  readonly etiquetaAccesible = input<string | null>(null);

  private readonly anfitrion = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly entrada = viewChild.required<ElementRef<HTMLInputElement>>('entrada');

  protected readonly abierto = signal(false);
  protected readonly activa = signal(-1);
  /** Lo que se escribe para buscar; null = se muestra el ticker elegido. */
  private readonly busqueda = signal<string | null>(null);

  protected readonly elegida = computed(
    () => this.opciones().find((o) => o.ticker === this.valor()) ?? null,
  );
  protected readonly texto = computed(() => this.busqueda() ?? this.valor());
  protected readonly filtradas = computed(() => {
    const q = (this.busqueda() ?? '').trim().toLowerCase();
    const lista = q
      ? this.opciones().filter(
          (o) => o.ticker.toLowerCase().includes(q) || o.empresa.toLowerCase().includes(q),
        )
      : this.opciones();
    // Primero los tickers que empiezan por lo escrito.
    return [...lista]
      .sort(
        (a, b) =>
          Number(!a.ticker.toLowerCase().startsWith(q)) -
            Number(!b.ticker.toLowerCase().startsWith(q)) || a.ticker.localeCompare(b.ticker),
      )
      .slice(0, MAXIMO_VISIBLE);
  });

  protected abrir(): void {
    if (this.abierto()) {
      return;
    }
    const i = this.filtradas().findIndex((o) => o.ticker === this.valor());
    this.activa.set(i >= 0 ? i : 0);
    this.abierto.set(true);
  }

  private cerrar(): void {
    this.abierto.set(false);
    this.busqueda.set(null);
  }

  protected escribir(texto: string): void {
    this.busqueda.set(texto);
    this.activa.set(0);
    this.abierto.set(true);
  }

  protected elegir(o: OpcionAccion): void {
    this.valor.set(o.ticker);
    this.cerrar();
    this.entrada().nativeElement.focus();
  }

  protected tecla(e: KeyboardEvent): void {
    const n = this.filtradas().length;
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        e.preventDefault();
        if (!this.abierto()) {
          this.abrir();
          return;
        }
        if (n > 0) {
          const paso = e.key === 'ArrowDown' ? 1 : -1;
          this.activa.set((this.activa() + paso + n) % n);
        }
        return;
      case 'Enter':
        if (this.abierto() && n > 0) {
          e.preventDefault();
          this.elegir(this.filtradas()[Math.max(0, this.activa())]);
        }
        return;
      case 'Escape':
        if (this.abierto()) {
          e.preventDefault();
          this.cerrar();
        }
        return;
      case 'Tab':
        this.cerrar();
        return;
    }
  }

  protected clicFuera(e: Event): void {
    if (this.abierto() && !this.anfitrion.nativeElement.contains(e.target as Node)) {
      this.cerrar();
    }
  }
}
