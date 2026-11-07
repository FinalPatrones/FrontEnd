import { TranslocoPipe } from '@jsverse/transloco';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { Administracion } from '../../core/administracion';
import { CatalogoMercados } from '../../core/catalogo-mercados';
import { Mercado } from '../../core/modelos';
import { EstadoBroker, IntegracionesApi } from '../../core/trading';

interface Alarma {
  nivel: 'Crítica' | 'Media' | 'Baja';
  descripcion: string;
  parametros?: Record<string, unknown>;
}

type EstadoIntegracion = 'Operativo' | 'Degradado' | 'Caído' | 'NoDisponible' | 'Consultando';

interface Integracion {
  nombre: string;
  estado: EstadoIntegracion;
  detalle?: string;
  parametros?: Record<string, unknown>;
}

@Component({
  selector: 'aud-inicio-administrador',
  imports: [TranslocoPipe, RouterLink, FocoLuz, Revelar],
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
        <div class="kpi-valor">{{ usuariosActivos() ?? '—' }}</div>
        @if (usuariosTotales() !== null) {
          <div class="kpi-detalle">
            {{ 'adminInicio.deRegistrados' | transloco: { n: usuariosTotales() } }}
          </div>
        }
      </div>

      <div class="kpi-card" audFocoLuz>
        <div class="kpi-header">
          <span class="kpi-titulo">{{ 'adminInicio.alarmasAbiertas' | transloco }}</span>
        </div>
        <div class="kpi-valor">{{ alarmas().length }}</div>
        <div class="kpi-detalle">
          {{ 'adminInicio.criticas' | transloco: { n: criticas() } }}
        </div>
      </div>

      <div class="kpi-card" audFocoLuz>
        <div class="kpi-header">
          <span class="kpi-titulo">{{ 'adminInicio.cuentasBroker' | transloco }}</span>
        </div>
        <div class="kpi-valor">{{ cuentasBroker() ?? '—' }}</div>
        @if (broker(); as b) {
          <div class="kpi-detalle">
            {{
              'adminInicio.cuentasDetalle'
                | transloco
                  : { activas: b.cuentas['ACTIVA'] ?? 0, rechazadas: b.cuentas['RECHAZADA'] ?? 0 }
            }}
          </div>
        }
      </div>

      <div class="kpi-card" audFocoLuz>
        <div class="kpi-header">
          <span class="kpi-titulo">{{ 'adminInicio.integraciones' | transloco }}</span>
        </div>
        <div class="kpi-valor">
          {{ 'adminInicio.sanas' | transloco: { n: sanas(), total: implementadas() } }}
        </div>
        <a class="kpi-detalle" routerLink="/admin/integraciones">{{
          'adminInicio.verIntegraciones' | transloco
        }}</a>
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
              @for (m of mercados(); track m.codigo) {
                <tr>
                  <td class="mercado-nombre">{{ m.codigo }}</td>
                  <td>
                    <span
                      class="estado-badge"
                      [class.estado-badge--abierto]="m.estado === 'abierto'"
                      [class.estado-badge--cerrado]="m.estado !== 'abierto'"
                      >{{
                        (m.estado === 'abierto' ? 'adminInicio.abierto' : 'adminInicio.cerrado')
                          | transloco
                      }}</span
                    >
                  </td>
                  <td class="texto-suave">
                    {{
                      (m.estado === 'abierto' ? 'adminInicio.cierra' : 'adminInicio.abre')
                        | transloco
                          : {
                              hora: m.estado === 'abierto' ? m.cierre : m.apertura,
                              zona: m.zonaHoraria,
                            }
                    }}
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="3" class="texto-suave">
                    {{
                      (errorMercados() ? 'adminInicio.sinMercados' : 'adminInicio.consultando')
                        | transloco
                    }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <section class="seccion">
        <div class="seccion-header">
          <h2>{{ 'adminInicio.alarmasRecientes' | transloco }}</h2>
          <a class="link-ver-todas" routerLink="/admin/integraciones">{{
            'adminInicio.verTodas' | transloco
          }}</a>
        </div>
        <div class="lista-alarmas">
          @for (alarma of alarmas(); track alarma.descripcion) {
            <div class="alarma-item">
              <div class="alarma-info">
                <span
                  class="alarma-nivel"
                  [class.alarma-nivel--critica]="alarma.nivel === 'Crítica'"
                  [class.alarma-nivel--media]="alarma.nivel === 'Media'"
                >
                  {{ 'adminInicio.niveles.' + alarma.nivel | transloco }}
                </span>
                <span class="alarma-desc">{{
                  alarma.descripcion | transloco: alarma.parametros
                }}</span>
              </div>
            </div>
          } @empty {
            <p class="texto-suave">{{ 'adminInicio.sinAlarmas' | transloco }}</p>
          }
        </div>
      </section>
    </div>

    <section class="seccion seccion-completa" audRevelar>
      <div class="seccion-header">
        <h2>{{ 'adminInicio.salud' | transloco }}</h2>
      </div>
      <div class="integraciones-grid">
        @for (integracion of integraciones(); track integracion.nombre; let i = $index) {
          <div class="integracion-card" audFocoLuz audRevelar [style.--retraso]="i * 70 + 'ms'">
            <div class="integracion-nombre">{{ integracion.nombre | transloco }}</div>
            <div
              class="integracion-estado"
              [class.integracion-estado--operativo]="integracion.estado === 'Operativo'"
              [class.integracion-estado--degradado]="integracion.estado === 'Degradado'"
              [class.integracion-estado--caido]="integracion.estado === 'Caído'"
              [class.integracion-estado--neutro]="
                integracion.estado === 'NoDisponible' || integracion.estado === 'Consultando'
              "
            >
              {{ 'adminInicio.estados.' + integracion.estado | transloco }}
            </div>
            @if (integracion.detalle) {
              <div class="integracion-detalle texto-suave">
                {{ integracion.detalle | transloco: integracion.parametros }}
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
      .integracion-estado--caido {
        background: rgba(248, 113, 113, 0.12);
        color: var(--negativo);
      }
      .integracion-estado--neutro {
        background: rgba(125, 155, 147, 0.12);
        color: var(--texto-suave);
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
  protected readonly usuariosActivos = signal<number | null>(null);
  protected readonly usuariosTotales = signal<number | null>(null);
  protected readonly mercados = signal<Mercado[]>([]);
  protected readonly errorMercados = signal(false);
  protected readonly broker = signal<EstadoBroker | null>(null);
  private readonly estadoBroker = signal<EstadoIntegracion>('Consultando');
  private readonly latenciaBroker = signal<number | null>(null);
  private readonly estadoDatos = signal<EstadoIntegracion>('Consultando');
  private readonly fuenteDatos = signal<string | null>(null);

  /** Estado real de cada proveedor; WebSocket (ms13) y Stripe (ms11) aún no existen. */
  protected readonly integraciones = computed<Integracion[]>(() => [
    {
      nombre: 'Broker (Alpaca)',
      estado: this.estadoBroker(),
      ...(this.latenciaBroker() === null
        ? {}
        : { detalle: 'adminInicio.latencia', parametros: { ms: this.latenciaBroker() } }),
    },
    {
      nombre: 'adminInicio.proveedorDatos',
      estado: this.estadoDatos(),
      ...(this.fuenteDatos() === null
        ? {}
        : { detalle: 'adminInicio.fuente', parametros: { fuente: this.fuenteDatos() } }),
    },
    {
      nombre: 'adminInicio.websocket',
      estado: 'NoDisponible',
      detalle: 'adminInicio.sinImplementar',
    },
    { nombre: 'Stripe', estado: 'NoDisponible', detalle: 'adminInicio.sinImplementar' },
  ]);
  protected readonly implementadas = computed(
    () => this.integraciones().filter((i) => i.estado !== 'NoDisponible').length,
  );
  protected readonly sanas = computed(
    () => this.integraciones().filter((i) => i.estado === 'Operativo').length,
  );
  protected readonly cuentasBroker = computed(() => {
    const b = this.broker();
    return b ? Object.values(b.cuentas).reduce((a, n) => a + n, 0) : null;
  });

  /** Alarmas derivadas del estado actual de las integraciones (no hay histórico todavía). */
  protected readonly alarmas = computed<Alarma[]>(() => {
    const lista: Alarma[] = [];
    if (this.estadoBroker() === 'Caído') {
      lista.push({ nivel: 'Crítica', descripcion: 'adminInicio.alarmas.brokerCaido' });
    } else if (this.estadoBroker() === 'Degradado') {
      lista.push({ nivel: 'Media', descripcion: 'adminInicio.alarmas.brokerLento' });
    }
    if (this.estadoDatos() === 'Caído') {
      lista.push({ nivel: 'Crítica', descripcion: 'adminInicio.alarmas.datosCaidos' });
    } else if (this.estadoDatos() === 'Degradado') {
      lista.push({ nivel: 'Media', descripcion: 'adminInicio.alarmas.datosDesactualizados' });
    }
    const b = this.broker();
    const rechazadas = b?.cuentas['RECHAZADA'] ?? 0;
    if (rechazadas > 0) {
      lista.push({
        nivel: 'Media',
        descripcion: 'adminInicio.alarmas.cuentasRechazadas',
        parametros: { n: rechazadas },
      });
    }
    if ((b?.transferenciasPendientes ?? 0) > 0) {
      lista.push({
        nivel: 'Baja',
        descripcion: 'adminInicio.alarmas.transferencias',
        parametros: { n: b?.transferenciasPendientes },
      });
    }
    return lista;
  });
  protected readonly criticas = computed(
    () => this.alarmas().filter((a) => a.nivel === 'Crítica').length,
  );

  constructor() {
    const admin = inject(Administracion);
    admin
      .listar({ estado: 'ACTIVO', tamano: 1 })
      .pipe(takeUntilDestroyed())
      .subscribe({ next: (p) => this.usuariosActivos.set(p.total), error: () => undefined });
    admin
      .listar({ tamano: 1 })
      .pipe(takeUntilDestroyed())
      .subscribe({ next: (p) => this.usuariosTotales.set(p.total), error: () => undefined });
    inject(CatalogoMercados)
      .mercados()
      .pipe(takeUntilDestroyed())
      .subscribe({ next: (m) => this.mercados.set(m), error: () => this.errorMercados.set(true) });
    const integraciones = inject(IntegracionesApi);
    integraciones
      .broker()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (b) => {
          this.broker.set(b);
          this.latenciaBroker.set(b.latenciaMs);
          this.estadoBroker.set(estadoDelBroker(b));
        },
        error: () => this.estadoBroker.set('Caído'),
      });
    integraciones
      .datosMercado()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (r) => {
          const c = r.cotizaciones[0];
          this.fuenteDatos.set(c?.fuente ?? null);
          this.estadoDatos.set(!c || c.desactualizado ? 'Degradado' : 'Operativo');
        },
        error: () => this.estadoDatos.set('Caído'),
      });
  }
}

/** Más de este tiempo en responder la Broker API cuenta como degradado. */
export const LATENCIA_DEGRADADA_MS = 2000;

export function estadoDelBroker(b: EstadoBroker): EstadoIntegracion {
  if (!b.credencialesConfiguradas || !b.conectado) {
    return 'Caído';
  }
  return (b.latenciaMs ?? 0) > LATENCIA_DEGRADADA_MS ? 'Degradado' : 'Operativo';
}
