import { Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Dinero } from '../../compartido/dinero';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { FormularioAlerta } from '../../compartido/formulario-alerta';
import { AlertasApi, DisparoAlerta, ReglaAlerta, errorAlertas } from '../../core/alertas';
import { Cotizaciones } from '../../core/cotizaciones';
import { TiempoReal } from '../../core/tiempo-real';

/**
 * UI-INV-19 · Alertas de precio (ms07). El usuario crea reglas "avísame cuando AAPL
 * suba a 230" y ms07 las evalúa con cada precio de ms03; al cumplirse, ms08 avisa
 * por el canal de "Alerta de precio" de sus preferencias.
 */
@Component({
  selector: 'aud-alertas',
  imports: [Dinero, Fecha, FocoLuz, FormularioAlerta, Revelar, RouterLink, TranslocoPipe],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'alertas.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'alertas.subtitulo' | transloco }}</p>
      </div>
    </div>

    @if (soloPremium()) {
      <section class="tarjeta muro" audRevelar role="status">
        <h2>{{ 'alertas.premiumTitulo' | transloco }}</h2>
        <p class="texto-suave">{{ 'alertas.premiumTexto' | transloco }}</p>
        <a class="boton boton--primario" routerLink="/app/premium">{{
          'alertas.conocerPremium' | transloco
        }}</a>
      </section>
    } @else {
      <div class="disposicion">
        <section class="tarjeta formulario-alerta" audRevelar audFocoLuz>
          <h2>{{ 'alertas.nueva' | transloco }}</h2>
          <aud-formulario-alerta
            [ticker]="ticker()"
            [enfriamientoMinutos]="minutosEnfriamiento()"
            (creada)="agregar($event)"
            (premiumRequerido)="soloPremium.set(true)"
          />
        </section>
        <section class="tarjeta lista-alertas" audRevelar>
          <div class="cabecera-lista">
            <h2>{{ 'alertas.misAlertas' | transloco }}</h2>
            @if (maximo() > 0) {
              <span class="pastilla">{{
                'alertas.cupo' | transloco: { activas: activas(), maximo: maximo() }
              }}</span>
            }
          </div>

          @if (mensaje(); as m) {
            <div class="aviso aviso--error" role="alert">{{ m.clave | transloco }}</div>
          }
          @if (cargando()) {
            <p class="texto-suave">{{ 'alertas.cargando' | transloco }}</p>
          } @else if (errorCarga()) {
            <div class="aviso aviso--error" role="alert">
              {{ 'alertas.errorCarga' | transloco }}
              <button class="boton boton--texto" type="button" (click)="cargar()">
                {{ 'alertas.reintentar' | transloco }}
              </button>
            </div>
          } @else if (reglas().length === 0) {
            <p class="texto-suave vacio">{{ 'alertas.vacio' | transloco }}</p>
          } @else {
            <div class="tabla-contenedor">
              <table class="tabla">
                <thead>
                  <tr>
                    <th>{{ 'alertas.accion' | transloco }}</th>
                    <th>{{ 'alertas.condicion' | transloco }}</th>
                    <th>{{ 'alertas.precioActual' | transloco }}</th>
                    <th>{{ 'alertas.estado' | transloco }}</th>
                    <th>{{ 'alertas.ultimoAviso' | transloco }}</th>
                    <th>
                      <span class="oculto">{{ 'alertas.acciones' | transloco }}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of reglas(); track r.id) {
                    <tr [attr.data-regla]="r.id">
                      <td>
                        <a class="ticker" [routerLink]="['/app/acciones', r.ticker]">{{
                          r.ticker
                        }}</a>
                      </td>
                      <td>
                        {{ 'alertas.direccion.' + r.direccion | transloco }}
                        <strong>{{ +r.umbral | dinero }}</strong>
                        @if (r.recurrente) {
                          <span class="pastilla pastilla--info">{{
                            'alertas.repetir' | transloco
                          }}</span>
                        }
                      </td>
                      <td>{{ precioDe(r.ticker) | dinero }}</td>
                      <td>
                        <span
                          class="pastilla"
                          [class.pastilla--positivo]="r.estado === 'ACTIVA'"
                          [class.pastilla--aviso]="r.estado === 'DISPARADA'"
                          >{{ 'alertas.estados.' + r.estado | transloco }}</span
                        >
                      </td>
                      <td>
                        @if (r.ultimoDisparoEn) {
                          <button
                            class="boton boton--texto"
                            type="button"
                            (click)="verHistorial(r)"
                          >
                            {{ r.ultimoDisparoEn | fecha: 'short' }} ·
                            {{ 'alertas.veces' | transloco: { n: r.disparos } }}
                          </button>
                        } @else {
                          <span class="texto-suave">{{ 'alertas.nunca' | transloco }}</span>
                        }
                      </td>
                      <td class="acciones-fila">
                        @if (confirmarEliminar() === r.id) {
                          <span class="texto-suave">{{
                            'alertas.confirmarEliminar' | transloco
                          }}</span>
                          <button class="boton boton--vender" type="button" (click)="eliminar(r)">
                            {{ 'alertas.si' | transloco }}
                          </button>
                          <button class="boton" type="button" (click)="confirmarEliminar.set(null)">
                            {{ 'alertas.no' | transloco }}
                          </button>
                        } @else {
                          <button
                            class="boton"
                            type="button"
                            [disabled]="ocupada() === r.id"
                            (click)="alternar(r)"
                          >
                            {{ 'alertas.alternar.' + r.estado | transloco }}
                          </button>
                          <button
                            class="boton boton--texto"
                            type="button"
                            [attr.aria-label]="
                              'alertas.eliminarAria' | transloco: { ticker: r.ticker }
                            "
                            (click)="confirmarEliminar.set(r.id)"
                          >
                            {{ 'alertas.eliminar' | transloco }}
                          </button>
                        }
                      </td>
                    </tr>
                    @if (historialDe() === r.id) {
                      <tr class="fila-historial">
                        <td colspan="6">
                          <strong>{{ 'alertas.historial' | transloco }}</strong>
                          <ul>
                            @for (d of disparos(); track d.id) {
                              <li>
                                {{ d.ocurridoEn | fecha: 'medium' }} · {{ +d.precio | dinero }}
                              </li>
                            }
                          </ul>
                        </td>
                      </tr>
                    }
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      </div>
    }
  `,
  styles: `
    .encabezado {
      margin-bottom: 16px;
    }
    .encabezado p {
      margin: 4px 0 0;
    }
    .disposicion {
      display: grid;
      grid-template-columns: 380px minmax(0, 1fr);
      gap: 16px;
      align-items: start;
    }
    h2 {
      margin: 0 0 8px;
      font-size: 1.05rem;
    }
    .boton:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .aviso {
      margin-top: 12px;
    }
    .cabecera-lista {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin-bottom: 8px;
    }
    .vacio {
      padding: 24px 0;
      text-align: center;
    }
    .ticker {
      font-weight: 800;
    }
    .acciones-fila {
      display: flex;
      gap: 6px;
      align-items: center;
      justify-content: flex-end;
      flex-wrap: wrap;
    }
    .fila-historial ul {
      margin: 6px 0 0;
      padding-left: 18px;
    }
    .oculto {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
    .muro {
      display: grid;
      gap: 10px;
      justify-items: start;
      max-width: 560px;
    }
    @media (max-width: 960px) {
      .disposicion {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class Alertas implements OnInit {
  /** ?ticker=AAPL desde el detalle de la acción u Operar. */
  readonly ticker = input<string | undefined>(undefined);

  private readonly api = inject(AlertasApi);
  private readonly cotizaciones = inject(Cotizaciones);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly reglas = signal<ReglaAlerta[]>([]);
  protected readonly maximo = signal(0);
  protected readonly enfriamiento = signal(900);
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal(false);
  protected readonly soloPremium = signal(false);
  /** Error de una acción sobre la lista (pausar, eliminar, historial). */
  protected readonly mensaje = signal<{ clave: string } | null>(null);

  protected readonly ocupada = signal<string | null>(null);
  protected readonly confirmarEliminar = signal<string | null>(null);
  protected readonly historialDe = signal<string | null>(null);
  protected readonly disparos = signal<DisparoAlerta[]>([]);

  protected readonly activas = computed(
    () => this.reglas().filter((r) => r.estado === 'ACTIVA').length,
  );
  protected readonly minutosEnfriamiento = computed(() => Math.round(this.enfriamiento() / 60));

  constructor() {
    // AlertaDisparada en vivo (ms13): actualiza disparos, último aviso y estado de la regla.
    inject(TiempoReal)
      .cambios('alerta')
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.cargar(true));
  }

  ngOnInit(): void {
    this.cargar();
  }

  protected precioDe(ticker: string): number | null {
    return this.cotizaciones.de(ticker)()?.precio ?? null;
  }

  /** En silencio (aviso en vivo) no muestra el indicador de carga. */
  cargar(silencioso = false): void {
    this.cargando.set(!silencioso);
    this.errorCarga.set(false);
    this.api.listar().subscribe({
      next: (lista) => {
        this.reglas.set(lista.reglas);
        this.maximo.set(lista.maximoActivas);
        this.enfriamiento.set(lista.enfriamientoSegundos);
        this.cargando.set(false);
        const tickers = [...new Set(lista.reglas.map((r) => r.ticker))];
        if (tickers.length > 0) {
          this.cotizaciones.seguir(tickers, this.destroyRef);
        }
      },
      error: (e: unknown) => {
        this.cargando.set(false);
        if (errorAlertas(e).codigo === 'premium_requerido') {
          this.soloPremium.set(true);
        } else {
          this.errorCarga.set(true);
        }
      },
    });
  }

  protected agregar(regla: ReglaAlerta): void {
    this.reglas.update((rs) => [regla, ...rs]);
    this.cotizaciones.seguir([regla.ticker], this.destroyRef);
  }

  protected alternar(r: ReglaAlerta): void {
    const estado = r.estado === 'ACTIVA' ? 'PAUSADA' : 'ACTIVA';
    this.ocupada.set(r.id);
    this.mensaje.set(null);
    this.api.actualizar(r.id, { estado }).subscribe({
      next: (nueva) => {
        this.ocupada.set(null);
        this.reglas.update((rs) => rs.map((x) => (x.id === nueva.id ? nueva : x)));
      },
      error: (e: unknown) => {
        this.ocupada.set(null);
        this.mostrarError(e);
      },
    });
  }

  protected eliminar(r: ReglaAlerta): void {
    this.confirmarEliminar.set(null);
    this.mensaje.set(null);
    this.api.eliminar(r.id).subscribe({
      next: () => {
        this.reglas.update((rs) => rs.filter((x) => x.id !== r.id));
        if (this.historialDe() === r.id) {
          this.historialDe.set(null);
        }
      },
      error: (e: unknown) => this.mostrarError(e),
    });
  }

  protected verHistorial(r: ReglaAlerta): void {
    if (this.historialDe() === r.id) {
      this.historialDe.set(null);
      return;
    }
    this.api.historial(r.id).subscribe({
      next: (h) => {
        this.disparos.set(h.disparos);
        this.historialDe.set(r.id);
      },
      error: (e: unknown) => this.mostrarError(e),
    });
  }

  private mostrarError(e: unknown): void {
    const { codigo } = errorAlertas(e);
    if (codigo === 'premium_requerido') {
      this.soloPremium.set(true);
      return;
    }
    this.mensaje.set({
      clave: codigo === 'limite_reglas' ? 'alertas.errores.limite_reglas' : 'alertas.errores.otro',
    });
  }
}
