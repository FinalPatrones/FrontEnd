import { Component, computed, input } from '@angular/core';
import { EstadoOrden } from '../core/modelos';

type Tono = 'neutro' | 'info' | 'positivo' | 'negativo' | 'aviso';

const ESTADOS: Record<EstadoOrden, { texto: string; tono: Tono; ayuda: string }> = {
  PENDIENTE: { texto: 'Pendiente', tono: 'neutro', ayuda: 'Validada, esperando envío al broker.' },
  FIRMADA_COMISIONISTA: {
    texto: 'Firmada por Comisionista',
    tono: 'info',
    ayuda: 'Tu comisionista la aprobó.',
  },
  ENVIADA: { texto: 'Enviada', tono: 'info', ayuda: 'El broker la recibió.' },
  EN_EJECUCION: { texto: 'En Ejecución', tono: 'info', ayuda: 'El broker la está ejecutando.' },
  EJECUTADA: {
    texto: 'Ejecutada',
    tono: 'positivo',
    ayuda: 'Completada; la comisión ya se liquidó.',
  },
  CANCELADA: {
    texto: 'Cancelada',
    tono: 'neutro',
    ayuda: 'Cancelada; los fondos o acciones se liberaron.',
  },
  RECHAZADA: {
    texto: 'Rechazada',
    tono: 'negativo',
    ayuda: 'El broker o las validaciones la rechazaron.',
  },
  EXPIRADA: { texto: 'Expirada', tono: 'neutro', ayuda: 'Venció sin ejecutarse.' },
  EN_REVISION: {
    texto: 'En Revisión',
    tono: 'aviso',
    ayuda: 'Afectada por un cambio de horario: decide si re-encolarla o cancelarla.',
  },
  FALLIDA: { texto: 'Fallida', tono: 'negativo', ayuda: 'Error técnico al procesarla.' },
  DETENIDA: {
    texto: 'Detenida',
    tono: 'aviso',
    ayuda: 'Detenida por una restricción de cumplimiento.',
  },
};

/** CMP-05: los 11 estados de la orden con color y explicación. */
@Component({
  selector: 'aud-insignia-estado-orden',
  template: `
    <span class="pastilla" [class]="'pastilla--' + datos().tono" [title]="ayuda()">
      {{ datos().texto }}
      @if (encolada()) {
        <span aria-hidden="true">·</span> encolada
      }
    </span>
  `,
})
export class InsigniaEstadoOrden {
  readonly estado = input.required<EstadoOrden>();
  /** Pendiente fuera de horario, esperando la apertura (RF-13). */
  readonly encolada = input(false);

  protected readonly datos = computed(() => ESTADOS[this.estado()]);
  protected readonly ayuda = computed(() =>
    this.encolada()
      ? 'Encolada: se enviará al broker en la próxima apertura del mercado.'
      : this.datos().ayuda,
  );
}

export const ESTADOS_ORDEN = Object.keys(ESTADOS) as EstadoOrden[];
