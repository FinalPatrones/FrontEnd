import { DestroyRef, Directive, ElementRef, afterNextRender, inject } from '@angular/core';

/** Separación entre el control y la lista emergente. */
const SEPARACION = 6;
/** Margen mínimo con el borde de la ventana. */
const MARGEN = 8;

/**
 * Saca la lista emergente de un control (selector, fecha, hora) a la capa superior del
 * navegador con la API Popover y la ubica con `position: fixed` junto a su control.
 *
 * Antes la lista era `position: absolute` dentro de su tarjeta: como las tarjetas usan
 * `backdrop-filter` (cada una crea su propio contexto de apilamiento), la lista de un
 * formulario quedaba debajo del formulario siguiente y no se podía elegir nada. En la
 * capa superior ningún contenedor la recorta ni la tapa. Si no cabe debajo, se abre
 * hacia arriba. Sigue siendo descendiente del control en el DOM, así que el clic fuera
 * y el teclado funcionan igual.
 */
@Directive({ selector: '[audFlotante]' })
export class Flotante {
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    const ubicar = () => this.ubicar();
    afterNextRender(() => {
      const el = this.elemento;
      if (typeof el.showPopover === 'function') {
        el.setAttribute('popover', 'manual');
        try {
          el.showPopover();
        } catch {
          // Ya visible o desconectado: se queda como estaba.
        }
      }
      el.classList.add('emergente--flotante');
      ubicar();
      window.addEventListener('scroll', ubicar, true);
      window.addEventListener('resize', ubicar);
    });
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('scroll', ubicar, true);
      window.removeEventListener('resize', ubicar);
    });
  }

  private ubicar(): void {
    const el = this.elemento;
    const ancla = el.parentElement;
    if (!ancla) {
      return;
    }
    const r = ancla.getBoundingClientRect();
    el.style.minWidth = `${r.width}px`;
    const alto = el.offsetHeight;
    const ancho = el.offsetWidth;
    const abajo = window.innerHeight - r.bottom - SEPARACION - MARGEN;
    const arriba = r.top - SEPARACION - MARGEN;
    const haciaArriba = alto > abajo && arriba > abajo;
    const top = haciaArriba ? Math.max(MARGEN, r.top - SEPARACION - alto) : r.bottom + SEPARACION;
    const left = Math.max(MARGEN, Math.min(r.left, window.innerWidth - ancho - MARGEN));
    el.style.top = `${top}px`;
    el.style.left = `${left}px`;
  }
}
