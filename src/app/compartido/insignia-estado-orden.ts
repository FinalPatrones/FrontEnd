import { TranslocoPipe } from '@jsverse/transloco';
import { Component, computed, input } from '@angular/core';
import { EstadoOrden } from '../core/modelos';

type Tono = 'neutro' | 'info' | 'positivo' | 'negativo' | 'aviso';

/** Tono de cada estado; el texto y la ayuda están en i18n → estadoOrden.<estado>. */
const TONOS: Record<EstadoOrden, Tono> = {
  PENDIENTE: 'neutro',
  FIRMADA_COMISIONISTA: 'info',
  ENVIADA: 'info',
  EN_EJECUCION: 'info',
  EJECUTADA: 'positivo',
  CANCELADA: 'neutro',
  RECHAZADA: 'negativo',
  EXPIRADA: 'neutro',
  EN_REVISION: 'aviso',
  FALLIDA: 'negativo',
  DETENIDA: 'aviso',
};

/** CMP-05: los 11 estados de la orden con color y explicación. */
@Component({
  selector: 'aud-insignia-estado-orden',
  imports: [TranslocoPipe],
  template: `
    <span class="pastilla" [class]="'pastilla--' + datos().tono" [title]="ayuda() | transloco">
      {{ datos().texto | transloco }}
      @if (encolada()) {
        <span aria-hidden="true">·</span> {{ 'estadoOrden.encolada' | transloco }}
      }
    </span>
  `,
})
export class InsigniaEstadoOrden {
  readonly estado = input.required<EstadoOrden>();
  /** Pendiente fuera de horario, esperando la apertura (RF-13). */
  readonly encolada = input(false);

  protected readonly datos = computed(() => ({
    texto: `estadoOrden.${this.estado()}.texto`,
    tono: TONOS[this.estado()],
  }));
  protected readonly ayuda = computed(() =>
    this.encolada() ? 'estadoOrden.encoladaAyuda' : `estadoOrden.${this.estado()}.ayuda`,
  );
}

export const ESTADOS_ORDEN = Object.keys(TONOS) as EstadoOrden[];
