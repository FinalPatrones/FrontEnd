import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AvatarUsuarioComponent } from '../../compartido/avatar-usuario';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { AsesoriaApi, Asociacion, errorAsesoria } from '../../core/asesoria';

/** UI-COM-01 · Cartera del comisionista (escenario 6): sus clientes vigentes y su monto. */
@Component({
  selector: 'aud-cartera-comisionista',
  imports: [AvatarUsuarioComponent, Fecha, Revelar, RouterLink, TranslocoPipe],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'asesoria.cartera' | transloco }}</h1>
        <p class="texto-suave">{{ 'asesoria.carteraAyuda' | transloco }}</p>
      </div>
      <a class="boton" routerLink="/asesor/perfil-publico">{{
        'asesoria.miPerfilPublico' | transloco
      }}</a>
    </div>
    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ e }}</div>
    }
    <div class="tarjeta" audRevelar>
      <div class="tabla-contenedor">
        <table class="tabla">
          <thead>
            <tr>
              <th>{{ 'asesoria.cliente' | transloco }}</th>
              <th class="num">{{ 'asesoria.autorizado' | transloco }}</th>
              <th class="num">{{ 'asesoria.disponible' | transloco }}</th>
              <th class="num">{{ 'asesoria.ordenesFirmadas' | transloco }}</th>
              <th>{{ 'asesoria.pendiente' | transloco }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (c of clientes(); track c.id) {
              <tr [attr.data-cliente]="c.inversionistaId">
                <td>
                  <div class="persona">
                    <aud-avatar
                      [usuarioId]="c.inversionistaId"
                      [avatar]="c.clienteAvatar"
                      [nombre]="c.clienteNombre ?? ''"
                      [tamano]="34"
                    />
                    <div>
                      <strong>{{ c.clienteNombre ?? ('asesoria.cliente' | transloco) }}</strong>
                      <div class="texto-suave desde">
                        {{ 'asesoria.desde' | transloco }} {{ c.creadaEn | fecha: 'mediumDate' }}
                      </div>
                    </div>
                  </div>
                </td>
                <td class="num">USD {{ c.montoAutorizado }}</td>
                <td class="num">USD {{ c.montoDisponible }}</td>
                <td class="num">{{ c.ordenesFirmadas ?? 0 }}</td>
                <td>
                  @if ((c.planesPendientes ?? 0) > 0) {
                    <span class="pastilla pastilla--aviso">{{
                      'asesoria.planesPendientes' | transloco: { n: c.planesPendientes }
                    }}</span>
                  }
                  @if ((c.mensajesNoLeidos ?? 0) > 0) {
                    <span class="pastilla pastilla--info">{{
                      'asesoria.mensajesNuevos' | transloco: { n: c.mensajesNoLeidos }
                    }}</span>
                  }
                </td>
                <td>
                  <a
                    class="boton boton--texto"
                    [routerLink]="['/asesor/clientes', c.inversionistaId]"
                    >{{ 'asesoria.abrir' | transloco }}</a
                  >
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="6" class="texto-suave">
                  {{ (cargando() ? 'asesoria.cargando' : 'asesoria.sinClientes') | transloco }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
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
    .tabla-contenedor {
      overflow-x: auto;
    }
    .tabla {
      width: 100%;
      border-collapse: collapse;
    }
    .tabla th,
    .tabla td {
      padding: 10px 8px;
      border-bottom: 1px solid var(--borde);
      text-align: left;
    }
    .tabla th {
      color: var(--texto-suave);
      font-size: 0.75rem;
    }
    .num {
      text-align: right !important;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .persona {
      display: flex;
      gap: 10px;
      align-items: center;
    }
    .desde {
      font-size: 0.8rem;
    }
    td .pastilla {
      margin: 2px 4px 2px 0;
    }
  `,
})
export class CarteraComisionista {
  private readonly api = inject(AsesoriaApi);
  protected readonly clientes = signal<Asociacion[]>([]);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.api.clientes().subscribe({
      next: (r) => {
        this.clientes.set(r.clientes);
        this.cargando.set(false);
      },
      error: (e: unknown) => {
        this.cargando.set(false);
        this.error.set(errorAsesoria(e).mensaje);
      },
    });
  }
}
