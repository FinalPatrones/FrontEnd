import { Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Dinero } from '../../compartido/dinero';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import {
  AlertasApi,
  DireccionAlerta,
  DisparoAlerta,
  ReglaAlerta,
  errorAlertas,
} from '../../core/alertas';
import { Cotizaciones } from '../../core/cotizaciones';

type Mensaje = { tipo: 'exito' | 'error'; clave: string; detalle?: string | null } | null;

const TICKER_VALIDO = /^[A-Z][A-Z.]{0,9}$/;

/**
 * UI-INV-19 · Alertas de precio (ms07). El usuario crea reglas "avísame cuando AAPL
 * suba a 230" y ms07 las evalúa con cada precio de ms03; al cumplirse, ms08 avisa
 * por el canal de "Alerta de precio" de sus preferencias.
 */
@Component({
  selector: 'aud-alertas',
  imports: [Dinero, Fecha, FocoLuz, FormsModule, Revelar, RouterLink, TranslocoPipe],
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

          <label class="campo">
            <span class="etiqueta">{{ 'alertas.accion' | transloco }}</span>
            <input
              name="ticker"
              autocomplete="off"
              maxlength="10"
              [placeholder]="'alertas.tickerAyuda' | transloco"
              [ngModel]="simbolo()"
              (ngModelChange)="cambiarTicker($event)"
            />
          </label>

          <div class="campo">
            <span class="etiqueta">{{ 'alertas.cuando' | transloco }}</span>
            <div class="direcciones" role="group" [attr.aria-label]="'alertas.cuando' | transloco">
              @for (d of direcciones; track d) {
                <button
                  class="direccion"
                  type="button"
                  [class.activo]="direccion() === d"
                  [attr.aria-pressed]="direccion() === d"
                  (click)="direccion.set(d)"
                >
                  {{ 'alertas.direccion.' + d | transloco }}
                </button>
              }
            </div>
          </div>

          <label class="campo">
            <span class="etiqueta">{{ 'alertas.umbral' | transloco }}</span>
            <input
              name="umbral"
              type="number"
              min="0.0001"
              step="0.01"
              inputmode="decimal"
              [ngModel]="umbral()"
              (ngModelChange)="umbral.set($event === '' || $event === null ? null : +$event)"
            />
            @if (precioActual() !== null) {
              <span class="ayuda">
                {{ 'alertas.precioActual' | transloco }}: {{ precioActual() | dinero }}
              </span>
            }
            @if (yaSeCumple()) {
              <span class="ayuda ayuda--aviso">{{ 'alertas.yaSeCumple' | transloco }}</span>
            }
          </label>

          <label class="casilla-recurrente">
            <input
              type="checkbox"
              name="recurrente"
              [ngModel]="recurrente()"
              (ngModelChange)="recurrente.set($event)"
            />
            <span>
              {{ 'alertas.recurrente' | transloco }}
              <small class="texto-suave">{{
                'alertas.recurrenteAyuda' | transloco: { minutos: minutosEnfriamiento() }
              }}</small>
            </span>
          </label>

          <button
            class="boton boton--primario boton--ancho"
            type="button"
            [disabled]="!valida() || enviando()"
            (click)="crear()"
          >
            {{ (enviando() ? 'alertas.creando' : 'alertas.crear') | transloco }}
          </button>

          @if (mensaje(); as m) {
            <div
              class="aviso"
              [class.aviso--exito]="m.tipo === 'exito'"
              [class.aviso--error]="m.tipo === 'error'"
              role="status"
            >
              {{ m.clave | transloco }}
              @if (m.detalle) {
                <span class="detalle">{{ m.detalle }}</span>
              }
            </div>
          }

          <p class="nota texto-suave">
            {{ 'alertas.canal' | transloco }}
            <a routerLink="/app/perfil/preferencias">{{ 'alertas.irPreferencias' | transloco }}</a>
          </p>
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
      grid-template-columns: 360px minmax(0, 1fr);
      gap: 16px;
      align-items: start;
    }
    h2 {
      margin: 0 0 8px;
      font-size: 1.05rem;
    }
    .campo {
      display: grid;
      gap: 6px;
      margin-top: 14px;
    }
    .campo input {
      width: 100%;
      min-height: 40px;
      padding: 8px 12px;
      border: 1px solid var(--border-default);
      border-radius: 10px;
      background: rgb(8 21 18 / 55%);
      color: var(--texto);
      font: inherit;
      text-transform: none;
    }
    .campo input[name='ticker'] {
      text-transform: uppercase;
    }
    .campo input:focus-visible {
      outline: none;
      border-color: var(--border-active);
      box-shadow: 0 0 0 3px var(--glow-green);
    }
    .etiqueta {
      color: var(--texto-suave);
      font-size: 0.8rem;
      font-weight: 600;
    }
    .direcciones {
      display: flex;
      gap: 8px;
    }
    .direccion {
      flex: 1;
      min-height: 40px;
      border: 1px solid var(--border-default);
      border-radius: 10px;
      background: rgb(8 21 18 / 45%);
      color: var(--texto-suave);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .direccion.activo {
      border-color: var(--border-active);
      background: rgb(0 212 154 / 12%);
      color: var(--color-mint);
    }
    .ayuda {
      color: var(--texto-suave);
      font-size: 0.78rem;
    }
    .ayuda--aviso {
      color: var(--aviso);
    }
    .casilla-recurrente {
      display: flex;
      gap: 10px;
      align-items: flex-start;
      margin-top: 14px;
      cursor: pointer;
    }
    .casilla-recurrente small {
      display: block;
      margin-top: 2px;
    }
    .boton--ancho {
      width: 100%;
      margin-top: 16px;
    }
    .boton:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .aviso {
      margin-top: 12px;
    }
    .detalle {
      display: block;
      margin-top: 4px;
      font-size: 0.8rem;
      opacity: 0.85;
    }
    .nota {
      margin: 14px 0 0;
      font-size: 0.8rem;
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
  /** ?ticker=AAPL desde el detalle de la acción. */
  readonly ticker = input<string | undefined>(undefined);

  private readonly api = inject(AlertasApi);
  private readonly cotizaciones = inject(Cotizaciones);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly direcciones: DireccionAlerta[] = ['SOBRE', 'BAJO'];

  protected readonly reglas = signal<ReglaAlerta[]>([]);
  protected readonly maximo = signal(0);
  protected readonly enfriamiento = signal(900);
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal(false);
  protected readonly soloPremium = signal(false);

  protected readonly simbolo = signal('');
  protected readonly direccion = signal<DireccionAlerta>('SOBRE');
  protected readonly umbral = signal<number | null>(null);
  protected readonly recurrente = signal(false);
  protected readonly enviando = signal(false);
  protected readonly mensaje = signal<Mensaje>(null);

  protected readonly ocupada = signal<string | null>(null);
  protected readonly confirmarEliminar = signal<string | null>(null);
  protected readonly historialDe = signal<string | null>(null);
  protected readonly disparos = signal<DisparoAlerta[]>([]);

  protected readonly activas = computed(
    () => this.reglas().filter((r) => r.estado === 'ACTIVA').length,
  );
  protected readonly minutosEnfriamiento = computed(() => Math.round(this.enfriamiento() / 60));
  protected readonly tickerValido = computed(() => TICKER_VALIDO.test(this.simbolo()));
  protected readonly valida = computed(() => {
    const u = this.umbral();
    return this.tickerValido() && u !== null && Number.isFinite(u) && u > 0;
  });
  protected readonly precioActual = computed(() =>
    this.tickerValido() ? (this.cotizaciones.de(this.simbolo())()?.precio ?? null) : null,
  );
  /** El precio ya cumple la condición: ms07 avisará con el siguiente precio. */
  protected readonly yaSeCumple = computed(() => {
    const precio = this.precioActual();
    const u = this.umbral();
    if (precio === null || u === null || !(u > 0)) {
      return false;
    }
    return this.direccion() === 'SOBRE' ? precio >= u : precio <= u;
  });

  ngOnInit(): void {
    const inicial = (this.ticker() ?? '').trim().toUpperCase();
    if (inicial) {
      this.cambiarTicker(inicial);
    }
    this.cargar();
  }

  protected cambiarTicker(valor: string): void {
    const t = (valor ?? '').trim().toUpperCase();
    this.simbolo.set(t);
    this.mensaje.set(null);
    if (TICKER_VALIDO.test(t)) {
      this.cotizaciones.seguir([t], this.destroyRef);
    }
  }

  protected precioDe(ticker: string): number | null {
    return this.cotizaciones.de(ticker)()?.precio ?? null;
  }

  cargar(): void {
    this.cargando.set(true);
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

  protected crear(): void {
    const umbral = this.umbral();
    if (!this.valida() || umbral === null) {
      return;
    }
    this.enviando.set(true);
    this.mensaje.set(null);
    this.api
      .crear({
        ticker: this.simbolo(),
        direccion: this.direccion(),
        umbral: String(umbral),
        recurrente: this.recurrente(),
      })
      .subscribe({
        next: (regla) => {
          this.enviando.set(false);
          this.reglas.update((rs) => [regla, ...rs]);
          this.umbral.set(null);
          this.mensaje.set({ tipo: 'exito', clave: 'alertas.creada' });
        },
        error: (e: unknown) => {
          this.enviando.set(false);
          this.mostrarError(e);
        },
      });
  }

  protected alternar(r: ReglaAlerta): void {
    const estado = r.estado === 'ACTIVA' ? 'PAUSADA' : 'ACTIVA';
    this.ocupada.set(r.id);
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
    const { codigo, mensaje } = errorAlertas(e);
    if (codigo === 'premium_requerido') {
      this.soloPremium.set(true);
      return;
    }
    const conocidos = ['limite_reglas', 'ticker_no_encontrado', 'datos_invalidos'];
    this.mensaje.set({
      tipo: 'error',
      clave:
        codigo && conocidos.includes(codigo) ? `alertas.errores.${codigo}` : 'alertas.errores.otro',
      detalle: codigo === 'datos_invalidos' ? mensaje : null,
    });
  }
}
