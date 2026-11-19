import { Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Comisionista } from '../core/asesoria';
import { AvatarUsuarioComponent } from './avatar-usuario';

/**
 * Tarjeta de un comisionista (escenario 6): avatar (ícono sobre su color, AUD-232),
 * nombre, titular, certificación, estilo, especialidades y estadísticas.
 */
@Component({
  selector: 'aud-tarjeta-comisionista',
  imports: [AvatarUsuarioComponent, TranslocoPipe],
  template: `
    <article class="tarjeta comisionista" [class.compacta]="compacta()">
      <header>
        <aud-avatar
          [avatar]="comisionista().avatar"
          [usuarioId]="comisionista().id"
          [nombre]="nombre()"
          [tamano]="compacta() ? 44 : 56"
        />
        <div>
          <h3>{{ nombre() }}</h3>
          <p class="texto-suave titular">
            {{ comisionista().perfil.titular || ('asesoria.sinTitular' | transloco) }}
          </p>
        </div>
      </header>
      <div class="etiquetas">
        <span class="pastilla pastilla--info">{{
          'asesoria.estilos.' + comisionista().perfil.estilo | transloco
        }}</span>
        @if (comisionista().perfil.experienciaAnios) {
          <span class="pastilla">{{
            'asesoria.anios' | transloco: { n: comisionista().perfil.experienciaAnios }
          }}</span>
        }
        @if (comisionista().certificacion; as cert) {
          <span class="pastilla pastilla--positivo" [title]="cert.numero"
            >✓ {{ cert.entidad }}</span
          >
        }
        @if (!comisionista().perfil.aceptaClientes) {
          <span class="pastilla pastilla--aviso">{{ 'asesoria.noAcepta' | transloco }}</span>
        }
      </div>
      @if (comisionista().perfil.especialidades.length > 0) {
        <p class="especialidades">{{ comisionista().perfil.especialidades.join(' · ') }}</p>
      }
      @if (comisionista().estadisticas; as e) {
        <dl class="estadisticas">
          <div>
            <dt>{{ 'asesoria.clientes' | transloco }}</dt>
            <dd>{{ e.clientesVigentes }}</dd>
          </div>
          <div>
            <dt>{{ 'asesoria.ordenesFirmadas' | transloco }}</dt>
            <dd>{{ e.ordenesFirmadas }}</dd>
          </div>
          <div>
            <dt>{{ 'asesoria.planesAprobados' | transloco }}</dt>
            <dd>{{ e.planesAprobados }}/{{ e.planesRespondidos }}</dd>
          </div>
        </dl>
      }
      @if (!compacta()) {
        <div class="acciones">
          <button class="boton" type="button" (click)="verPerfil.emit(comisionista())">
            {{ 'asesoria.verPerfil' | transloco }}
          </button>
          <button
            class="boton boton--primario"
            type="button"
            [disabled]="!comisionista().perfil.aceptaClientes"
            (click)="elegir.emit(comisionista())"
          >
            {{ 'asesoria.elegir' | transloco }}
          </button>
        </div>
      }
    </article>
  `,
  styles: `
    .comisionista {
      display: grid;
      gap: 12px;
      align-content: start;
    }
    header {
      display: flex;
      gap: 12px;
      align-items: center;
    }
    h3 {
      margin: 0;
      font-size: 1.05rem;
    }
    .titular {
      margin: 2px 0 0;
      font-size: 0.875rem;
    }
    .etiquetas {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .especialidades {
      margin: 0;
      font-size: 0.875rem;
    }
    .estadisticas {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin: 0;
      padding-top: 10px;
      border-top: 1px dashed var(--borde);
      text-align: center;
    }
    dt {
      color: var(--texto-suave);
      font-size: 0.72rem;
    }
    dd {
      margin: 2px 0 0;
      font-weight: 700;
    }
    .acciones {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
  `,
})
export class TarjetaComisionista {
  readonly comisionista = input.required<Comisionista>();
  readonly compacta = input(false);
  readonly verPerfil = output<Comisionista>();
  readonly elegir = output<Comisionista>();

  protected readonly nombre = computed(() =>
    [this.comisionista().nombre, this.comisionista().apellido].filter(Boolean).join(' '),
  );
}
