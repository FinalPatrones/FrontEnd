import { Component, ElementRef, computed, inject, input, model, signal } from '@angular/core';
import { ESTILOS_CONTROL } from './estilos';
import { Flotante } from './flotante';
import { nuevoId } from './ids';

/** "9:5", "0930" o "09:30" → "09:30"; null si no es una hora válida. */
export function normalizarHora(texto: string): string | null {
  const limpio = texto.trim();
  const m = /^(\d{1,2}):?(\d{2})$/.exec(limpio) ?? /^(\d{1,2}):(\d{1})$/.exec(limpio);
  if (!m) {
    return null;
  }
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) {
    return null;
  }
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/**
 * CMP-27 · Hora (HH:MM, 24 h): se escribe o se elige de una lista cada `paso` minutos.
 * Lo escrito se normaliza al salir ("930" → "09:30"); una hora imposible queda marcada.
 */
@Component({
  imports: [Flotante],
  selector: 'aud-hora',
  host: { '[attr.id]': 'null', '(document:click)': 'clicFuera($event)' },
  template: `
    <div class="contenedor">
      <div
        class="control"
        [class.control--abierto]="abierto()"
        [class.control--invalido]="invalido() || malEscrita()"
        [class.control--deshabilitado]="deshabilitado()"
      >
        <input
          #entrada
          [id]="id()"
          [attr.name]="id()"
          inputmode="numeric"
          autocomplete="off"
          maxlength="5"
          placeholder="HH:MM"
          role="combobox"
          aria-autocomplete="list"
          [attr.aria-expanded]="abierto()"
          [attr.aria-controls]="id() + '-lista'"
          [attr.aria-invalid]="invalido() || malEscrita() || null"
          [attr.aria-describedby]="descritoPor()"
          [attr.aria-label]="etiquetaAccesible()"
          [value]="valor()"
          [disabled]="deshabilitado()"
          (focus)="abrir()"
          (input)="escribir(entrada.value)"
          (blur)="normalizar(entrada)"
          (keydown)="tecla($event, entrada)"
        />
        <svg class="icono" viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" stroke-width="1.6" />
          <path d="M10 6v4l3 2" fill="none" stroke="currentColor" stroke-width="1.6" />
        </svg>
      </div>
      @if (abierto() && !deshabilitado()) {
        <ul audFlotante class="emergente horas" role="listbox" [id]="id() + '-lista'">
          @for (h of horas(); track h; let i = $index) {
            <li
              class="opcion"
              role="option"
              [attr.data-hora]="h"
              [class.opcion--activa]="i === activa()"
              [class.opcion--elegida]="h === valor()"
              [attr.aria-selected]="h === valor()"
              tabindex="-1"
              (mousedown)="$event.preventDefault()"
              (click)="elegir(h, entrada)"
              (keydown.enter)="elegir(h, entrada)"
            >
              {{ h }}
            </li>
          }
        </ul>
      }
    </div>
  `,
  styles: [
    ESTILOS_CONTROL,
    `
      .horas {
        list-style: none;
        margin: 0;
        max-height: 220px;
        min-width: 120px;
      }
      .horas .opcion {
        font-variant-numeric: tabular-nums;
      }
      input {
        font-variant-numeric: tabular-nums;
      }
    `,
  ],
})
export class SelectorHora {
  readonly valor = model('');
  readonly id = input(nuevoId('aud-hora'));
  /** Minutos entre las horas que ofrece la lista. */
  readonly paso = input(15);
  readonly invalido = input(false);
  readonly deshabilitado = input(false);
  readonly descritoPor = input<string | null>(null);
  readonly etiquetaAccesible = input<string | null>(null);

  protected readonly abierto = signal(false);
  protected readonly activa = signal(-1);
  protected readonly malEscrita = signal(false);
  private readonly anfitrion = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly horas = computed(() => {
    const lista: string[] = [];
    for (let m = 0; m < 24 * 60; m += Math.max(1, this.paso())) {
      lista.push(
        `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`,
      );
    }
    return lista;
  });

  protected abrir(): void {
    this.activa.set(this.cercana());
    this.abierto.set(true);
    this.desplazar();
  }

  /** Índice de la hora de la lista más cercana a la escrita (o las 09:00). */
  private cercana(): number {
    const v = normalizarHora(this.valor()) ?? '09:00';
    const i = this.horas().findIndex((h) => h >= v);
    return i >= 0 ? i : this.horas().length - 1;
  }

  protected escribir(texto: string): void {
    this.valor.set(texto);
    this.malEscrita.set(false);
    if (normalizarHora(texto)) {
      this.activa.set(this.cercana());
      this.desplazar();
    }
  }

  protected normalizar(entrada: HTMLInputElement): void {
    this.abierto.set(false);
    if (!this.valor().trim()) {
      this.malEscrita.set(false);
      return;
    }
    const n = normalizarHora(this.valor());
    if (n) {
      this.valor.set(n);
      entrada.value = n;
    }
    this.malEscrita.set(!n);
  }

  protected elegir(h: string, entrada: HTMLInputElement): void {
    this.valor.set(h);
    entrada.value = h;
    this.malEscrita.set(false);
    this.abierto.set(false);
  }

  protected tecla(e: KeyboardEvent, entrada: HTMLInputElement): void {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!this.abierto()) {
        this.abrir();
        return;
      }
      const n = this.horas().length;
      this.activa.set(
        Math.min(n - 1, Math.max(0, this.activa() + (e.key === 'ArrowDown' ? 1 : -1))),
      );
      this.desplazar();
    } else if (e.key === 'Enter' && this.abierto() && this.activa() >= 0) {
      e.preventDefault();
      this.elegir(this.horas()[this.activa()], entrada);
    } else if (e.key === 'Escape' && this.abierto()) {
      e.preventDefault();
      this.abierto.set(false);
    }
  }

  private desplazar(): void {
    setTimeout(() => {
      const h = this.horas()[this.activa()];
      this.anfitrion.nativeElement
        .querySelector<HTMLElement>(`[data-hora="${h}"]`)
        ?.scrollIntoView?.({ block: 'nearest' });
    });
  }

  protected clicFuera(e: Event): void {
    if (this.abierto() && !this.anfitrion.nativeElement.contains(e.target as Node)) {
      this.abierto.set(false);
    }
  }
}
