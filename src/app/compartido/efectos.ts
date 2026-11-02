import { DestroyRef, Directive, ElementRef, inject } from '@angular/core';

/** Hace aparecer el elemento (fade + subida) al entrar en pantalla. */
@Directive({
  selector: '[audRevelar]',
  host: { class: 'revelar' },
})
export class Revelar {
  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    // jsdom (vitest) no trae IntersectionObserver: se muestra directo.
    if (typeof IntersectionObserver === 'undefined') {
      el.classList.add('visible');
      return;
    }

    const observador = new IntersectionObserver(
      ([entrada]) => {
        if (entrada.isIntersecting) {
          el.classList.add('visible');
          observador.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    observador.observe(el);
    inject(DestroyRef).onDestroy(() => observador.disconnect());
  }
}

/** Luz que sigue al cursor dentro de una tarjeta. */
@Directive({
  selector: '[audFocoLuz]',
  host: { class: 'foco', '(pointermove)': 'mover($event)' },
})
export class FocoLuz {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  mover(evento: PointerEvent): void {
    const caja = this.el.getBoundingClientRect();
    this.el.style.setProperty('--mx', `${evento.clientX - caja.left}px`);
    this.el.style.setProperty('--my', `${evento.clientY - caja.top}px`);
  }
}
