import { Component, DestroyRef, ElementRef, inject, input, viewChild } from '@angular/core';

/** Ayuda en la capa superior: no queda recortada por las tarjetas con overflow. */
@Component({
  selector: 'aud-tooltip',
  host: {
    '(pointerenter)': 'entrar($event)',
    '(pointerleave)': 'salir($event)',
    '(pointerdown)': 'tocar($event)',
    '(focusin)': 'mostrar()',
    '(focusout)': 'ocultar()',
    '(click)': 'mostrar()',
    '(document:pointerdown)': 'cerrarFuera($event)',
    '(document:keydown.escape)': 'ocultar()',
    '(window:resize)': 'ocultar()',
  },
  template: `
    <span #ancla><ng-content /></span>
    <span #panel popover="manual" role="tooltip" [id]="id()">
      <strong>{{ titulo() }}</strong>
      {{ texto() }}
    </span>
  `,
  styles: `
    :host,
    :host > span:first-child {
      display: inline-flex;
    }
    [popover] {
      position: fixed;
      inset: auto;
      margin: 0;
      box-sizing: border-box;
      width: 260px;
      max-width: calc(100vw - 24px);
      padding: 10px 12px;
      border: 1px solid var(--border-active);
      border-radius: 10px;
      background: var(--emergente-fondo, #0f221c);
      box-shadow: 0 14px 30px rgb(0 0 0 / 40%);
      color: var(--texto);
      font-family: inherit;
      font-size: 0.8rem;
      line-height: 1.4;
      text-align: left;
      overflow-wrap: anywhere;
      overflow-y: auto;
      z-index: 1000;
    }
    strong {
      display: block;
      margin-bottom: 2px;
    }
  `,
})
export class Tooltip {
  readonly id = input.required<string>();
  readonly titulo = input.required<string>();
  readonly texto = input.required<string>();
  private readonly ancla = viewChild.required<ElementRef<HTMLElement>>('ancla');
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');

  constructor() {
    const cerrarAlDesplazar = (evento: Event) => {
      if (evento.target !== this.panel().nativeElement) this.ocultar();
    };
    document.addEventListener('scroll', cerrarAlDesplazar, true);
    inject(DestroyRef).onDestroy(() =>
      document.removeEventListener('scroll', cerrarAlDesplazar, true),
    );
  }

  entrar(evento: PointerEvent): void {
    if (evento.pointerType !== 'touch') this.mostrar();
  }

  salir(evento: PointerEvent): void {
    if (evento.pointerType !== 'touch') this.ocultar();
  }

  tocar(evento: PointerEvent): void {
    if (evento.pointerType === 'touch') this.mostrar();
  }

  mostrar(): void {
    const panel = this.panel().nativeElement;
    if (!panel.showPopover) return;
    panel.showPopover();
    const ancla = this.ancla().nativeElement.getBoundingClientRect();
    const margen = 12;
    const separacion = 8;
    const ancho = document.documentElement.clientWidth || window.innerWidth;
    const alto = window.innerHeight;
    panel.style.maxHeight = `${Math.max(0, alto - margen * 2)}px`;
    const caja = panel.getBoundingClientRect();
    const izquierda = Math.max(
      margen,
      Math.min(ancla.left + (ancla.width - caja.width) / 2, ancho - caja.width - margen),
    );
    const arriba = ancla.top - caja.height - separacion;
    const debajo = ancla.bottom + separacion;
    const superior = arriba >= margen ? arriba : debajo;
    panel.style.left = `${izquierda}px`;
    panel.style.top = `${Math.max(margen, Math.min(superior, alto - caja.height - margen))}px`;
  }

  ocultar(): void {
    this.panel().nativeElement.hidePopover?.();
  }

  cerrarFuera(evento: Event): void {
    const destino = evento.target as Node | null;
    if (
      destino &&
      !this.ancla().nativeElement.contains(destino) &&
      !this.panel().nativeElement.contains(destino)
    ) {
      this.ocultar();
    }
  }
}
