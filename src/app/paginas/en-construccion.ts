import { Component, inject, input } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Revelar } from '../compartido/efectos';

/**
 * Marcador de una pantalla del inventario que aún no se construye. Muestra su ID,
 * título y sprint para que cada ruta exista desde ya y se reemplace al implementarla.
 */
@Component({
  selector: 'aud-en-construccion',
  imports: [Revelar],
  template: `
    <span class="etiqueta">{{ ui() }}</span>
    <h1>{{ titulo() }}</h1>
    <p class="texto-suave">
      Ruta {{ ruta }} · {{ sprint() ? 'Sprint ' + sprint() : 'Sin sprint asignado' }}
    </p>
    <div class="tarjeta texto-suave" audRevelar>
      Pantalla pendiente. Su contenido, endpoints y trazas están en
      <code>docs/frontend/inventario-pantallas.md</code> y su diseño en <code>mockups.drawio</code>.
    </div>
  `,
  styles: `
    p {
      margin: 6px 0 20px;
    }
  `,
})
export class EnConstruccion {
  readonly ui = input.required<string>();
  readonly titulo = input.required<string>();
  readonly sprint = input<string>();

  protected readonly ruta =
    '/' +
    inject(ActivatedRoute)
      .snapshot.pathFromRoot.flatMap((r) => r.url)
      .map((s) => s.path)
      .join('/');
}
