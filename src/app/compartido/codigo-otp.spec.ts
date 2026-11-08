import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CodigoOtp } from './codigo-otp';

@Component({
  imports: [CodigoOtp],
  template: `<aud-codigo-otp [(valor)]="codigo" (completo)="completos.push($event)" />`,
})
class Anfitrion {
  readonly codigo = signal('');
  readonly completos: string[] = [];
}

describe('CodigoOtp', () => {
  async function montar() {
    const fixture = TestBed.createComponent(Anfitrion);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const entrada = el.querySelector<HTMLInputElement>('input[name="codigo"]')!;
    const escribir = async (valor: string) => {
      entrada.value = valor;
      entrada.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const casillas = () =>
      [...el.querySelectorAll('.otp__casilla')].map((c) => c.textContent?.trim());
    return { fixture, el, entrada, escribir, casillas };
  }

  it('pinta seis casillas y un único campo con autocompletado de código', async () => {
    const { el, entrada, casillas } = await montar();
    expect(casillas()).toEqual(['', '', '', '', '', '']);
    expect(el.querySelectorAll('input').length).toBe(1);
    expect(entrada.getAttribute('autocomplete')).toBe('one-time-code');
    expect(entrada.getAttribute('inputmode')).toBe('numeric');
  });

  it('acepta solo dígitos, llena las casillas en orden y avisa al completar', async () => {
    const { fixture, entrada, escribir, casillas } = await montar();
    await escribir('1a2');
    expect(entrada.value).toBe('12');
    expect(casillas()).toEqual(['1', '2', '', '', '', '']);
    expect(fixture.componentInstance.completos).toEqual([]);

    // Pegar un código con espacios y de más.
    await escribir(' 98 76 54 3');
    expect(fixture.componentInstance.codigo()).toBe('987654');
    expect(fixture.componentInstance.completos).toEqual(['987654']);

    // El mismo código no vuelve a disparar.
    await escribir('987654');
    expect(fixture.componentInstance.completos).toEqual(['987654']);
  });

  it('marca la casilla activa con el foco y lo recibe con enfocarCampo()', async () => {
    const { fixture, el, escribir } = await montar();
    await escribir('12');
    const otp = fixture.debugElement.children[0].componentInstance as CodigoOtp;
    otp.enfocarCampo();
    await fixture.whenStable();
    const activa = el.querySelector('.otp__casilla--activa');
    expect([...el.querySelectorAll('.otp__casilla')].indexOf(activa!)).toBe(2);
    expect(el.querySelector('.otp--enfocado')).not.toBeNull();
  });
});
