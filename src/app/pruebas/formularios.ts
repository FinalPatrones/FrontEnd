import { ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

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
  const el = fixture.nativeElement.querySelector(`[name="${nombre}"]`) as HTMLElement;
  if (el.tagName === 'AUD-SELECTOR') {
    elegirPorNombre(fixture, nombre, valor);
  } else {
    const select = el as HTMLSelectElement;
    select.value = valor;
    select.dispatchEvent(new Event('change'));
  }
  await fixture.whenStable();
}

/**
 * Elige una opción de `aud-selector` (CMP-23) por su `name`: abre la lista y hace clic en la
 * opción con ese valor, como lo haría el usuario.
 */
export function elegirPorNombre<T>(
  fixture: ComponentFixture<T>,
  nombre: string,
  valor: string,
): void {
  const selector = fixture.debugElement.query(By.css(`aud-selector[name="${nombre}"]`));
  const instancia = selector.componentInstance as {
    opciones: () => { valor: string; etiqueta: string }[];
  };
  const indice = instancia.opciones().findIndex((o) => o.valor === valor);
  if (indice < 0) {
    throw new Error(`aud-selector[name=${nombre}] no tiene la opción ${valor}`);
  }
  (selector.nativeElement.querySelector('button') as HTMLButtonElement).click();
  fixture.detectChanges();
  const opciones = (selector.nativeElement as HTMLElement).querySelectorAll('[role=option]');
  (opciones[indice] as HTMLElement).click();
  fixture.detectChanges();
}

/** Valor elegido en un `aud-selector` por su `name`. */
export function valorSelector<T>(fixture: ComponentFixture<T>, nombre: string): unknown {
  const selector = fixture.debugElement.query(By.css(`aud-selector[name="${nombre}"]`));
  return (selector.componentInstance as { valor: () => unknown }).valor();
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

// Controles de compartido/formulario (aud-selector, aud-fecha, aud-casilla), por id.

/** Abre `aud-selector#id` y elige la opción cuyo texto empieza por `etiqueta`. */
export async function elegirOpcion<T>(
  fixture: ComponentFixture<T>,
  id: string,
  etiqueta: string,
): Promise<void> {
  const raiz = fixture.nativeElement as HTMLElement;
  (raiz.querySelector(`#${id}`) as HTMLButtonElement).click();
  fixture.detectChanges();
  const opcion = [...raiz.querySelectorAll(`#${id}-lista [role="option"]`)].find((o) =>
    o.textContent?.trim().startsWith(etiqueta),
  ) as HTMLElement | undefined;
  if (!opcion) {
    throw new Error(`No hay una opción "${etiqueta}" en #${id}`);
  }
  opcion.click();
  await fixture.whenStable();
}

/** Abre `aud-fecha#id`, avanza de mes hasta el día y lo elige. */
export async function elegirFecha<T>(
  fixture: ComponentFixture<T>,
  id: string,
  iso: string,
): Promise<void> {
  const raiz = fixture.nativeElement as HTMLElement;
  (raiz.querySelector(`#${id}`) as HTMLButtonElement).click();
  fixture.detectChanges();
  for (let i = 0; i < 36 && !raiz.querySelector(`[data-dia="${iso}"]`); i++) {
    (raiz.querySelector('.calendario .nav:last-of-type') as HTMLButtonElement).click();
    fixture.detectChanges();
  }
  (raiz.querySelector(`[data-dia="${iso}"]`) as HTMLButtonElement).click();
  await fixture.whenStable();
}

/** Pulsa la casilla nativa de `aud-casilla#id`. */
export async function marcar<T>(fixture: ComponentFixture<T>, id: string): Promise<void> {
  ((fixture.nativeElement as HTMLElement).querySelector(`#${id}`) as HTMLInputElement).click();
  await fixture.whenStable();
}

/** Día 15 del mes siguiente (AAAA-MM-DD): una fecha futura que el calendario muestra pronto. */
export function quinceDelMesSiguiente(hoy = new Date()): string {
  const d = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 15);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-15`;
}
