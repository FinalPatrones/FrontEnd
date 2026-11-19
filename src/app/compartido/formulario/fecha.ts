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
import { TranslocoPipe } from '@jsverse/transloco';
import { Idioma } from '../../core/idioma';
import { ESTILOS_CONTROL } from './estilos';
import { Flotante } from './flotante';
import { nuevoId } from './ids';

/** AAAA-MM-DD de una fecha local. */
export function aIsoDia(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Fecha local a partir de AAAA-MM-DD; null si no es válida. */
export function deIsoDia(valor: string | null | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor ?? '');
  if (!m) {
    return null;
  }
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return aIsoDia(d) === valor ? d : null;
}

interface Dia {
  iso: string;
  numero: number;
  delMes: boolean;
  hoy: boolean;
  fuera: boolean;
}

/**
 * CMP-26 · Selector de fecha (AAAA-MM-DD) con calendario propio en el idioma activo, en
 * lugar del control nativo que cambia según el navegador. Flechas mueven el día,
 * RePág/AvPág el mes, Inicio/Fin la semana, Enter elige y Escape cierra; `min` y `max`
 * deshabilitan lo que queda fuera.
 */
@Component({
  selector: 'aud-fecha',
  imports: [Flotante, TranslocoPipe],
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
        aria-haspopup="dialog"
        [attr.aria-expanded]="abierto()"
        [attr.aria-invalid]="invalido() || null"
        [attr.aria-describedby]="descritoPor()"
        [attr.aria-label]="etiquetaAccesible()"
        [disabled]="deshabilitado()"
        (click)="alternar()"
      >
        <span class="valor" [class.marcador]="!valor()">{{ texto() || placeholder() }}</span>
        <svg class="icono" viewBox="0 0 20 20" aria-hidden="true">
          <rect
            x="3"
            y="4.5"
            width="14"
            height="12"
            rx="2"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
          />
          <path d="M3 8.5h14M7 3v3M13 3v3" stroke="currentColor" stroke-width="1.6" />
        </svg>
      </button>
      @if (abierto()) {
        <div
          audFlotante
          class="emergente calendario"
          role="dialog"
          aria-modal="false"
          [attr.aria-label]="'formulario.elegirFecha' | transloco"
          (keydown)="tecla($event)"
        >
          <div class="cabecera">
            <button
              type="button"
              class="nav"
              (click)="moverMes(-1)"
              [attr.aria-label]="'formulario.mesAnterior' | transloco"
            >
              ‹
            </button>
            <strong aria-live="polite">{{ tituloMes() }}</strong>
            <button
              type="button"
              class="nav"
              (click)="moverMes(1)"
              [attr.aria-label]="'formulario.mesSiguiente' | transloco"
            >
              ›
            </button>
          </div>
          <table role="grid">
            <thead>
              <tr>
                @for (d of nombresDias(); track $index) {
                  <th scope="col" [attr.abbr]="d.largo">{{ d.corto }}</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (semana of semanas(); track $index) {
                <tr>
                  @for (d of semana; track d.iso) {
                    <td>
                      <button
                        type="button"
                        class="dia"
                        [class.dia--otro]="!d.delMes"
                        [class.dia--hoy]="d.hoy"
                        [class.dia--elegido]="d.iso === valor()"
                        [attr.data-dia]="d.iso"
                        [attr.aria-selected]="d.iso === valor()"
                        [attr.aria-current]="d.hoy ? 'date' : null"
                        [disabled]="d.fuera"
                        [tabindex]="d.iso === foco() ? 0 : -1"
                        (click)="elegir(d.iso)"
                      >
                        {{ d.numero }}
                      </button>
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
          <div class="pie">
            <button
              type="button"
              class="boton boton--texto"
              (click)="elegirHoy()"
              [disabled]="hoyFuera()"
            >
              {{ 'formulario.hoy' | transloco }}
            </button>
            @if (borrable() && valor()) {
              <button type="button" class="boton boton--texto" (click)="borrar()">
                {{ 'formulario.borrar' | transloco }}
              </button>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [
    ESTILOS_CONTROL,
    `
      .calendario {
        width: 296px;
        max-height: none;
        padding: 10px;
      }
      .cabecera {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 6px;
        text-transform: capitalize;
      }
      .nav {
        width: 32px;
        height: 32px;
        border: 0;
        border-radius: 8px;
        background: transparent;
        color: var(--texto);
        font-size: 1.25rem;
        cursor: pointer;
      }
      .nav:hover {
        background: var(--superficie-suave);
      }
      table {
        width: 100%;
        border-collapse: collapse;
      }
      th {
        padding: 4px 0;
        color: var(--texto-suave);
        font-size: 0.75rem;
        font-weight: 600;
        text-transform: capitalize;
      }
      td {
        padding: 1px;
        text-align: center;
      }
      .dia {
        width: 36px;
        height: 34px;
        border: 1px solid transparent;
        border-radius: 8px;
        background: transparent;
        color: var(--texto);
        font: inherit;
        font-variant-numeric: tabular-nums;
        cursor: pointer;
      }
      .dia:hover:not(:disabled) {
        background: var(--superficie-suave);
      }
      .dia:focus-visible {
        outline: 2px solid var(--primario);
        outline-offset: 1px;
      }
      .dia--otro {
        color: var(--texto-suave);
        opacity: 0.6;
      }
      .dia--hoy {
        border-color: var(--border-active);
      }
      .dia--elegido {
        background: var(--primario);
        color: var(--primario-texto);
        font-weight: 700;
      }
      .dia:disabled {
        opacity: 0.3;
        cursor: not-allowed;
      }
      .pie {
        display: flex;
        justify-content: space-between;
        margin-top: 6px;
      }
    `,
  ],
})
export class SelectorFecha {
  readonly valor = model('');
  readonly id = input(nuevoId('aud-fecha'));
  readonly min = input<string | null>(null);
  readonly max = input<string | null>(null);
  readonly placeholder = input('AAAA-MM-DD');
  readonly borrable = input(true);
  readonly invalido = input(false);
  readonly deshabilitado = input(false);
  readonly descritoPor = input<string | null>(null);
  readonly etiquetaAccesible = input<string | null>(null);

  private readonly idioma = inject(Idioma);
  private readonly anfitrion = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly boton = viewChild.required<ElementRef<HTMLButtonElement>>('boton');

  protected readonly abierto = signal(false);
  /** Día con el foco del teclado dentro del calendario. */
  protected readonly foco = signal(aIsoDia(new Date()));
  /** Primer día del mes que se ve. */
  private readonly mes = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));

  protected readonly texto = computed(() => {
    const d = deIsoDia(this.valor());
    return d
      ? new Intl.DateTimeFormat(this.idioma.locale(), { dateStyle: 'medium' }).format(d)
      : '';
  });

  protected readonly tituloMes = computed(() =>
    new Intl.DateTimeFormat(this.idioma.locale(), { month: 'long', year: 'numeric' }).format(
      this.mes(),
    ),
  );

  /** Lunes primero. */
  protected readonly nombresDias = computed(() => {
    const corto = new Intl.DateTimeFormat(this.idioma.locale(), { weekday: 'short' });
    const largo = new Intl.DateTimeFormat(this.idioma.locale(), { weekday: 'long' });
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(2024, 0, 1 + i); // 1-ene-2024 fue lunes
      return { corto: corto.format(d).replace('.', ''), largo: largo.format(d) };
    });
  });

  protected readonly semanas = computed<Dia[][]>(() => {
    const inicio = this.mes();
    const desfase = (inicio.getDay() + 6) % 7;
    const primero = new Date(inicio.getFullYear(), inicio.getMonth(), 1 - desfase);
    const hoy = aIsoDia(new Date());
    const dias: Dia[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(primero.getFullYear(), primero.getMonth(), primero.getDate() + i);
      const iso = aIsoDia(d);
      dias.push({
        iso,
        numero: d.getDate(),
        delMes: d.getMonth() === inicio.getMonth(),
        hoy: iso === hoy,
        fuera: this.fuera(iso),
      });
    }
    return Array.from({ length: 6 }, (_, s) => dias.slice(s * 7, s * 7 + 7));
  });

  protected readonly hoyFuera = computed(() => this.fuera(aIsoDia(new Date())));

  private fuera(iso: string): boolean {
    const min = this.min();
    const max = this.max();
    return (!!min && iso < min) || (!!max && iso > max);
  }

  protected alternar(): void {
    if (this.abierto()) {
      this.cerrar();
      return;
    }
    this.irA(this.diaInicial());
    this.abierto.set(true);
    this.enfocarDia();
  }

  /** El valor si es válido; si no, hoy; y si hoy queda fuera del rango, el mínimo o el máximo. */
  private diaInicial(): string {
    if (deIsoDia(this.valor()) && !this.fuera(this.valor())) {
      return this.valor();
    }
    const hoy = aIsoDia(new Date());
    if (!this.fuera(hoy)) {
      return hoy;
    }
    const min = this.min();
    return min && hoy < min ? min : (this.max() ?? hoy);
  }

  private cerrar(enfocar = false): void {
    this.abierto.set(false);
    if (enfocar) {
      this.boton().nativeElement.focus();
    }
  }

  protected moverMes(delta: number): void {
    const m = this.mes();
    this.mes.set(new Date(m.getFullYear(), m.getMonth() + delta, 1));
    const f = deIsoDia(this.foco()) ?? new Date();
    const ultimo = new Date(m.getFullYear(), m.getMonth() + delta + 1, 0).getDate();
    this.foco.set(
      aIsoDia(new Date(m.getFullYear(), m.getMonth() + delta, Math.min(f.getDate(), ultimo))),
    );
  }

  private irA(iso: string): void {
    const d = deIsoDia(iso) ?? new Date();
    this.foco.set(aIsoDia(d));
    this.mes.set(new Date(d.getFullYear(), d.getMonth(), 1));
  }

  protected elegir(iso: string): void {
    if (this.fuera(iso)) {
      return;
    }
    this.valor.set(iso);
    this.cerrar(true);
  }

  protected elegirHoy(): void {
    this.elegir(aIsoDia(new Date()));
  }

  protected borrar(): void {
    this.valor.set('');
    this.cerrar(true);
  }

  protected tecla(e: KeyboardEvent): void {
    const f = deIsoDia(this.foco()) ?? new Date();
    const mover = (dias: number) =>
      this.irA(aIsoDia(new Date(f.getFullYear(), f.getMonth(), f.getDate() + dias)));
    const pasos: Record<string, () => void> = {
      ArrowLeft: () => mover(-1),
      ArrowRight: () => mover(1),
      ArrowUp: () => mover(-7),
      ArrowDown: () => mover(7),
      Home: () => mover(-((f.getDay() + 6) % 7)),
      End: () => mover(6 - ((f.getDay() + 6) % 7)),
      PageUp: () => this.moverMes(-1),
      PageDown: () => this.moverMes(1),
    };
    if (pasos[e.key]) {
      e.preventDefault();
      pasos[e.key]();
      this.enfocarDia();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      this.cerrar(true);
    } else if (e.key === 'Enter' && (e.target as HTMLElement).classList.contains('dia')) {
      e.preventDefault();
      this.elegir(this.foco());
    }
  }

  /** Lleva el foco del teclado al día `foco()` cuando el calendario ya se pintó. */
  private enfocarDia(): void {
    queueMicrotask(() => {
      setTimeout(() => {
        const b = this.anfitrion.nativeElement.querySelector<HTMLButtonElement>(
          `[data-dia="${this.foco()}"]`,
        );
        b?.focus();
      });
    });
  }

  protected clicFuera(e: Event): void {
    if (this.abierto() && !this.anfitrion.nativeElement.contains(e.target as Node)) {
      this.cerrar();
    }
  }
}
