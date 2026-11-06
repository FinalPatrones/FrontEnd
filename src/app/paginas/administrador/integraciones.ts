import { DatePipe, KeyValuePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { EstadoBroker, IntegracionesApi } from '../../core/trading';

interface DatosMercado {
  conectado: boolean;
  fuente: string;
  obtenidoEn: string | null;
}

/**
 * UI-ADM-08 · Integraciones: estado de los proveedores externos y de sus credenciales
 * (las API keys viven en Infisical; aquí solo se ve si están configuradas y funcionan).
 * Alpaca Broker API (ext01) vía ms05 y Alpaca Market Data (ext02) vía ms03.
 */
@Component({
  selector: 'aud-integraciones',
  imports: [DatePipe, FocoLuz, KeyValuePipe, Revelar, TranslocoPipe],
  template: `
    <div class="encabezado" audRevelar>
      <h1>{{ 'integraciones.titulo' | transloco }}</h1>
      <p class="texto-suave">{{ 'integraciones.subtitulo' | transloco }}</p>
    </div>

    <div class="cuadricula">
      <article class="tarjeta" audRevelar audFocoLuz>
        <h2>Alpaca Broker API</h2>
        <p class="texto-suave">{{ 'integraciones.broker' | transloco }}</p>
        @if (broker(); as b) {
          <p>
            <span
              class="pastilla"
              [class.pastilla--positivo]="b.conectado"
              [class.pastilla--negativo]="!b.conectado"
            >
              {{
                (b.conectado ? 'integraciones.conectado' : 'integraciones.desconectado') | transloco
              }}
            </span>
            {{ b.entorno }} · {{ b.backend }}
            @if (b.latenciaMs !== null) {
              · {{ b.latenciaMs }} ms
            }
          </p>
          <dl class="lista-datos">
            <div>
              <dt>{{ 'integraciones.credenciales' | transloco }}</dt>
              <dd>
                {{
                  (b.credencialesConfiguradas
                    ? 'integraciones.configuradas'
                    : 'integraciones.faltan'
                  ) | transloco
                }}
              </dd>
            </div>
            <div>
              <dt>{{ 'integraciones.detalle' | transloco }}</dt>
              <dd>{{ b.detalle }}</dd>
            </div>
            <div>
              <dt>{{ 'integraciones.cuentas' | transloco }}</dt>
              <dd>
                @for (c of b.cuentas | keyvalue; track c.key) {
                  {{ c.key }}: {{ c.value }}
                } @empty {
                  0
                }
              </dd>
            </div>
            <div>
              <dt>{{ 'integraciones.ordenes' | transloco }}</dt>
              <dd>
                @for (o of b.ordenes | keyvalue; track o.key) {
                  {{ o.key }}: {{ o.value }}
                } @empty {
                  0
                }
              </dd>
            </div>
            <div>
              <dt>{{ 'integraciones.transferencias' | transloco }}</dt>
              <dd>{{ b.transferenciasPendientes }}</dd>
            </div>
          </dl>
        } @else {
          <p class="aviso" role="status">
            {{
              (errorBroker() ? 'integraciones.sinRespuesta' : 'integraciones.consultando')
                | transloco
            }}
          </p>
        }
      </article>

      <article class="tarjeta" audRevelar audFocoLuz>
        <h2>Alpaca Market Data</h2>
        <p class="texto-suave">{{ 'integraciones.mercado' | transloco }}</p>
        @if (mercado(); as m) {
          <p>
            <span
              class="pastilla"
              [class.pastilla--positivo]="m.conectado"
              [class.pastilla--negativo]="!m.conectado"
            >
              {{
                (m.conectado ? 'integraciones.conectado' : 'integraciones.desconectado') | transloco
              }}
            </span>
            {{ m.fuente }}
          </p>
          @if (m.obtenidoEn) {
            <p class="texto-suave">
              {{ 'integraciones.ultimaCotizacion' | transloco }} {{ m.obtenidoEn | date: 'medium' }}
            </p>
          }
        } @else {
          <p class="aviso" role="status">{{ 'integraciones.consultando' | transloco }}</p>
        }
      </article>
    </div>
    <p class="nota texto-suave" audRevelar>{{ 'integraciones.nota' | transloco }}</p>
  `,
  styles: `
    .encabezado {
      margin-bottom: 16px;
    }
    .cuadricula {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 16px;
    }
    .lista-datos {
      display: grid;
      gap: 8px;
    }
    .lista-datos div {
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }
    .nota {
      margin-top: 16px;
      font-size: 0.85rem;
    }
  `,
})
export class Integraciones {
  protected readonly broker = signal<EstadoBroker | null>(null);
  protected readonly errorBroker = signal(false);
  protected readonly mercado = signal<DatosMercado | null>(null);

  constructor() {
    const api = inject(IntegracionesApi);
    api
      .broker()
      .pipe(takeUntilDestroyed())
      .subscribe({ next: (b) => this.broker.set(b), error: () => this.errorBroker.set(true) });
    api
      .datosMercado()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (r) => {
          const c = r.cotizaciones[0];
          this.mercado.set({
            conectado: !!c && !c.desactualizado,
            fuente: c?.fuente ?? '—',
            obtenidoEn: c?.obtenidoEn ?? null,
          });
        },
        error: () => this.mercado.set({ conectado: false, fuente: '—', obtenidoEn: null }),
      });
  }
}
