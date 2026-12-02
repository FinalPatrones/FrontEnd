import { DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, map, of, startWith, switchMap, tap } from 'rxjs';
import { AvatarUsuarioComponent } from '../../compartido/avatar-usuario';
import { ChatAsesoria } from '../../compartido/chat-asesoria';
import { Dinero } from '../../compartido/dinero';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { FORMULARIO, OpcionAccion, OpcionSelector } from '../../compartido/formulario';
import { PanelHistorico } from '../../compartido/panel-historico';
import {
  BitacoraAsesoria,
  ListaPlanes,
  TablaOrdenesAsesoria,
} from '../../compartido/listas-asesoria';
import {
  AsesoriaApi,
  Asociacion,
  EntradaBitacora,
  LadoOrdenAsesoria,
  OrdenFirmada,
  PerfilInversionConHistorial,
  Plan,
  SolicitudOrdenAsesoria,
  TipoOrdenAsesoria,
  errorAsesoria,
} from '../../core/asesoria';
import { CatalogoAcciones } from '../../core/catalogo-acciones';
import { Cotizaciones } from '../../core/cotizaciones';
import { HistoricoPrecios } from '../../core/historico';
import { Accion } from '../../core/modelos';
import { Sesion } from '../../core/sesion';

type Pestana = 'planes' | 'ordenes' | 'perfil' | 'chat' | 'bitacora';

interface FilaPlan {
  ticker: string;
  lado: LadoOrdenAsesoria;
  cantidad: string;
}

/**
 * UI-COM-02 y UI-COM-05 · Ficha del cliente (escenario 6): el comisionista opera para este
 * cliente. Una compra que cabe en el monto de libre manejo (o una venta) se firma de una
 * vez; si lo excede, queda un plan para que el cliente lo apruebe. También arma planes de
 * varias órdenes, sigue las órdenes firmadas, conversa con el cliente y ve la bitácora.
 */
@Component({
  selector: 'aud-ficha-cliente',
  imports: [
    AvatarUsuarioComponent,
    BitacoraAsesoria,
    ChatAsesoria,
    DecimalPipe,
    Dinero,
    Fecha,
    ListaPlanes,
    PanelHistorico,
    Revelar,
    RouterLink,
    TablaOrdenesAsesoria,
    TranslocoPipe,
    ...FORMULARIO,
  ],
  template: `
    <a class="volver" routerLink="/asesor/clientes">← {{ 'asesoria.cartera' | transloco }}</a>
    @if (asociacion(); as a) {
      <div class="encabezado" audRevelar>
        <aud-avatar
          [usuarioId]="a.inversionistaId"
          [avatar]="a.clienteAvatar"
          [nombre]="a.clienteNombre ?? ''"
          [tamano]="56"
        />
        <div>
          <h1>{{ a.clienteNombre ?? ('asesoria.cliente' | transloco) }}</h1>
          <p class="texto-suave">
            {{ 'asesoria.autorizado' | transloco }} USD {{ a.montoAutorizado }} ·
            {{ 'asesoria.usado' | transloco }} USD {{ a.montoUsado }} ·
            <strong class="positivo"
              >{{ 'asesoria.disponible' | transloco }} USD {{ a.montoDisponible }}</strong
            >
          </p>
        </div>
      </div>

      @if (resultado(); as r) {
        <div
          class="aviso"
          [class.aviso--exito]="r.tipo === 'FIRMADA'"
          [class.aviso--info]="r.tipo === 'PLAN'"
          role="status"
        >
          {{ r.texto }}
        </div>
      }
      @if (error(); as e) {
        <div class="aviso aviso--error" role="alert">{{ e }}</div>
      }

      <section class="tarjeta operar" audRevelar>
        <div class="cabecera">
          <h2>{{ 'asesoria.nuevaOrden' | transloco }}</h2>
          <button class="boton boton--texto" type="button" (click)="abrirPlan()">
            {{ 'asesoria.planVarias' | transloco }}
          </button>
        </div>
        <p class="texto-suave">{{ 'asesoria.nuevaOrdenAyuda' | transloco }}</p>
        <form novalidate class="rejilla" (submit)="$event.preventDefault(); operar()">
          <aud-campo
            class="ancho"
            para="o-ticker"
            [etiqueta]="'asesoria.accion' | transloco"
            [error]="intento() && !ticker().trim() ? ('asesoria.errTicker' | transloco) : null"
            [requerido]="true"
          >
            <div class="accion-elegida">
              <aud-selector-accion
                id="o-ticker"
                [opciones]="opcionesAcciones()"
                [(valor)]="ticker"
                [placeholder]="'asesoria.buscarAccion' | transloco"
                [sinResultados]="'asesoria.sinResultados' | transloco"
                [invalido]="intento() && !ticker().trim()"
              />
              @if (ticker()) {
                <div class="datos-accion">
                  <span>
                    <span class="texto-suave">{{ 'asesoria.precioActual' | transloco }}</span>
                    <strong>{{
                      precioTicker() === null ? '—' : 'USD ' + (precioTicker() | number: '1.2-2')
                    }}</strong>
                  </span>
                  <span>
                    <span class="texto-suave">{{ 'asesoria.promedio1M' | transloco }}</span>
                    <strong>{{
                      promedioTicker() === null
                        ? '—'
                        : 'USD ' + (promedioTicker() | number: '1.2-2')
                    }}</strong>
                  </span>
                  <button class="boton" type="button" (click)="graficoAbierto.set(true)">
                    {{ 'asesoria.verGrafico' | transloco }}
                  </button>
                </div>
              }
            </div>
          </aud-campo>
          <aud-campo para="o-lado" [etiqueta]="'asesoria.operacion' | transloco">
            <aud-selector id="o-lado" [opciones]="opcionesLado()" [(valor)]="lado" />
          </aud-campo>
          <aud-campo para="o-tipo" [etiqueta]="'asesoria.tipo' | transloco">
            <aud-selector id="o-tipo" [opciones]="opcionesTipo()" [(valor)]="tipo" />
          </aud-campo>
          <aud-campo
            para="o-cantidad"
            [etiqueta]="'asesoria.cantidad' | transloco"
            [error]="intento() && !cantidadValida() ? ('asesoria.errCantidad' | transloco) : null"
            [requerido]="true"
          >
            <aud-texto
              id="o-cantidad"
              tipo="number"
              min="1"
              paso="1"
              [(valor)]="cantidad"
              [invalido]="intento() && !cantidadValida()"
            />
          </aud-campo>
          @if (tipo() === 'LIMIT') {
            <aud-campo
              para="o-limite"
              [etiqueta]="'asesoria.precioLimite' | transloco"
              [error]="intento() && !limiteValido() ? ('asesoria.errPrecio' | transloco) : null"
            >
              <aud-texto
                id="o-limite"
                prefijo="USD"
                modoTeclado="decimal"
                [(valor)]="precioLimite"
                [invalido]="intento() && !limiteValido()"
              />
            </aud-campo>
          }
          <aud-campo
            class="ancho"
            para="o-justificacion"
            [etiqueta]="'asesoria.justificacion' | transloco"
            [ayuda]="'asesoria.justificacionAyuda' | transloco"
          >
            <aud-area-texto
              id="o-justificacion"
              [(valor)]="justificacion"
              [maximo]="2000"
              [filas]="2"
            />
          </aud-campo>
          <div class="ancho acciones">
            <button class="boton boton--primario" type="submit" [disabled]="guardando()">
              {{ (guardando() ? 'asesoria.enviando' : 'asesoria.firmarOProponer') | transloco }}
            </button>
          </div>
        </form>
      </section>

      <div class="pestanas" role="tablist">
        @for (p of pestanas; track p) {
          <button
            type="button"
            role="tab"
            class="boton boton--texto"
            [class.activa]="pestana() === p"
            [attr.aria-selected]="pestana() === p"
            (click)="elegirPestana(p)"
          >
            {{ 'asesoria.pestanas.' + p | transloco }}
          </button>
        }
      </div>
      @switch (pestana()) {
        @case ('planes') {
          <aud-lista-planes [planes]="planes()" modo="comisionista" (retirar)="retirar($event)" />
        }
        @case ('ordenes') {
          <aud-tabla-ordenes-asesoria [ordenes]="ordenes()" [reparto]="true" />
        }
        @case ('perfil') {
          @if (perfilCliente(); as pc) {
            @if (pc.actual; as p) {
              <section class="tarjeta perfil-cliente" [attr.data-version]="p.version">
                <h2>
                  {{ 'perfilInversion.niveles.' + p.nivelRiesgo | transloco }} ·
                  {{ 'perfilInversion.horizontes.' + p.horizonte | transloco }}
                </h2>
                <p>
                  {{ 'perfilInversion.toleranciaCorta' | transloco: { pct: p.toleranciaPerdida } }}
                  · v{{ p.version }}
                </p>
                @if (p.evaluacion; as ev) {
                  <div class="riesgo" data-riesgo>
                    <h3>{{ 'perfilInversion.nivelRiesgo' | transloco }}</h3>
                    <p>
                      <strong>{{ 'perfilInversion.factores.' + ev.nivel | transloco }}</strong>
                      <span class="texto-suave">
                        · {{ 'perfilInversion.puntaje' | transloco: { p: ev.puntaje } }}</span
                      >
                    </p>
                    <ul>
                      <li>
                        {{
                          'perfilInversion.factorIngresos'
                            | transloco: { peso: ev.factores.ingresos.peso }
                        }}:
                        <strong>{{
                          'perfilInversion.factores.' + ev.factores.ingresos.nivel | transloco
                        }}</strong>
                        <span class="texto-suave">
                          · {{ numero(p.ingresoMensualUsd) | dinero }} ({{
                            'perfilInversion.salarios'
                              | transloco: { n: ev.ingresoEnSalariosMinimos }
                          }})</span
                        >
                      </li>
                      <li>
                        {{
                          'perfilInversion.factorDependientes'
                            | transloco: { peso: ev.factores.dependientes.peso }
                        }}:
                        <strong>{{
                          'perfilInversion.factores.' + ev.factores.dependientes.nivel | transloco
                        }}</strong>
                        <span class="texto-suave">
                          ·
                          {{
                            'perfilInversion.dependientesN' | transloco: { n: p.dependientes }
                          }}</span
                        >
                      </li>
                    </ul>
                    @if (p.dependientesConfirmados; as c) {
                      <p class="confirmado">
                        ✓
                        {{
                          'perfilInversion.confirmadosPorUsted'
                            | transloco: { f: (c.en | fecha: 'short') }
                        }}
                      </p>
                    } @else {
                      <div class="confirmar">
                        <span class="texto-suave">{{
                          'perfilInversion.confirmarAyuda' | transloco: { n: p.dependientes }
                        }}</span>
                        <button
                          class="boton boton--primario"
                          type="button"
                          [disabled]="confirmando()"
                          (click)="confirmarDependientes()"
                        >
                          {{
                            (confirmando()
                              ? 'perfilInversion.confirmando'
                              : 'perfilInversion.confirmarDependientes'
                            ) | transloco
                          }}
                        </button>
                      </div>
                    }
                  </div>
                } @else {
                  <p class="texto-suave">{{ 'perfilInversion.sinFactores' | transloco }}</p>
                }
                <ul>
                  @for (o of p.objetivos; track $index) {
                    <li>{{ o }}</li>
                  }
                </ul>
                @if (p.notas) {
                  <p class="texto-suave">{{ p.notas }}</p>
                }
                @if (pc.historial.length > 1) {
                  <p class="texto-suave">
                    {{ 'perfilInversion.versiones' | transloco: { n: pc.historial.length } }}
                  </p>
                }
              </section>
            } @else {
              <p class="texto-suave">{{ 'perfilInversion.clienteSinPerfil' | transloco }}</p>
            }
          } @else {
            <p class="texto-suave">{{ 'asesoria.cargando' | transloco }}</p>
          }
        }
        @case ('chat') {
          <aud-chat-asesoria [cliente]="id()" [yo]="miId()" [otro]="a.clienteAvatar" />
        }
        @case ('bitacora') {
          <aud-bitacora-asesoria [entradas]="bitacora()" />
        }
      }
    } @else if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ e }}</div>
    } @else {
      <p class="texto-suave">{{ 'asesoria.cargando' | transloco }}</p>
    }

    <aud-modal
      [(abierto)]="graficoAbierto"
      [titulo]="'asesoria.graficoDe' | transloco: { ticker: ticker() }"
      [descripcion]="'asesoria.graficoAyuda' | transloco"
      lateral
    >
      @if (graficoAbierto() && ticker()) {
        <aud-panel-historico [ticker]="ticker()" />
      }
    </aud-modal>

    <aud-modal
      [(abierto)]="planAbierto"
      [titulo]="'asesoria.planVarias' | transloco"
      [descripcion]="'asesoria.planVariasAyuda' | transloco"
      ancho
    >
      <form novalidate id="form-plan" class="plan" (submit)="$event.preventDefault(); crearPlan()">
        <aud-campo
          para="p-titulo"
          [etiqueta]="'asesoria.tituloPlan' | transloco"
          [error]="
            intentoPlan() && planTitulo().trim().length < 3
              ? ('asesoria.errTitulo' | transloco)
              : null
          "
          [requerido]="true"
        >
          <aud-texto
            id="p-titulo"
            [(valor)]="planTitulo"
            [maximo]="120"
            [invalido]="intentoPlan() && planTitulo().trim().length < 3"
          />
        </aud-campo>
        <aud-campo para="p-justificacion" [etiqueta]="'asesoria.justificacion' | transloco">
          <aud-area-texto
            id="p-justificacion"
            [(valor)]="planJustificacion"
            [maximo]="2000"
            [filas]="2"
          />
        </aud-campo>
        @for (f of filas(); track $index; let i = $index) {
          <div class="fila-plan">
            <aud-selector-accion
              [id]="'p-ticker-' + i"
              [opciones]="opcionesAcciones()"
              [valor]="f.ticker"
              (valorChange)="editarFila(i, { ticker: $event })"
              [placeholder]="'asesoria.buscarAccion' | transloco"
              [sinResultados]="'asesoria.sinResultados' | transloco"
              [etiquetaAccesible]="'asesoria.accion' | transloco"
            />
            <aud-selector
              [id]="'p-lado-' + i"
              [opciones]="opcionesLado()"
              [valor]="f.lado"
              (valorChange)="editarFila(i, { lado: $event ?? 'COMPRA' })"
              [etiquetaAccesible]="'asesoria.operacion' | transloco"
            />
            <aud-texto
              [id]="'p-cantidad-' + i"
              tipo="number"
              min="1"
              [valor]="f.cantidad"
              (valorChange)="editarFila(i, { cantidad: $event })"
              [etiquetaAccesible]="'asesoria.cantidad' | transloco"
            />
            <button
              class="boton boton--texto"
              type="button"
              [disabled]="filas().length === 1"
              (click)="quitarFila(i)"
              [attr.aria-label]="'asesoria.quitar' | transloco"
            >
              ×
            </button>
          </div>
        }
        @if (intentoPlan() && !filasValidas()) {
          <p class="error-campo" role="alert">{{ 'asesoria.errFilas' | transloco }}</p>
        }
        <button
          class="boton boton--texto agregar"
          type="button"
          [disabled]="filas().length >= 10"
          (click)="agregarFila()"
        >
          + {{ 'asesoria.agregarOrden' | transloco }}
        </button>
      </form>
      <div pie>
        <button class="boton boton--texto" type="button" (click)="planAbierto.set(false)">
          {{ 'asesoria.cancelar' | transloco }}
        </button>
        <button
          class="boton boton--primario"
          type="submit"
          form="form-plan"
          [disabled]="guardando()"
        >
          {{ 'asesoria.enviarPlan' | transloco }}
        </button>
      </div>
    </aud-modal>
  `,
  styles: `
    .riesgo {
      margin-top: 12px;
      padding: 12px;
      border: 1px solid var(--border-default);
      border-radius: 12px;
    }
    .riesgo h3 {
      margin: 0 0 6px;
      font-size: 0.9rem;
    }
    .riesgo ul {
      margin: 0 0 8px;
      padding-left: 18px;
    }
    .confirmar {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
    }
    .confirmado {
      color: var(--positivo, currentColor);
      margin: 0;
    }
    .volver {
      display: inline-block;
      margin-bottom: 8px;
    }
    .encabezado {
      display: flex;
      gap: 14px;
      align-items: center;
      margin-bottom: 16px;
    }
    .encabezado h1 {
      margin: 0;
    }
    .encabezado p {
      margin: 4px 0 0;
    }
    .aviso {
      margin-bottom: 12px;
    }
    .accion-elegida {
      display: grid;
      gap: 8px;
    }
    .datos-accion {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 20px;
      padding: 8px 12px;
      border: 1px solid var(--border-default);
      border-radius: 10px;
      background: rgb(8 21 18 / 40%);
    }
    .datos-accion > span {
      display: grid;
      font-size: 0.85rem;
    }
    .datos-accion .boton {
      margin-left: auto;
    }
    .operar {
      display: grid;
      gap: 10px;
      margin-bottom: 16px;
    }
    .cabecera {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    h2 {
      margin: 0;
      font-size: 1.05rem;
    }
    .operar > p {
      margin: 0;
    }
    .rejilla {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 12px;
    }
    .ancho {
      grid-column: 1 / -1;
    }
    .acciones {
      display: flex;
      justify-content: flex-end;
    }
    .pestanas {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-bottom: 12px;
      border-bottom: 1px solid var(--borde);
    }
    .pestanas .activa {
      color: var(--primario);
      box-shadow: inset 0 -2px 0 var(--primario);
    }
    .plan {
      display: grid;
      gap: 12px;
    }
    .fila-plan {
      display: grid;
      grid-template-columns: 1.2fr 1fr 0.8fr auto;
      gap: 8px;
      align-items: center;
    }
    .agregar {
      justify-self: start;
    }
    .error-campo {
      margin: 0;
      color: var(--negativo);
      font-size: 0.8125rem;
      font-weight: 600;
    }
  `,
})
export class FichaCliente implements OnInit {
  /** :id de la ruta (el inversionista). */
  readonly id = input.required<string>();

  private readonly api = inject(AsesoriaApi);
  private readonly sesion = inject(Sesion);
  private readonly transloco = inject(TranslocoService);
  private readonly traducciones = toSignal(this.transloco.selectTranslation());
  protected readonly miId = computed(() => this.sesion.usuario()?.id);

  protected readonly pestanas: readonly Pestana[] = [
    'planes',
    'ordenes',
    'perfil',
    'chat',
    'bitacora',
  ];
  /** Perfil de inversión del cliente (HU-65); se pide al abrir la pestaña. */
  protected readonly perfilCliente = signal<PerfilInversionConHistorial | null>(null);
  protected readonly confirmando = signal(false);
  protected readonly pestana = signal<Pestana>('planes');
  protected readonly asociacion = signal<Asociacion | null>(null);
  protected readonly planes = signal<Plan[]>([]);
  protected readonly ordenes = signal<OrdenFirmada[]>([]);
  protected readonly bitacora = signal<EntradaBitacora[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly resultado = signal<{ tipo: 'FIRMADA' | 'PLAN'; texto: string } | null>(null);
  protected readonly guardando = signal(false);

  protected readonly ticker = signal('');
  protected readonly graficoAbierto = signal(false);
  private readonly cotizaciones = inject(Cotizaciones);
  private readonly destruir = inject(DestroyRef);
  private readonly historicos = inject(HistoricoPrecios);
  private readonly catalogo = toSignal(
    inject(CatalogoAcciones)
      .todas()
      .pipe(
        tap((acciones) =>
          this.cotizaciones.seguir(
            acciones.filter((a) => a.habilitada).map((a) => a.ticker),
            this.destruir,
          ),
        ),
        catchError(() => of<readonly Accion[]>([])),
      ),
    { initialValue: [] as readonly Accion[] },
  );
  /** Catálogo de ms02 con el precio en vivo de ms03: el comisionista elige, no escribe. */
  protected readonly opcionesAcciones = computed<OpcionAccion[]>(() =>
    this.catalogo()
      .filter((a) => a.habilitada)
      .map((a) => ({
        ticker: a.ticker,
        empresa: a.empresa,
        precio: this.cotizaciones.de(a.ticker)()?.precio ?? null,
      })),
  );
  protected readonly precioTicker = computed(() =>
    this.ticker() ? (this.cotizaciones.de(this.ticker())()?.precio ?? null) : null,
  );
  /** Promedio de cierres del último mes (ms03) de la acción elegida. */
  protected readonly promedioTicker = toSignal(
    toObservable(this.ticker).pipe(
      switchMap((t) =>
        t
          ? this.historicos.de(t, '1M').pipe(
              map((h) => h.promedio),
              catchError(() => of(null)),
              startWith(null),
            )
          : of(null),
      ),
    ),
    { initialValue: null },
  );
  protected readonly lado = signal<LadoOrdenAsesoria | null>('COMPRA');
  protected readonly tipo = signal<TipoOrdenAsesoria | null>('MARKET');
  protected readonly cantidad = signal('1');
  protected readonly precioLimite = signal('');
  protected readonly justificacion = signal('');
  protected readonly intento = signal(false);

  protected readonly planAbierto = signal(false);
  protected readonly planTitulo = signal('');
  protected readonly planJustificacion = signal('');
  protected readonly filas = signal<FilaPlan[]>([{ ticker: '', lado: 'COMPRA', cantidad: '1' }]);
  protected readonly intentoPlan = signal(false);

  protected readonly cantidadValida = computed(() => /^[1-9]\d{0,5}$/.test(this.cantidad().trim()));
  protected readonly limiteValido = computed(() =>
    /^\d+(\.\d{1,2})?$/.test(this.precioLimite().trim()),
  );
  protected readonly filasValidas = computed(() =>
    this.filas().every((f) => f.ticker.trim() !== '' && /^[1-9]\d{0,5}$/.test(f.cantidad.trim())),
  );
  protected readonly opcionesLado = computed<OpcionSelector<LadoOrdenAsesoria>[]>(() => {
    this.traducciones();
    return (['COMPRA', 'VENTA'] as const).map((l) => ({
      valor: l,
      etiqueta: this.transloco.translate(`asesoria.lados.${l}`),
    }));
  });
  protected readonly opcionesTipo = computed<OpcionSelector<TipoOrdenAsesoria>[]>(() => {
    this.traducciones();
    return (['MARKET', 'LIMIT'] as const).map((t) => ({
      valor: t,
      etiqueta: this.transloco.translate(`asesoria.tipos.${t}`),
    }));
  });

  ngOnInit(): void {
    this.cargar();
  }

  protected numero(valor: string | null): number | null {
    return valor === null ? null : Number(valor);
  }

  /** El comisionista asociado confirma los dependientes económicos del cliente (ms12). */
  protected confirmarDependientes(): void {
    if (this.confirmando()) return;
    this.confirmando.set(true);
    this.api.confirmarDependientes(this.id()).subscribe({
      next: (r) => {
        this.confirmando.set(false);
        this.perfilCliente.set(r);
      },
      error: (e: unknown) => {
        this.confirmando.set(false);
        this.error.set(errorAsesoria(e).mensaje);
      },
    });
  }

  protected elegirPestana(p: Pestana): void {
    this.pestana.set(p);
    if (p === 'perfil') {
      this.api.perfilInversionCliente(this.id()).subscribe({
        next: (r) => this.perfilCliente.set(r),
        error: (e: unknown) => this.error.set(errorAsesoria(e).mensaje),
      });
    }
  }

  private cargar(): void {
    const id = this.id();
    this.api.cliente(id).subscribe({
      next: (a) => this.asociacion.set(a),
      error: (e: unknown) => this.error.set(errorAsesoria(e).mensaje),
    });
    this.api
      .planes({ cliente: id })
      .subscribe({ next: (r) => this.planes.set(r.planes), error: () => undefined });
    this.api
      .ordenes(id)
      .subscribe({ next: (r) => this.ordenes.set(r.ordenes), error: () => undefined });
    this.api
      .bitacora(id)
      .subscribe({ next: (r) => this.bitacora.set(r.bitacora), error: () => undefined });
  }

  protected operar(): void {
    this.intento.set(true);
    this.resultado.set(null);
    if (
      !this.ticker().trim() ||
      !this.cantidadValida() ||
      (this.tipo() === 'LIMIT' && !this.limiteValido())
    ) {
      return;
    }
    const orden: SolicitudOrdenAsesoria = {
      ticker: this.ticker().trim(),
      lado: this.lado() ?? 'COMPRA',
      tipo: this.tipo() ?? 'MARKET',
      cantidad: Number(this.cantidad()),
      ...(this.tipo() === 'LIMIT' ? { precioLimite: this.precioLimite().trim() } : {}),
      ...(this.justificacion().trim() ? { justificacion: this.justificacion().trim() } : {}),
    };
    this.ejecutar(this.api.operar(this.id(), orden), (r) => {
      this.intento.set(false);
      this.ticker.set('');
      this.justificacion.set('');
      this.asociacion.update((a) => (a ? { ...a, ...r.asociacion } : a));
      this.resultado.set(
        r.resultado === 'FIRMADA'
          ? {
              tipo: 'FIRMADA',
              texto: this.transloco.translate('asesoria.firmadaOk', { ticker: orden.ticker }),
            }
          : { tipo: 'PLAN', texto: this.transloco.translate('asesoria.enviadaComoPlan') },
      );
      this.pestana.set(r.resultado === 'FIRMADA' ? 'ordenes' : 'planes');
    });
  }

  protected abrirPlan(): void {
    this.intentoPlan.set(false);
    this.planTitulo.set('');
    this.planJustificacion.set('');
    this.filas.set([{ ticker: '', lado: 'COMPRA', cantidad: '1' }]);
    this.planAbierto.set(true);
  }

  protected editarFila(i: number, cambio: Partial<FilaPlan>): void {
    this.filas.update((f) => f.map((fila, n) => (n === i ? { ...fila, ...cambio } : fila)));
  }

  protected agregarFila(): void {
    this.filas.update((f) => [...f, { ticker: '', lado: 'COMPRA', cantidad: '1' }]);
  }

  protected quitarFila(i: number): void {
    this.filas.update((f) => f.filter((_, n) => n !== i));
  }

  protected crearPlan(): void {
    this.intentoPlan.set(true);
    if (this.planTitulo().trim().length < 3 || !this.filasValidas()) {
      return;
    }
    const items: SolicitudOrdenAsesoria[] = this.filas().map((f) => ({
      ticker: f.ticker.trim(),
      lado: f.lado,
      tipo: 'MARKET',
      cantidad: Number(f.cantidad),
    }));
    this.ejecutar(
      this.api.crearPlan(this.id(), {
        titulo: this.planTitulo().trim(),
        justificacion: this.planJustificacion().trim(),
        items,
      }),
      () => {
        this.planAbierto.set(false);
        this.pestana.set('planes');
        this.resultado.set({
          tipo: 'PLAN',
          texto: this.transloco.translate('asesoria.planEnviado'),
        });
      },
    );
  }

  protected retirar(p: Plan): void {
    this.ejecutar(this.api.retirar(p.id), () => undefined);
  }

  private ejecutar<T>(peticion: Observable<T>, alTerminar: (r: T) => void): void {
    this.guardando.set(true);
    this.error.set(null);
    peticion.subscribe({
      next: (r) => {
        this.guardando.set(false);
        alTerminar(r);
        this.cargar();
      },
      error: (e: unknown) => {
        this.guardando.set(false);
        const problema = errorAsesoria(e);
        const campos = Object.entries(problema.errores).map(([k, v]) => `${k}: ${v}`);
        this.error.set([problema.mensaje, ...campos].filter(Boolean).join(' · '));
      },
    });
  }
}
