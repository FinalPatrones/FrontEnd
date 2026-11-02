import { Component } from '@angular/core';
import { Revelar } from '../../compartido/efectos';
import { ESTADOS_ORDEN, InsigniaEstadoOrden } from '../../compartido/insignia-estado-orden';

/** UI-INV-08 · Mis órdenes. Por ahora solo la leyenda de estados (CMP-05); la lista llega en S5. */
@Component({
  selector: 'aud-ordenes',
  imports: [InsigniaEstadoOrden, Revelar],
  template: `
    <span class="etiqueta">UI-INV-08 · Sprint S5</span>
    <h1>Mis órdenes</h1>
    <p class="texto-suave">Activas e historial con filtros llegan con GET /api/ordenes (ms04).</p>
    <section class="tarjeta" audRevelar>
      <h2>Estados de una orden</h2>
      <div class="estados">
        @for (e of estados; track e) {
          <aud-insignia-estado-orden [estado]="e" />
        }
        <aud-insignia-estado-orden estado="PENDIENTE" [encolada]="true" />
      </div>
    </section>
  `,
  styles: `
    p {
      margin: 6px 0 20px;
    }
    .estados {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 12px;
    }
  `,
})
export class Ordenes {
  protected readonly estados = ESTADOS_ORDEN;
}
