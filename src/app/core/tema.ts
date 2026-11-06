import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';

export type TemaNombre = 'oscuro' | 'claro';

const CLAVE = 'ud_tema';

/** El tema guardado; si no hay una elección, se mantiene el modo oscuro. */
export function temaInicial(): TemaNombre {
  try {
    return localStorage.getItem(CLAVE) === 'claro' ? 'claro' : 'oscuro';
  } catch {
    return 'oscuro';
  }
}

/** Tema visual de la aplicación: aplica el atributo en <html> y recuerda la elección. */
@Injectable({ providedIn: 'root' })
export class Tema {
  private readonly documento = inject(DOCUMENT);
  private readonly actual = signal<TemaNombre>(temaInicial());

  readonly esClaro = computed(() => this.actual() === 'claro');

  constructor() {
    this.aplicar(this.actual());
    effect(() => {
      const tema = this.actual();
      this.aplicar(tema);
      try {
        localStorage.setItem(CLAVE, tema);
      } catch {
        // Sin localStorage: el cambio vale solo para esta visita.
      }
    });
  }

  alternar(): void {
    this.actual.update((tema) => (tema === 'oscuro' ? 'claro' : 'oscuro'));
  }

  private aplicar(tema: TemaNombre): void {
    this.documento.documentElement.dataset['tema'] = tema;
  }
}
