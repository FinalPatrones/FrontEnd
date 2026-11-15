import { Component, ElementRef, input, model, output, viewChild } from '@angular/core';
import { ESTILOS_CONTROL } from './estilos';
import { nuevoId } from './ids';

export type TipoTexto = 'text' | 'email' | 'number' | 'tel' | 'password' | 'search' | 'url';

/**
 * CMP-21 · Campo de texto de una línea con adornos opcionales (prefijo, sufijo) y
 * contador de caracteres. Doble enlace con `[(valor)]`; el valor siempre es texto,
 * también con `tipo="number"` (quien lo usa lo convierte).
 */
@Component({
  selector: 'aud-texto',
  // El id es del control interno: el anfitrión no lo repite (ids duplicados).
  host: { '[attr.id]': 'null' },
  template: `
    <div
      class="control"
      [class.control--invalido]="invalido()"
      [class.control--deshabilitado]="deshabilitado()"
    >
      @if (prefijo()) {
        <span class="adorno" aria-hidden="true">{{ prefijo() }}</span>
      }
      <input
        #entrada
        [id]="id()"
        [attr.name]="nombre() ?? id()"
        [type]="tipo()"
        [value]="valor()"
        [attr.placeholder]="placeholder()"
        [attr.maxlength]="maximo()"
        [attr.min]="min()"
        [attr.max]="max()"
        [attr.step]="paso()"
        [attr.inputmode]="modoTeclado()"
        [attr.autocomplete]="autocompletar()"
        [attr.aria-invalid]="invalido() || null"
        [attr.aria-describedby]="descritoPor()"
        [attr.aria-label]="etiquetaAccesible()"
        [attr.aria-required]="requerido() || null"
        [disabled]="deshabilitado()"
        (input)="escribir(entrada.value)"
        (blur)="salir.emit()"
        (keydown.enter)="enter.emit()"
      />
      @if (sufijo()) {
        <span class="adorno" aria-hidden="true">{{ sufijo() }}</span>
      }
      @if (contador() && maximo()) {
        <span class="adorno contador" aria-hidden="true">{{ valor().length }}/{{ maximo() }}</span>
      }
    </div>
  `,
  styles: [ESTILOS_CONTROL, '.contador { font-variant-numeric: tabular-nums; }'],
})
export class Texto {
  readonly valor = model('');
  readonly id = input(nuevoId('aud-texto'));
  readonly nombre = input<string | null>(null);
  readonly tipo = input<TipoTexto>('text');
  readonly placeholder = input<string | null>(null);
  readonly maximo = input<number | null>(null);
  readonly min = input<number | string | null>(null);
  readonly max = input<number | string | null>(null);
  readonly paso = input<number | string | null>(null);
  readonly modoTeclado = input<string | null>(null);
  readonly autocompletar = input<string | null>(null);
  readonly prefijo = input<string | null>(null);
  readonly sufijo = input<string | null>(null);
  readonly contador = input(false);
  readonly mayusculas = input(false);
  readonly invalido = input(false);
  readonly requerido = input(false);
  readonly deshabilitado = input(false);
  readonly descritoPor = input<string | null>(null);
  readonly etiquetaAccesible = input<string | null>(null);

  readonly salir = output();
  readonly enter = output();

  private readonly entrada = viewChild.required<ElementRef<HTMLInputElement>>('entrada');

  protected escribir(texto: string): void {
    const limpio = this.mayusculas() ? texto.toUpperCase() : texto;
    if (limpio !== texto) {
      this.entrada().nativeElement.value = limpio;
    }
    this.valor.set(limpio);
  }

  enfocar(): void {
    this.entrada().nativeElement.focus();
  }
}
