import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Tooltip } from './tooltip';

describe('Tooltip · posición dentro de la pantalla', () => {
  let fixture: ComponentFixture<Tooltip>;
  let panel: HTMLElement;
  let ancla: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(Tooltip);
    fixture.componentRef.setInput('id', 'ayuda-market');
    fixture.componentRef.setInput('titulo', 'Market');
    fixture.componentRef.setInput('texto', 'Ejecuta la orden al precio de mercado.');
    await fixture.whenStable();
    panel = fixture.nativeElement.querySelector('[popover]');
    ancla = fixture.nativeElement.querySelector('span');
    panel.showPopover = vi.fn();
    panel.hidePopover = vi.fn();
    vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue({
      width: 260,
      height: 100,
    } as DOMRect);
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(320);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(640);
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(320);
  });

  function ubicar(left: number, top: number): void {
    vi.spyOn(ancla, 'getBoundingClientRect').mockReturnValue({
      left,
      top,
      bottom: top + 40,
      width: 80,
    } as DOMRect);
    fixture.componentInstance.mostrar();
  }

  it('respeta el margen izquierdo de una pantalla móvil', () => {
    ubicar(0, 200);
    expect(panel.style.left).toBe('12px');
    expect(panel.style.top).toBe('92px');
    expect(panel.showPopover).toHaveBeenCalled();
    expect(panel.textContent).toContain('Ejecuta la orden al precio de mercado.');
  });

  it('respeta el margen derecho', () => {
    ubicar(240, 200);
    expect(panel.style.left).toBe('48px');
  });

  it('se muestra debajo cuando no cabe encima', () => {
    ubicar(100, 20);
    expect(panel.style.top).toBe('68px');
  });

  it('limita la altura y permite leer contenido largo en pantallas pequeñas', () => {
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(160);
    ubicar(100, 90);
    expect(panel.style.maxHeight).toBe('136px');
    expect(panel.style.top).toBe('48px');
  });

  it('abre con toque o teclado y cierra con Escape o al tocar fuera', () => {
    ubicar(100, 200);
    const host: HTMLElement = fixture.nativeElement;
    host.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    host.click();
    expect(panel.showPopover).toHaveBeenCalledTimes(3);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(panel.hidePopover).toHaveBeenCalledTimes(1);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(panel.hidePopover).toHaveBeenCalledTimes(2);
  });

  it('cierra al desplazar un contenedor y al cambiar el tamaño', () => {
    ubicar(100, 200);
    ancla.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('resize'));
    expect(panel.hidePopover).toHaveBeenCalledTimes(2);
  });

  it('mantiene la ayuda visible al levantar el dedo después de un toque', () => {
    ubicar(100, 200);
    fixture.componentInstance.tocar({ pointerType: 'touch' } as PointerEvent);
    fixture.componentInstance.salir({ pointerType: 'touch' } as PointerEvent);
    expect(panel.showPopover).toHaveBeenCalledTimes(2);
    expect(panel.hidePopover).not.toHaveBeenCalled();
  });
});
