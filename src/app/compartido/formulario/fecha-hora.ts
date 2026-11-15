import { Component, computed, input, model } from '@angular/core';
import { SelectorFecha } from './fecha';
import { SelectorHora } from './hora';
import { nuevoId } from './ids';

/**
 * CMP-28 · Fecha y hora local juntas, con el valor en el formato de
 * `<input type="datetime-local">` (AAAA-MM-DDTHH:MM), que es lo que ya convierten las
 * páginas a ISO.
 */
@Component({
  selector: 'aud-fecha-hora',
  // El id es del control interno: el anfitrión no lo repite (ids duplicados).
  host: { '[attr.id]': 'null' },
  imports: [SelectorFecha, SelectorHora],
  template: `
    <div class="par" role="group" [attr.aria-labelledby]="etiquetadoPor()">
      <aud-fecha
        [id]="id()"
        [valor]="fecha()"
        (valorChange)="cambiar($event, hora())"
        [min]="minFecha()"
        [borrable]="false"
        [invalido]="invalido()"
        [deshabilitado]="deshabilitado()"
        [descritoPor]="descritoPor()"
        [etiquetaAccesible]="etiquetaFecha()"
      />
      <aud-hora
        [id]="id() + '-hora'"
        [valor]="hora()"
        (valorChange)="cambiar(fecha(), $event)"
        [paso]="paso()"
        [invalido]="invalido()"
        [deshabilitado]="deshabilitado()"
        [etiquetaAccesible]="etiquetaHora()"
      />
    </div>
  `,
  styles: `
    .par {
      display: grid;
      grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
      gap: 8px;
    }
  `,
})
export class SelectorFechaHora {
  readonly valor = model('');
  readonly id = input(nuevoId('aud-fecha-hora'));
  /** AAAA-MM-DD mínimo para el calendario. */
  readonly minFecha = input<string | null>(null);
  readonly paso = input(15);
  readonly invalido = input(false);
  readonly deshabilitado = input(false);
  readonly descritoPor = input<string | null>(null);
  readonly etiquetadoPor = input<string | null>(null);
  readonly etiquetaFecha = input<string | null>(null);
  readonly etiquetaHora = input<string | null>(null);

  protected readonly fecha = computed(() => this.valor().slice(0, 10));
  protected readonly hora = computed(() => this.valor().slice(11, 16));

  protected cambiar(fecha: string, hora: string): void {
    this.valor.set(fecha ? `${fecha}T${hora || '00:00'}` : '');
  }
}
