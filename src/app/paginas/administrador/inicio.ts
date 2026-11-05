import { TranslocoPipe } from '@jsverse/transloco';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { Numero } from '../../compartido/formato';

interface Alarma {
  nivel: 'Crítica' | 'Media' | 'Baja';
  descripcion: string;
  tiempo: string;
}

interface Integracion {
  nombre: string;
  estado: 'Operativo' | 'Degradado' | 'Caído';
  detalle?: string;
}

@Component({
  selector: 'aud-inicio-administrador',
  imports: [TranslocoPipe, RouterLink, FocoLuz, Numero, Revelar],
  template: `
    <div class="cabecera" audRevelar>
      <div class="cabecera-izq">
        <h1>{{ 'adminInicio.titulo' | transloco }}</h1>
      </div>
      <div class="cabecera-der">
        <a class="boton" routerLink="/admin/usuarios/nuevo">{{
          'adminInicio.nuevoUsuario' | transloco
        }}</a>
        <a class="boton boton--primario" routerLink="/admin/mercados/NYSE">{{
          'adminInicio.configurarMercado' | transloco
        }}</a>
      </div>
    </div>

    <div class="kpi-grid" audRevelar>
      <div class="kpi-card" audFocoLuz>
        <div class="kpi-header">
          <span class="kpi-titulo">{{ 'adminInicio.usuariosActivos' | transloco }}</span>
        </div>
        <div class="kpi-valor">{{ 1284 | numero }}</div>
        <div class="kpi-variacion kpi-variacion--positiva">
          {{ 'adminInicio.estaSemana' | transloco }}
        </div>
      </div>

      <div class="kpi-card" audFocoLuz>
        <div class="kpi-header">
          <span class="kpi-titulo">{{ 'adminInicio.alarmasAbiertas' | transloco }}</span>
        </div>
        <div class="kpi-valor">2</div>
        <div class="kpi-detalle">{{ 'adminInicio.unaCritica' | transloco }}</div>
      </div>

      <div class="kpi-card" audFocoLuz>
        <div class="kpi-header">
          <span class="kpi-titulo">{{ 'adminInicio.enviosFallidos' | transloco }}</span>
        </div>
        <div class="kpi-valor">7</div>
      </div>

      <div class="kpi-card" audFocoLuz>
        <div class="kpi-header">
          <span class="kpi-titulo">{{ 'adminInicio.integraciones' | transloco }}</span>
        </div>
        <div class="kpi-valor">{{ 'adminInicio.sanas' | transloco }}</div>
        <div class="kpi-alerta">{{ 'adminInicio.cuota' | transloco }}</div>
      </div>
    </div>

    <div class="secciones-grid" audRevelar>
      <section class="seccion">
        <div class="seccion-header">
          <h2>{{ 'adminInicio.estadoMercados' | transloco }}</h2>
        </div>
        <div class="tabla-contenedor">
          <table class="tabla">
            <thead>
              <tr>
                <th>{{ 'adminInicio.mercado' | transloco }}</th>
                <th>{{ 'adminInicio.estado' | transloco }}</th>
                <th>{{ 'adminInicio.proximoEvento' | transloco }}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td class="mercado-nombre">NYSE</td>
                <td>
                  <span class="estado-badge estado-badge--abierto">{{
                    'adminInicio.abierto' | transloco
                  }}</span>
                </td>
                <td class="texto-suave">{{ 'adminInicio.cierre16' | transloco }}</td>
              </tr>
              <tr>
                <td class="mercado-nombre">NASDAQ</td>
                <td>
                  <span class="estado-badge estado-badge--abierto">{{
                    'adminInicio.abierto' | transloco
                  }}</span>
                </td>
                <td class="texto-suave">{{ 'adminInicio.cierre16' | transloco }}</td>
              </tr>
              <tr>
                <td class="mercado-nombre">LSE</td>
                <td>
                  <span class="estado-badge estado-badge--cerrado">{{
                    'adminInicio.cerrado' | transloco
                  }}</span>
                </td>
                <td class="texto-suave">{{ 'adminInicio.aperturaLun' | transloco }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="seccion">
        <div class="seccion-header">
          <h2>{{ 'adminInicio.alarmasRecientes' | transloco }}</h2>
          <a class="link-ver-todas" routerLink="/admin/alarmas">{{
            'adminInicio.verTodas' | transloco
          }}</a>
        </div>
        <div class="lista-alarmas">
          @for (alarma of alarmas; track alarma.descripcion) {
            <div class="alarma-item">
              <div class="alarma-info">
                <span
                  class="alarma-nivel"
                  [class.alarma-nivel--critica]="alarma.nivel === 'Crítica'"
                  [class.alarma-nivel--media]="alarma.nivel === 'Media'"
                >
                  {{ 'adminInicio.niveles.' + alarma.nivel | transloco }}
                </span>
                <span class="alarma-desc">{{ alarma.descripcion | transloco }}</span>
              </div>
              <span class="alarma-tiempo texto-suave">{{ alarma.tiempo }}</span>
            </div>
          }
        </div>
      </section>
    </div>

    <section class="seccion seccion-completa" audRevelar>
      <div class="seccion-header">
        <h2>{{ 'adminInicio.salud' | transloco }}</h2>
      </div>
      <div class="integraciones-grid">
        @for (integracion of integraciones; track integracion.nombre; let i = $index) {
          <div class="integracion-card" audFocoLuz audRevelar [style.--retraso]="i * 70 + 'ms'">
            <div class="integracion-nombre">{{ integracion.nombre | transloco }}</div>
            <div
              class="integracion-estado"
              [class.integracion-estado--operativo]="integracion.estado === 'Operativo'"
              [class.integracion-estado--degradado]="integracion.estado === 'Degradado'"
            >
              {{ 'adminInicio.estados.' + integracion.estado | transloco }}
            </div>
            @if (integracion.detalle) {
              <div class="integracion-detalle texto-suave">
                {{ integracion.detalle | transloco }}
              </div>
            }
          </div>
        }
      </div>
    </section>
  `,
  styles: [
    `
      .cabecera {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 24px;
        flex-wrap: wrap;
        gap: 12px;
      }
      .cabecera-der {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
        gap: 16px;
        margin-bottom: 24px;
      }
      .kpi-card {
        position: relative;
        overflow: hidden;
        background: rgb(17 37 31 / 58%);
        border: 1px solid var(--border-default);
        border-radius: 16px;
        padding: 16px;
        -webkit-backdrop-filter: blur(14px) saturate(140%);
        backdrop-filter: blur(14px) saturate(140%);
        transition:
          border-color 180ms ease,
          box-shadow 180ms ease,
          transform 180ms ease;
      }
      .kpi-card::after {
        content: '';
        position: absolute;
        inset: 0 0 auto;
        height: 2px;
        background: linear-gradient(90deg, transparent, var(--color-mint), transparent);
        opacity: 0.65;
      }
      .kpi-card:hover {
        transform: translateY(-2px);
        border-color: var(--border-active);
        box-shadow: 0 18px 40px rgb(0 0 0 / 28%);
      }
      .kpi-header {
        margin-bottom: 8px;
      }
      .kpi-titulo {
        color: var(--texto-suave);
        font-size: 0.875rem;
      }
      .kpi-valor {
        font-size: 2rem;
        font-weight: 700;
        color: var(--texto);
        margin-bottom: 4px;
      }
      .kpi-variacion {
        font-size: 0.875rem;
      }
      .kpi-variacion--positiva {
        color: var(--positivo);
      }
      .kpi-detalle {
        color: var(--texto-suave);
        font-size: 0.875rem;
      }
      .kpi-alerta {
        color: var(--aviso);
        font-size: 0.875rem;
      }
      .secciones-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(400px, 1fr));
        gap: 16px;
        margin-bottom: 24px;
      }
      .seccion {
        background: rgb(17 37 31 / 58%);
        border: 1px solid var(--border-default);
        border-radius: 16px;
        overflow: hidden;
        -webkit-backdrop-filter: blur(14px) saturate(140%);
        backdrop-filter: blur(14px) saturate(140%);
      }
      .seccion-completa {
        margin-bottom: 24px;
      }
      .seccion-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 16px 20px;
        border-bottom: 1px solid var(--border-default);
      }
      .seccion-header h2 {
        font-size: 1.125rem;
        margin: 0;
      }
      .link-ver-todas {
        color: var(--color-mint);
        text-decoration: none;
        font-size: 0.875rem;
      }
      .link-ver-todas:hover {
        text-decoration: underline;
      }
      .tabla-contenedor {
        overflow-x: auto;
      }
      .tabla {
        width: 100%;
        border: none;
      }
      .tabla thead {
        background: rgb(23 55 45 / 55%);
      }
      .tabla th,
      .tabla td {
        padding: 12px 20px;
        border-bottom: 1px solid var(--border-default);
      }
      .tabla tbody tr:last-child td {
        border-bottom: none;
      }
      .mercado-nombre {
        font-weight: 600;
      }
      .estado-badge {
        display: inline-flex;
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 0.75rem;
        font-weight: 600;
      }
      .estado-badge--abierto {
        background: rgba(52, 211, 153, 0.12);
        color: var(--positivo);
      }
      .estado-badge--cerrado {
        background: rgb(169 201 190 / 10%);
        color: var(--texto-suave);
      }
      .lista-alarmas {
        padding: 8px 0;
      }
      .alarma-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px 20px;
        gap: 12px;
      }
      .alarma-item + .alarma-item {
        border-top: 1px solid var(--border-default);
      }
      .alarma-info {
        display: flex;
        align-items: center;
        gap: 10px;
        flex: 1;
        min-width: 0;
      }
      .alarma-nivel {
        display: inline-flex;
        padding: 3px 8px;
        border-radius: 4px;
        font-size: 0.75rem;
        font-weight: 600;
      }
      .alarma-nivel--critica {
        background: rgba(248, 113, 113, 0.12);
        color: var(--negativo);
      }
      .alarma-nivel--media {
        background: rgba(245, 158, 11, 0.12);
        color: var(--aviso);
      }
      .alarma-desc {
        color: var(--texto);
        font-size: 0.875rem;
      }
      .alarma-tiempo {
        font-size: 0.875rem;
        white-space: nowrap;
      }
      .integraciones-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
        gap: 12px;
        padding: 16px;
      }
      .integracion-card {
        background: rgb(23 55 45 / 38%);
        border: 1px solid var(--border-default);
        border-radius: 12px;
        padding: 16px 20px;
        transition:
          border-color 180ms ease,
          transform 180ms ease;
      }
      .integracion-card:hover {
        border-color: var(--border-active);
        transform: translateY(-2px);
      }
      .integracion-nombre {
        font-weight: 600;
        margin-bottom: 6px;
      }
      .integracion-estado {
        display: inline-flex;
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 0.75rem;
        font-weight: 600;
      }
      .integracion-estado--operativo {
        background: rgba(52, 211, 153, 0.12);
        color: var(--positivo);
      }
      .integracion-estado--degradado {
        background: rgba(245, 158, 11, 0.12);
        color: var(--aviso);
      }
      .integracion-detalle {
        font-size: 0.875rem;
        margin-top: 6px;
      }
      @media (max-width: 768px) {
        .secciones-grid {
          grid-template-columns: 1fr;
        }
        .cabecera {
          flex-direction: column;
          align-items: flex-start;
        }
      }
    `,
  ],
})
export class InicioAdministrador {
  alarmas: Alarma[] = [
    { nivel: 'Crítica', descripcion: 'adminInicio.alarmas.broker', tiempo: '4 min' },
    { nivel: 'Media', descripcion: 'adminInicio.alarmas.cola', tiempo: '22 min' },
  ];

  integraciones: Integracion[] = [
    { nombre: 'Broker (Alpaca)', estado: 'Degradado' },
    { nombre: 'adminInicio.proveedorDatos', estado: 'Operativo' },
    { nombre: 'adminInicio.websocket', estado: 'Operativo', detalle: 'adminInicio.activas' },
    { nombre: 'Stripe', estado: 'Operativo' },
  ];
}
