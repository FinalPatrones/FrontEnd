import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Revelar } from '../../compartido/efectos';
import { FORMULARIO, OpcionSelector } from '../../compartido/formulario';
import { ListaPlanes } from '../../compartido/listas-asesoria';
import { AsesoriaApi, EstadoPlan, Plan, errorAsesoria } from '../../core/asesoria';

const ESTADOS: EstadoPlan[] = ['PENDIENTE', 'APROBADO', 'RECHAZADO', 'EXPIRADO', 'CANCELADO'];

/** UI-COM-04 · Planes enviados a todos los clientes, con su estado; los pendientes se retiran. */
@Component({
  selector: 'aud-propuestas-comisionista',
  imports: [ListaPlanes, Revelar, TranslocoPipe, ...FORMULARIO],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'asesoria.propuestas' | transloco }}</h1>
        <p class="texto-suave">{{ 'asesoria.propuestasAyuda' | transloco }}</p>
      </div>
      <aud-selector
        id="filtro-estado-plan"
        [opciones]="opciones()"
        [valor]="estado()"
        (valorChange)="filtrar($event)"
        [etiquetaAccesible]="'asesoria.estado' | transloco"
      />
    </div>
    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ e }}</div>
    }
    <aud-lista-planes [planes]="planes()" modo="comisionista" (retirar)="retirar($event)" />
  `,
  styles: `
    .encabezado {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 16px;
    }
    .encabezado h1 {
      margin: 0;
    }
    .encabezado p {
      margin: 4px 0 0;
    }
    aud-selector {
      min-width: 220px;
    }
  `,
})
export class PropuestasComisionista {
  private readonly api = inject(AsesoriaApi);
  private readonly transloco = inject(TranslocoService);
  private readonly traducciones = toSignal(this.transloco.selectTranslation());

  protected readonly planes = signal<Plan[]>([]);
  protected readonly estado = signal<EstadoPlan | ''>('');
  protected readonly error = signal<string | null>(null);
  protected readonly opciones = computed<OpcionSelector<EstadoPlan | ''>[]>(() => {
    this.traducciones();
    return [
      { valor: '', etiqueta: this.transloco.translate('asesoria.todos') },
      ...ESTADOS.map((e) => ({
        valor: e,
        etiqueta: this.transloco.translate(`asesoria.estadosPlan.${e}`),
      })),
    ];
  });

  constructor() {
    this.cargar();
  }

  protected filtrar(estado: EstadoPlan | '' | null): void {
    this.estado.set(estado ?? '');
    this.cargar();
  }

  private cargar(): void {
    const estado = this.estado();
    this.api.planes(estado ? { estado } : {}).subscribe({
      next: (r) => this.planes.set(r.planes),
      error: (e: unknown) => this.error.set(errorAsesoria(e).mensaje),
    });
  }

  protected retirar(p: Plan): void {
    this.api.retirar(p.id).subscribe({
      next: () => this.cargar(),
      error: (e: unknown) => this.error.set(errorAsesoria(e).mensaje),
    });
  }
}
