import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { OpcionesPipe } from './opciones';
import { Selector } from './selector';

@Component({
  imports: [OpcionesPipe, Selector],
  template: `
    <aud-selector
      id="pais"
      name="pais"
      [opciones]="paises | opciones"
      [valor]="pais()"
      (valorChange)="pais.set($event ?? pais())"
      [buscable]="true"
    />
    <aud-selector
      id="estado"
      [opciones]="estados | opciones: 'e.' : 'todos'"
      [valor]="estado()"
      (valorChange)="estado.set($event ?? '')"
    />
    <aud-selector id="crudo" [opciones]="estados | opciones: null" [valor]="null" />
  `,
})
class Anfitrion {
  paises = [
    { codigo: 'COL', nombre: 'p.COL' },
    { codigo: 'PER', nombre: 'p.PER' },
    { codigo: 'MEX', nombre: 'p.MEX' },
  ];
  estados = ['A', 'B'];
  pais = signal('COL');
  estado = signal('');
}

describe('Selector con búsqueda y pipe opciones', () => {
  it('traduce los catálogos y filtra sin tildes ni mayúsculas', async () => {
    const f = TestBed.createComponent(Anfitrion);
    f.detectChanges();
    const raiz = f.nativeElement as HTMLElement;
    (raiz.querySelector('#pais') as HTMLButtonElement).click();
    f.detectChanges();
    await new Promise((r) => setTimeout(r));
    const buscar = raiz.querySelector('.buscar input') as HTMLInputElement;
    expect(document.activeElement).toBe(buscar);
    expect(raiz.querySelectorAll('#pais-lista [role=option]')).toHaveLength(3);
    buscar.value = 'P.PE';
    buscar.dispatchEvent(new Event('input'));
    f.detectChanges();
    const visibles = raiz.querySelectorAll('#pais-lista [role=option]');
    expect(visibles).toHaveLength(1);
    buscar.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    f.detectChanges();
    expect(f.componentInstance.pais()).toBe('PER');

    // Sin coincidencias muestra la raya y Enter no elige nada.
    (raiz.querySelector('#pais') as HTMLButtonElement).click();
    f.detectChanges();
    const otra = raiz.querySelector('.buscar input') as HTMLInputElement;
    otra.value = 'zzz';
    otra.dispatchEvent(new Event('input'));
    f.detectChanges();
    expect(raiz.querySelector('#pais-lista .sin')).not.toBeNull();
    otra.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    f.detectChanges();
    expect(raiz.querySelector('#pais-lista')).toBeNull();
    expect(f.componentInstance.pais()).toBe('PER');
  });

  it('agrega la opción "todos" y deja los textos sin traducir con null', () => {
    const f = TestBed.createComponent(Anfitrion);
    f.detectChanges();
    const raiz = f.nativeElement as HTMLElement;
    (raiz.querySelector('#estado') as HTMLButtonElement).click();
    f.detectChanges();
    const opciones = [...raiz.querySelectorAll('#estado-lista [role=option]')].map((o) =>
      o.textContent!.trim(),
    );
    expect(opciones).toEqual(['todos', 'e.A', 'e.B']);
    (raiz.querySelector('#crudo') as HTMLButtonElement).click();
    f.detectChanges();
    expect(
      [...raiz.querySelectorAll('#crudo-lista [role=option]')].map((o) => o.textContent!.trim()),
    ).toEqual(['A', 'B']);
  });
});
