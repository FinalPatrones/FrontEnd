import { ComponentFixture } from '@angular/core/testing';

// Ayudas para llenar formularios de las pantallas en las pruebas (ngModel escucha
// `input` en los campos de texto y `change` en selects y casillas).

export async function escribir<T>(
  fixture: ComponentFixture<T>,
  nombre: string,
  valor: string,
): Promise<void> {
  const input = fixture.nativeElement.querySelector(`[name="${nombre}"]`) as HTMLInputElement;
  input.value = valor;
  input.dispatchEvent(new Event('input'));
  await fixture.whenStable();
}

export async function elegir<T>(
  fixture: ComponentFixture<T>,
  nombre: string,
  valor: string,
): Promise<void> {
  const select = fixture.nativeElement.querySelector(`[name="${nombre}"]`) as HTMLSelectElement;
  select.value = valor;
  select.dispatchEvent(new Event('change'));
  await fixture.whenStable();
}

export async function pulsar<T>(fixture: ComponentFixture<T>, nombre: string): Promise<void> {
  (fixture.nativeElement.querySelector(`[name="${nombre}"]`) as HTMLInputElement).click();
  await fixture.whenStable();
}

export async function enviar<T>(fixture: ComponentFixture<T>, indice = 0): Promise<void> {
  const formularios = fixture.nativeElement.querySelectorAll('form');
  (formularios[indice] as HTMLFormElement).dispatchEvent(new Event('submit'));
  await fixture.whenStable();
}

export async function boton<T>(fixture: ComponentFixture<T>, textoBoton: string): Promise<void> {
  const encontrado = [...fixture.nativeElement.querySelectorAll('button, a')].find((b) =>
    (b as Element).textContent?.includes(textoBoton),
  ) as HTMLElement | undefined;
  if (!encontrado) {
    throw new Error(`No hay un botón "${textoBoton}"`);
  }
  encontrado.click();
  await fixture.whenStable();
}

export const texto = <T>(fixture: ComponentFixture<T>) =>
  (fixture.nativeElement as HTMLElement).textContent ?? '';
